import { tr } from "@/lib/i18n";
import { createHmac } from "node:crypto";

import { integracao } from "@/lib/config";
import { receberMensagem } from "@/lib/conversa";
import { iguais } from "@/lib/cripto";
import { registrarLigacao } from "@/lib/ligacoes";
import { mensagemMudou } from "@/lib/mensagens";
import { SO_NO_CELULAR, type Cartao, type Entrega } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Verificação do webhook (a Meta chama com hub.challenge). */
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const v = await integracao("whatsapp", "meta");
  if (u.get("hub.mode") === "subscribe" && v?.verifyToken && u.get("hub.verify_token") === String(v.verifyToken)) return new Response(u.get("hub.challenge") ?? "");
  return new Response("proibido", { status: 403 });
}

type Arq = { id: string; mime_type?: string; caption?: string };
type Citacao = { id?: string; from?: string; forwarded?: boolean; frequently_forwarded?: boolean };
type Mensagem = { id: string; /** Falta quando a pessoa usa nome de usuário. */ from?: string; from_user_id?: string; timestamp: string; type: string; context?: Citacao; reaction?: { message_id: string; emoji?: string }; revoke?: { original_message_id: string }; edit?: { original_message_id: string; message?: { text?: { body?: string }; image?: Arq; video?: Arq; document?: Arq } }; text?: { body?: string }; button?: { text?: string }; interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string }; nfm_reply?: { body?: string } }; contacts?: { name?: { formatted_name?: string }; phones?: { phone?: string; wa_id?: string }[] }[]; location?: { latitude: number; longitude: number; name?: string; address?: string }; order?: { text?: string; product_items?: { product_retailer_id?: string; quantity?: number; item_price?: number; currency?: string }[] }; audio?: Arq; image?: Arq; video?: Arq; sticker?: Arq; document?: Arq & { filename?: string } };
type Corpo = { entry?: { changes?: { value?: { metadata?: { display_phone_number?: string }; messages?: Mensagem[]; statuses?: { id: string; status: string }[]; calls?: { id: string; from?: string; from_user_id?: string; event: string; timestamp: string; direction?: string; status?: string | string[] }[]; contacts?: { wa_id?: string; user_id?: string; profile?: { name?: string } }[] } }[] }[] };

/** Contato, local e pedido do catálogo, que a Meta manda em formato próprio. */
function cartaoDe(m: Mensagem): Cartao | null {
  if (m.contacts) return { contatos: m.contacts.map((c) => ({ nome: c.name?.formatted_name ?? tr("Contato"), telefones: (c.phones ?? []).map((p) => (p.wa_id ?? p.phone ?? "").replace(/\D/g, "")).filter(Boolean) })) };
  if (m.location) return { local: { lat: m.location.latitude, lng: m.location.longitude, nome: m.location.name, endereco: m.location.address } };
  if (m.order) {
    const itens = (m.order.product_items ?? []).map((i) => ({ nome: i.product_retailer_id ?? tr("Produto"), quantidade: i.quantity, valor: i.item_price != null ? Math.round(i.item_price * 100) : undefined }));
    return { cobranca: { moeda: m.order.product_items?.[0]?.currency ?? "BRL", itens, total: itens.reduce((t, i) => t + (i.valor ?? 0) * (i.quantidade ?? 1), 0) } };
  }
  return null;
}

const ENTREGA: Record<string, Entrega> = { failed: "FALHOU", sent: "ENVIADA", delivered: "ENTREGUE", read: "LIDA", played: "LIDA" };

const GRAPH = "https://graph.facebook.com/v21.0";

