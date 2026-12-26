import { tr } from "@/lib/i18n";
import { receberMensagem } from "@/lib/conversa";
import { registrarLigacao } from "@/lib/ligacoes";
import { mensagemMudou } from "@/lib/mensagens";
import { chegouPresenca } from "@/lib/presenca";
import { lerVcard, SO_NO_CELULAR, type Cartao, type Entrega, type Presenca } from "@/lib/whatsapp";
import { marcaValida } from "@/lib/webhooks";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const baixar = (url: string) => async () => {
  const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(tr("Z-API: arquivo indisponível ({0})", r.status));
  return Buffer.from(await r.arrayBuffer());
};

type Arq = { caption?: string; mimeType?: string; viewOnce?: boolean };
type Vcard = { displayName?: string; vCard?: string; phones?: string[] };
type Pix = { currency?: string; key?: string; merchantName?: string; value?: number; referenceId?: string };
type Corpo = {
  type?: string; ids?: string[]; status?: string; lastSeen?: number | null; messageId?: string; phone?: string; fromMe?: boolean; isGroup?: boolean; isEdit?: boolean; forwarded?: boolean; referenceMessageId?: string;
  notification?: string; callId?: string; callDirection?: string; isVideo?: boolean; reaction?: { value?: string; referencedMessage?: { messageId?: string } };
  text?: { message?: string }; image?: Arq & { imageUrl?: string }; video?: Arq & { videoUrl?: string }; sticker?: Arq & { stickerUrl?: string }; document?: Arq & { fileName?: string; documentUrl?: string }; audio?: Arq & { audioUrl?: string }; momment?: number; contact?: Vcard; contacts?: Vcard[]; location?: { latitude?: number; longitude?: number; name?: string; address?: string }; buttonsMessage?: { message?: string; imageUrl?: string | null; videoUrl?: string | null; buttons?: { buttonText?: { displayText?: string } }[] };
  buttonsResponseMessage?: { message?: string }; listResponseMessage?: { message?: string; title?: string }; poll?: { question?: string; pollMaxOptions?: number; options?: { name?: string }[] }; pollVote?: unknown; pixKeyMessage?: Pix; pixPaymentRequest?: Pix; interactiveMessage?: unknown;
  order?: { orderId?: string; message?: string; orderTitle?: string; currency?: string; total?: number; products?: { name?: string; quantity?: number }[] }; hydratedTemplate?: { message?: string; title?: string; footer?: string }; senderName?: string; chatName?: string;
};
/** O que a Z-API manda além de texto e arquivo. */
function cartaoDe(m: Corpo): { texto: string; cartao?: Cartao } | null {
  const contatos = m.contacts ?? (m.contact ? [m.contact] : null);
  if (contatos) return { texto: "[contato]", cartao: { contatos: contatos.map((c) => { const v = lerVcard(c.vCard, c.displayName); return { nome: v.nome, telefones: c.phones?.length ? c.phones : v.telefones }; }) } };
  if (m.location?.latitude != null && m.location.longitude != null) return { texto: "[localização]", cartao: { local: { lat: m.location.latitude, lng: m.location.longitude, nome: m.location.name || undefined, endereco: m.location.address || undefined } } };
  const pix = m.pixPaymentRequest ?? m.pixKeyMessage;
  if (pix) return { texto: "[cobrança]", cartao: { pix: { chave: pix.key, recebedor: pix.merchantName }, ...(pix.value ? { cobranca: { numero: pix.referenceId, moeda: pix.currency ?? "BRL", total: Math.round(pix.value * 100), itens: [] } } : {}) } };
  if (m.buttonsMessage) return { texto: m.buttonsMessage.message || "[opções]", cartao: { botoes: (m.buttonsMessage.buttons ?? []).flatMap((b) => (b.buttonText?.displayText ? [{ tipo: "resposta" as const, nome: b.buttonText.displayText }] : [])) } };
  const resposta = m.buttonsResponseMessage?.message ?? m.listResponseMessage?.title ?? m.listResponseMessage?.message;
  if (resposta) return { texto: resposta };
  if (m.poll) return { texto: m.poll.question || tr("Enquete"), cartao: { enquete: { opcoes: (m.poll.options ?? []).map((o) => ({ nome: o.name ?? "?" })), varias: m.poll.pollMaxOptions !== 1 } } };
  if (m.order) return { texto: m.order.message || tr("Pedido pelo catálogo"), cartao: { cobranca: { numero: m.order.orderId, moeda: m.order.currency ?? "BRL", itens: (m.order.products ?? []).map((p) => ({ nome: p.name ?? tr("Produto"), quantidade: p.quantity })) } } };
  if (m.hydratedTemplate) return { texto: m.hydratedTemplate.message || m.hydratedTemplate.title || SO_NO_CELULAR };
  // Voto de enquete muda a enquete; o resto que chegou como mensagem e não se conhece vira aviso.
  return m.type === "ReceivedCallback" && !m.pollVote ? { texto: SO_NO_CELULAR } : null;
}

