import { integracao } from "@/lib/config";
import { receberMensagem } from "@/lib/conversa";
import { iguais } from "@/lib/cripto";
import { marcaValida } from "@/lib/webhooks";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Mensagem como a Evolution Go manda (evento "Message" do whatsmeow). JIDs chegam como texto. */
type Mensagem = {
  conversation?: string;
  extendedTextMessage?: { text?: string };
  imageMessage?: { caption?: string };
  videoMessage?: { caption?: string };
  audioMessage?: { mimetype?: string };
  /** Bytes da mídia, quando WEBHOOK_FILES está ligado (padrão). */
  base64?: string;
  /** Link da mídia, quando a Evolution Go guarda no S3/MinIO. */
  mediaUrl?: string;
};
type Info = { ID?: string; Chat?: string; Sender?: string; SenderAlt?: string; RecipientAlt?: string; IsFromMe?: boolean; IsGroup?: boolean; PushName?: string; Timestamp?: string };
type Evento = { event?: string; instanceToken?: string; data?: { Info?: Info; Message?: Mensagem } };

/** Número de telefone de um JID de pessoa ("5511…:24@s.whatsapp.net" → "5511…"); null para LID e o resto. */
const numeroDe = (jid?: string) => (jid?.endsWith("@s.whatsapp.net") ? jid.split("@")[0].split(":")[0] : null);

/** Áudio: vem em base64 no webhook, por link (S3) ou é pedido de volta à Evolution Go. */
function buscarAudio(msg: Mensagem) {
  return async () => {
    if (msg.base64) return Buffer.from(msg.base64.replace(/^data:[^,]*,/, ""), "base64");
    if (msg.mediaUrl) {
      const r = await fetch(msg.mediaUrl, { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`Evolution Go: áudio indisponível (${r.status})`);
      return Buffer.from(await r.arrayBuffer());
    }
    const v = await integracao("whatsapp", "evolution_go");
    if (!v) throw new Error("Evolution Go sem configuração");
    const r = await fetch(`${String(v.url).replace(/\/+$/, "")}/message/downloadmedia`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: String(v.token) },
      body: JSON.stringify({ message: msg }),
      signal: AbortSignal.timeout(30_000),
    });
    const d = (await r.json().catch(() => ({}))) as { data?: { base64?: string } };
    if (!r.ok || !d.data?.base64) throw new Error(`Evolution Go não devolveu o áudio (${r.status})`);
    return Buffer.from(d.data.base64.replace(/^data:[^,]*,/, ""), "base64");
  };
}

/** Webhook da Evolution Go. O endereço (com a marca ?t=) é cadastrado sozinho ao conectar. */
export async function POST(req: Request) {
  if (!(await marcaValida("evolution_go", new URL(req.url).searchParams.get("t")))) return Response.json({ ok: false }, { status: 401 });
  const e = (await req.json().catch(() => ({}))) as Evento;
  if (e.event !== "Message") return Response.json({ ok: true });

  // Só a instância configurada aqui: outra instância apontando para o mesmo endereço é ignorada.
  const v = await integracao("whatsapp", "evolution_go");
  if (v?.token && e.instanceToken && !iguais(e.instanceToken, String(v.token))) return Response.json({ ok: true });

  const info = e.data?.Info;
  const msg = e.data?.Message ?? {};
  const chat = info?.Chat ?? "";
  if (!info?.ID || !chat || info.IsGroup || !/@(s\.whatsapp\.net|lid)$/.test(chat)) return Response.json({ ok: true });

  const texto = msg.conversation ?? msg.extendedTextMessage?.text ?? msg.imageMessage?.caption ?? msg.videoMessage?.caption ?? (msg.audioMessage ? "[áudio]" : null);
  if (!texto) return Response.json({ ok: true });

  // O chat pode vir como LID (@lid): o número de verdade fica no Alt (ou no Sender, quando é a outra pessoa que escreve).
  const telefone = numeroDe(chat) ?? numeroDe(info.IsFromMe ? info.RecipientAlt : info.SenderAlt) ?? (info.IsFromMe ? null : numeroDe(info.Sender));
  const em = new Date(info.Timestamp ?? "");

  await receberMensagem({
    id: info.ID,
    destino: chat,
    telefone,
    deMim: !!info.IsFromMe,
    texto,
    em: Number.isFinite(em.getTime()) ? em : new Date(),
    nome: info.IsFromMe ? null : (info.PushName ?? null),
    audio: msg.audioMessage ? { buscar: buscarAudio(msg), mime: msg.audioMessage.mimetype ?? "audio/ogg" } : null,
  });
  return Response.json({ ok: true });
}