export async function POST(req: Request) {
  const bruto = await req.text();
  const v = await integracao("whatsapp", "meta");
  if (!v) return Response.json({ ok: false }, { status: 404 });
  // Sem o App secret não dá para saber se foi a Meta: qualquer um poderia inventar uma resposta de cliente.
  if (!v.appSecret) {
    console.error("[whatsapp] Mensagem da Meta recusada: preencha o App secret em Conexões → WhatsApp.");
    return Response.json({ ok: false, erro: tr("Preencha o App secret em Conexões.") }, { status: 401 });
  }
  const esperado = `sha256=${createHmac("sha256", String(v.appSecret)).update(bruto).digest("hex")}`;
  if (!iguais(req.headers.get("x-hub-signature-256") ?? "", esperado)) return Response.json({ ok: false }, { status: 401 });
  const c = JSON.parse(bruto || "{}") as Corpo;
  for (const e of c.entry ?? [])
    for (const ch of e.changes ?? []) {
      for (const s of ch.value?.statuses ?? []) if (ENTREGA[s.status]) await mensagemMudou({ id: s.id, tipo: "entrega", entrega: ENTREGA[s.status] });
      for (const l of ch.value?.calls ?? []) {
        const de = l.from ?? l.from_user_id;
        if (l.direction === "BUSINESS_INITIATED" || !de) continue;
        const estado = l.event === "connect" ? "TOCANDO" : /completed/i.test(String(l.status ?? "")) ? "ATENDIDA" : "PERDIDA";
        await registrarLigacao({ id: l.id, de, destino: de, telefone: l.from ?? null, nome: ch.value?.contacts?.[0]?.profile?.name ?? null, video: false, grupo: false, estado, em: new Date(Number(l.timestamp) * 1000) });
      }
      for (const m of ch.value?.messages ?? []) {
        const de = m.from ?? m.from_user_id;
        if (!de) continue;
        if (m.reaction) {
          await mensagemMudou({ id: m.reaction.message_id, tipo: "reacao", emoji: m.reaction.emoji ?? "", deMim: false });
          continue;
        }
        if (m.revoke) {
          await mensagemMudou({ id: m.revoke.original_message_id, tipo: "apagada" });
          continue;
        }
        if (m.edit) {
          const n = m.edit.message;
          const novo = n?.text?.body ?? (n?.image ?? n?.video ?? n?.document)?.caption;
          if (novo) await mensagemMudou({ id: m.edit.original_message_id, tipo: "edicao", texto: novo });
          continue;
        }
        const arq = m.image ? { tipo: "imagem" as const, a: m.image, nome: "[imagem]" } : m.video ? { tipo: "video" as const, a: m.video, nome: "[vídeo]" } : m.sticker ? { tipo: "figurinha" as const, a: m.sticker, nome: "[figurinha]" } : m.document ? { tipo: "documento" as const, a: m.document, nome: `[documento${m.document.filename ? `: ${m.document.filename}` : ""}]` } : null;
        const texto = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? m.interactive?.nfm_reply?.body ?? (m.audio ? "[áudio]" : arq ? arq.a.caption || arq.nome : m.contacts ? "[contato]" : m.location ? "[localização]" : m.order ? m.order.text || tr("Pedido pelo catálogo") : SO_NO_CELULAR);
        const nome = ch.value?.contacts?.find((c) => c.wa_id === m.from || c.user_id === m.from_user_id)?.profile?.name ?? null;
        const auth = { authorization: `Bearer ${v.token}` };
        const baixar = (a: Arq) => async () => {
          const info = (await (await fetch(`${GRAPH}/${a.id}`, { headers: auth, signal: AbortSignal.timeout(15_000) })).json()) as { url?: string };
          if (!info.url) throw new Error(tr("Meta: arquivo sem URL"));
          const r = await fetch(info.url, { headers: auth, signal: AbortSignal.timeout(60_000) });
          if (!r.ok) throw new Error(tr("Meta: arquivo indisponível ({0})", r.status));
          return Buffer.from(await r.arrayBuffer());
        };
        await receberMensagem({
          id: m.id,
          destino: de,
          telefone: m.from ?? null,
          deMim: false,
          texto,
          cartao: cartaoDe(m),
          em: new Date(Number(m.timestamp) * 1000),
          nome,
          encaminhada: !!(m.context?.forwarded || m.context?.frequently_forwarded),
          citada: m.context?.id ? { id: m.context.id, texto: "", deMim: m.context.from === ch.value?.metadata?.display_phone_number } : null,
          audio: m.audio ? { mime: m.audio.mime_type ?? "audio/ogg", buscar: baixar(m.audio) } : null,
          midia: arq ? { tipo: arq.tipo, mime: arq.a.mime_type, buscar: baixar(arq.a) } : null,
        });
      }
    }
  return Response.json({ ok: true });
}