/** Quem esconde o número chega como "…@lid". */
const fone = (p: string) => (/^\d+$/.test(p) ? p : null);
const ENTREGA: Record<string, Entrega> = { SENT: "ENVIADA", RECEIVED: "ENTREGUE", READ: "LIDA", PLAYED: "LIDA" };

const PRESENCA: Record<string, Presenca["estado"]> = { AVAILABLE: "online", PAUSED: "online", COMPOSING: "digitando", RECORDING: "gravando" };

/** Webhook da Z-API: o mesmo endereço em "ao receber", em "status da mensagem" e em "status do chat". */
export async function POST(req: Request) {
  if (!(await marcaValida("zapi", new URL(req.url).searchParams.get("t")))) return Response.json({ ok: false }, { status: 401 });
  const m = (await req.json().catch(() => ({}))) as Corpo;
  if (m.type === "MessageStatusCallback") {
    for (const id of m.ids ?? []) if (ENTREGA[m.status ?? ""]) await mensagemMudou({ id, tipo: "entrega", entrega: ENTREGA[m.status!] });
    return Response.json({ ok: true });
  }
  if (m.type === "PresenceChatCallback") {
    const visto = Number(m.lastSeen);
    if (m.phone && !m.isGroup) chegouPresenca({ destinos: [m.phone], estado: PRESENCA[m.status ?? ""] ?? "offline", visto: visto > 0 ? new Date(visto > 1e12 ? visto : visto * 1000).toISOString() : null });
    return Response.json({ ok: true });
  }
  if (m.notification?.startsWith("CALL_")) {
    const perdida = m.notification.startsWith("CALL_MISSED");
    if (m.callId && m.phone && !m.fromMe && m.callDirection !== "outgoing" && !m.isGroup) await registrarLigacao({ id: m.callId, de: m.phone, destino: m.phone, telefone: fone(m.phone), nome: m.senderName ?? m.chatName ?? null, video: !!m.isVideo || m.notification.endsWith("VIDEO"), grupo: false, estado: perdida ? "PERDIDA" : "TOCANDO", em: new Date(m.momment ?? Date.now()) });
    return Response.json({ ok: true });
  }
  if (!m.messageId || !m.phone || m.isGroup) return Response.json({ ok: true });
  if (m.reaction) {
    if (m.reaction.referencedMessage?.messageId) await mensagemMudou({ id: m.reaction.referencedMessage.messageId, tipo: "reacao", emoji: m.reaction.value ?? "", deMim: !!m.fromMe });
    return Response.json({ ok: true });
  }
  const vistaUnica = !!(m.image?.viewOnce || m.video?.viewOnce || m.audio?.viewOnce);
  const arq = vistaUnica ? null : m.image ? { tipo: "imagem" as const, url: m.image.imageUrl, mime: m.image.mimeType, texto: m.image.caption || "[imagem]" } : m.video ? { tipo: "video" as const, url: m.video.videoUrl, mime: m.video.mimeType, texto: m.video.caption || "[vídeo]" } : m.sticker ? { tipo: "figurinha" as const, url: m.sticker.stickerUrl, mime: m.sticker.mimeType, texto: "[figurinha]" } : m.document ? { tipo: "documento" as const, url: m.document.documentUrl, mime: m.document.mimeType, texto: m.document.caption || `[documento${m.document.fileName ? `: ${m.document.fileName}` : ""}]` } : null;
  const outro = m.text || arq || m.audio || vistaUnica || m.notification ? null : cartaoDe(m);
  const texto = vistaUnica ? "[visualização única]" : m.text?.message ?? arq?.texto ?? (m.audio ? "[áudio]" : null) ?? outro?.texto;
  if (!texto) return Response.json({ ok: true });
  if (m.isEdit && (await mensagemMudou({ id: m.messageId, tipo: "edicao", texto }))) return Response.json({ ok: true });
  await receberMensagem({ id: m.messageId, destino: m.phone, telefone: fone(m.phone), deMim: !!m.fromMe, texto,
    em: new Date(m.momment ?? Date.now()),
    nome: m.senderName ?? m.chatName ?? null,
    vistaUnica,
    cartao: outro?.cartao,
    encaminhada: !!m.forwarded,
    citada: m.referenceMessageId ? { id: m.referenceMessageId, texto: "", deMim: false } : null,
    audio: !vistaUnica && m.audio?.audioUrl
      ? {
          mime: m.audio.mimeType ?? "audio/ogg",
          buscar: baixar(m.audio.audioUrl),
        }
      : null,
    midia: arq?.url ? { tipo: arq.tipo, mime: arq.mime, buscar: baixar(arq.url) } : null,
  });
  return Response.json({ ok: true });
}
