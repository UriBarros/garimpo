import { tr } from "@/lib/i18n";
import { integracao } from "@/lib/config";
import { receberMensagem } from "@/lib/conversa";
import { registrarLigacao } from "@/lib/ligacoes";
import { mensagemMudou } from "@/lib/mensagens";
import { completarMidia } from "@/lib/midias-antigas";
import { chegouPresenca } from "@/lib/presenca";
import { arquivoDa, contextoDe, copiaEmHd, lerMensagem, type Entrega, type LigacaoRecebida, type Presenca } from "@/lib/whatsapp";
import { marcaValida } from "@/lib/webhooks";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Msg = { key?: { remoteJid?: string; remoteJidAlt?: string; fromMe?: boolean; id?: string }; message?: Record<string, unknown> & { base64?: string; reactionMessage?: { key?: { id?: string }; text?: string } }; messageTimestamp?: number | string; pushName?: string; contextInfo?: Record<string, unknown> };
/** O que muda numa mensagem, em cada evento da Evolution. */
type Mudou = { keyId?: string; id?: string; fromMe?: boolean; status?: string; key?: { id?: string }; editedMessage?: Record<string, unknown> };
type Chamada = { id?: string; from?: string; chatId?: string; callerPn?: string; status?: string; isVideo?: boolean; isGroup?: boolean; date?: string };

const ENTREGA: Record<string, Entrega> = { ERROR: "FALHOU", SERVER_ACK: "ENVIADA", DELIVERY_ACK: "ENTREGUE", READ: "LIDA", PLAYED: "LIDA" };
const LIGACAO: Record<string, LigacaoRecebida["estado"]> = { offer: "TOCANDO", accept: "ATENDIDA", reject: "RECUSADA", timeout: "PERDIDA", terminate: "PERDIDA" };
const grupo = (jid: string) => jid.endsWith("@g.us") || jid.includes("broadcast") || jid.endsWith("@newsletter");
const fone = (jid?: string) => (jid?.endsWith("@s.whatsapp.net") ? jid.split("@")[0].split(":")[0] : null);

const PRESENCA: Record<string, Presenca["estado"]> = { available: "online", paused: "online", composing: "digitando", recording: "gravando" };
function presenca({ id, presences }: { id?: string; presences?: Record<string, { lastKnownPresence?: string; lastSeen?: number }> }) {
  const p = Object.values(presences ?? {})[0];
  if (id && p && !grupo(id)) chegouPresenca({ destinos: [id], estado: PRESENCA[p.lastKnownPresence ?? ""] ?? "offline", visto: p.lastSeen ? new Date(p.lastSeen * 1000).toISOString() : null });
}

async function mudou(evento: string, d: Mudou) {
  if (/update/.test(evento)) {
    if (d.keyId && d.fromMe && ENTREGA[d.status ?? ""]) await mensagemMudou({ id: d.keyId, tipo: "entrega", entrega: ENTREGA[d.status!] });
  } else if (/delete/.test(evento)) {
    if (d.id) await mensagemMudou({ id: d.id, tipo: "apagada" });
  } else {
    const texto = lerMensagem(d.editedMessage)?.texto;
    if (d.key?.id && texto) await mensagemMudou({ id: d.key.id, tipo: "edicao", texto });
  }
}

async function ligou(c: Chamada) {
  const de = c.from ?? "";
  const estado = LIGACAO[c.status ?? ""];
  if (!c.id || !de || !estado || grupo(c.chatId ?? de)) return;
  await registrarLigacao({ id: c.id, de, destino: (c.chatId ?? de).replace(/:\d+@/, "@"), telefone: fone(c.callerPn) ?? fone(de), video: !!c.isVideo, grupo: !!c.isGroup, estado, em: new Date(c.date ?? Date.now()) });
}

