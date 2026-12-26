import { tr } from "@/lib/i18n";
import type { Valores } from "@/lib/config";
import { variantes } from "@/lib/telefone";
import { fora, http, sem, soFoto } from "@/lib/whatsapp/comum";
import type { ClienteWhatsapp, OpcoesMensagem, Ref } from "@/lib/whatsapp/contrato";

/** Evolution API v2. */
export function evolution(v: Valores): ClienteWhatsapp {
  const base = sem(String(v.url || ""));
  const inst = encodeURIComponent(String(v.instancia || ""));
  const h = { "content-type": "application/json", apikey: String(v.apiKey || "") };
  const numero = (d: string) => (d.endsWith("@lid") ? d : d.split("@")[0]);
  const chave = (destino: string, ref: Ref) => ({ id: ref.id, fromMe: ref.deMim, remoteJid: destino.includes("@") ? destino : `${destino}@s.whatsapp.net` });
  const citar = (destino: string, o?: OpcoesMensagem) => (o?.citar ? { quoted: { key: chave(destino, o.citar), message: { conversation: o.citar.texto } } } : {});
  const pedir = async (rota: string, metodo: string, corpo: unknown) => void (await http(`${base}/${rota}/${inst}`, { method: metodo, headers: h, body: JSON.stringify(corpo), timeoutMs: 30_000 }));
  return {
    id: "evolution",
    sabe: ["responder", "midia", "reagir", "editar", "apagar", "lida", "ligacao", "presenca", "digitar"],
    async enviarMidia(destino, a, o) {
      const mediatype = { imagem: "image", video: "video", documento: "document" }[a.tipo];
      const r = await http<{ key?: { id?: string } }>(`${base}/message/sendMedia/${inst}`, { method: "POST", headers: h, body: JSON.stringify({ number: numero(destino), mediatype, mimetype: a.mime, caption: a.legenda, fileName: a.nome, media: a.dados.toString("base64"), ...citar(destino, o) }), timeoutMs: 180_000 });
      if (!r.key?.id) throw new Error(tr("A Evolution não devolveu o id do arquivo"));
      return { id: r.key.id, em: new Date() };
    },
    reagir: (destino, ref, emoji) => pedir("message/sendReaction", "POST", { key: chave(destino, ref), reaction: emoji }),
    editar: (destino, ref, texto) => pedir("chat/updateMessage", "POST", { number: numero(destino), text: texto, key: chave(destino, ref) }),
    apagar: (destino, ref) => pedir("chat/deleteMessageForEveryone", "DELETE", chave(destino, ref)),
    marcarLidas: (destino, ids) => pedir("chat/markMessageAsRead", "POST", { readMessages: ids.map((id) => chave(destino, { id, deMim: false })) }),
    // O sendPresence também assina a presença da pessoa. Ele só responde quando o tempo acaba: não se espera por ele.
    acompanhar: (destino) => pedir("chat/sendPresence", "POST", { number: numero(destino), presence: "available", delay: 0 }),
    largar: () => pedir("instance/setPresence", "POST", { presence: "unavailable" }),
    async digitar(destino, oque) {
      const p = pedir("chat/sendPresence", "POST", { number: numero(destino), presence: { digitando: "composing", gravando: "recording", parou: "paused" }[oque], delay: oque === "parou" ? 0 : 9000 }).catch(() => null);
      if (oque === "parou") await p;
      return 9000;
    },
    async perfil(destino) {
      return soFoto((await http<{ profilePictureUrl?: string | null }>(`${base}/chat/fetchProfilePictureUrl/${inst}`, { method: "POST", headers: h, body: JSON.stringify({ number: destino }) })).profilePictureUrl);
    },
    async situacao() {
      try {
        const r = await http<{ instance?: { state?: string } }>(`${base}/instance/connectionState/${inst}`, { headers: h, timeoutMs: 6000 });
        const s = r.instance?.state;
        return { provedor: "evolution", estado: s === "open" ? "conectado" : s === "connecting" ? "aguardando_qr" : "desconectado", qr: null, numero: null };
      } catch (e) {
        return fora("evolution", e instanceof Error ? e.message : String(e));
      }
    },
    async conectar() {
      const r = await http<{ base64?: string }>(`${base}/instance/connect/${inst}`, { headers: h });
      return { provedor: "evolution", estado: r.base64 ? "aguardando_qr" : "conectado", qr: r.base64 ?? null, numero: null };
    },
    async desconectar() {
      await http(`${base}/instance/logout/${inst}`, { method: "DELETE", headers: h }).catch(() => null);
      return { provedor: "evolution", estado: "desconectado", qr: null, numero: null };
    },
    async verificar(numero) {
      for (const n of variantes(numero)) {
        const r = await http<{ exists: boolean; jid: string }[]>(`${base}/chat/whatsappNumbers/${inst}`, { method: "POST", headers: h, body: JSON.stringify({ numbers: [n] }) });
        const achado = r.find((x) => x.exists);
        if (achado) return achado.jid;
      }
      return null;
    },
    async enviar(destino, texto, o) {
      const r = await http<{ key?: { id?: string } }>(`${base}/message/sendText/${inst}`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ number: numero(destino), text: texto, ...citar(destino, o), delay: Math.min(8000, 1500 + texto.length * 35) }),
        timeoutMs: 45_000,
      });
      if (!r.key?.id) throw new Error(tr("A Evolution não devolveu o id da mensagem"));
      return { id: r.key.id, em: new Date() };
    },
    async enviarAudio(destino, audio, _mime, o) {
      const r = await http<{ key?: { id?: string } }>(`${base}/message/sendWhatsAppAudio/${inst}`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ number: numero(destino), ...citar(destino, o), audio: audio.toString("base64"), encoding: true, delay: 3000 }),
        timeoutMs: 90_000,
      });
      if (!r.key?.id) throw new Error(tr("A Evolution não devolveu o id do áudio"));
      return { id: r.key.id, em: new Date() };
    },
  };
}