/** Base64 do arquivo: vem no webhook (se "Webhook base64" estiver ligado) ou é pedido à Evolution. */
function buscarArquivo(m: Msg) {
  return async () => {
    if (m.message?.base64) return Buffer.from(m.message.base64, "base64");
    const v = await integracao("whatsapp", "evolution");
    if (!v) throw new Error(tr("Evolution sem configuração"));
    const r = await fetch(`${String(v.url).replace(/\/+$/, "")}/chat/getBase64FromMediaMessage/${encodeURIComponent(String(v.instancia))}`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: String(v.apiKey) },
      body: JSON.stringify({ message: { key: { id: m.key?.id } }, convertToMp4: false }),
      signal: AbortSignal.timeout(30_000),
    });
    const d = (await r.json().catch(() => ({}))) as { base64?: string };
    if (!r.ok || !d.base64) throw new Error(tr("Evolution não devolveu o arquivo ({0})", r.status));
    return Buffer.from(d.base64, "base64");
  };
}

export async function POST(req: Request) {
  if (!(await marcaValida("evolution", new URL(req.url).searchParams.get("t")))) return Response.json({ ok: false }, { status: 401 });
  const e = (await req.json().catch(() => ({}))) as { event?: string; data?: unknown };
  const evento = (e.event ?? "").toLowerCase().replace(/_/g, ".");
  const itens = Array.isArray(e.data) ? e.data : e.data ? [e.data] : [];
  if (evento === "presence.update") for (const p of itens) presenca(p as Parameters<typeof presenca>[0]);
  if (evento === "call") for (const c of itens as Chamada[]) await ligou(c);
  if (/^messages\.(update|edited|delete)$/.test(evento)) for (const d of itens as Mudou[]) await mudou(evento, d);
  if (evento !== "messages.upsert") return Response.json({ ok: true });
  for (const m of itens as Msg[]) {
    const jid = m.key?.remoteJid ?? "";
    if (!m.key?.id || !jid || grupo(jid)) continue;
    const x = m.message ?? {};
    if (x.reactionMessage) {
      if (x.reactionMessage.key?.id) await mensagemMudou({ id: x.reactionMessage.key.id, tipo: "reacao", emoji: x.reactionMessage.text ?? "", deMim: !!m.key.fromMe });
      continue;
    }
    const hd = copiaEmHd(x);
    if (hd) {
      const dados = await buscarArquivo(m)().catch((e) => { console.error("[evolution] a versão em HD não baixou:", e instanceof Error ? e.message : e); return null; });
      if (dados) await completarMidia({ id: hd.de, hd: true, tipo: hd.arquivo.tipo, mime: hd.arquivo.mime, base64: dados.toString("base64") });
      continue;
    }
    const { base64: _, messageContextInfo: __, ...conteudo } = x;
    const lida = lerMensagem(conteudo);
    if (!lida) continue;
    const arq = arquivoDa(conteudo);
    // A Evolution põe a citação fora da mensagem em algumas versões e dentro em outras.
    const ctx = (m.contextInfo ?? contextoDe(conteudo)) as { stanzaId?: string; isForwarded?: boolean; quotedMessage?: Record<string, unknown> } | null;
    const alt = m.key.remoteJidAlt?.endsWith("@s.whatsapp.net") ? m.key.remoteJidAlt : jid.endsWith("@s.whatsapp.net") ? jid : null;
    await receberMensagem({
      id: m.key.id,
      destino: jid,
      telefone: alt ? alt.split("@")[0] : null,
      deMim: !!m.key.fromMe,
      texto: lida.texto,
      cartao: lida.cartao,
      em: new Date(Number(m.messageTimestamp ?? 0) * 1000 || Date.now()),
      nome: m.pushName ?? null,
      vistaUnica: lida.tipo === "vista_unica",
      encaminhada: !!ctx?.isForwarded,
      citada: ctx?.stanzaId ? { id: ctx.stanzaId, texto: lerMensagem(ctx.quotedMessage)?.texto ?? "", deMim: false } : null,
      audio: arq?.tipo === "audio" ? { buscar: buscarArquivo(m), mime: arq.mime } : null,
      midia: arq && arq.tipo !== "audio" ? { tipo: arq.tipo, mime: arq.mime, buscar: buscarArquivo(m) } : null,
    });
  }
  return Response.json({ ok: true });
}
