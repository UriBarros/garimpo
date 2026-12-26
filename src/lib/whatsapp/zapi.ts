import { tr } from "@/lib/i18n";
import type { Valores } from "@/lib/config";
import { variantes } from "@/lib/telefone";
import { dataUrl, fora, http, soFoto } from "@/lib/whatsapp/comum";
import type { ClienteWhatsapp, OpcoesMensagem } from "@/lib/whatsapp/contrato";

/** Z-API. */
export function zapi(v: Valores): ClienteWhatsapp {
  const base = `https://api.z-api.io/instances/${encodeURIComponent(String(v.instancia || ""))}/token/${encodeURIComponent(String(v.token || ""))}`;
  const h: Record<string, string> = { "content-type": "application/json" };
  if (v.clientToken) h["Client-Token"] = String(v.clientToken);
  const citar = (o?: OpcoesMensagem) => (o?.citar ? { messageId: o.citar.id } : {});
  const mandar = async (rota: string, corpo: unknown, timeoutMs: number) => {
    const r = await http<{ messageId?: string; id?: string; zaapId?: string }>(`${base}/${rota}`, { method: "POST", headers: h, body: JSON.stringify(corpo), timeoutMs });
    const id = r.messageId ?? r.id ?? r.zaapId;
    if (!id) throw new Error(tr("A Z-API não devolveu o id da mensagem"));
    return { id, em: new Date() };
  };
  return {
    id: "zapi",
    sabe: ["responder", "midia", "reagir", "editar", "apagar", "lida", "ligacao", "presenca"],
    async perfil(destino) {
      const r = await http<{ link?: string } | { link?: string }[]>(`${base}/profile-picture?phone=${encodeURIComponent(destino)}`, { headers: h });
      return soFoto((Array.isArray(r) ? r[0] : r)?.link);
    },
    async situacao() {
      try {
        const r = await http<{ connected?: boolean }>(`${base}/status`, { headers: h, timeoutMs: 6000 });
        return { provedor: "zapi", estado: r.connected ? "conectado" : "desconectado", qr: null, numero: null };
      } catch (e) {
        return fora("zapi", e instanceof Error ? e.message : String(e));
      }
    },
    async conectar() {
      const r = await http<{ value?: string; connected?: boolean }>(`${base}/qr-code/image`, { headers: h });
      if (r.connected) return { provedor: "zapi", estado: "conectado", qr: null, numero: null };
      const qr = r.value ? (r.value.startsWith("data:") ? r.value : `data:image/png;base64,${r.value}`) : null;
      return { provedor: "zapi", estado: "aguardando_qr", qr, numero: null };
    },
    async desconectar() {
      await http(`${base}/disconnect`, { headers: h }).catch(() => null);
      return { provedor: "zapi", estado: "desconectado", qr: null, numero: null };
    },
    async verificar(numero) {
      for (const n of variantes(numero)) {
        const r = await http<{ exists?: boolean }>(`${base}/phone-exists/${n}`, { headers: h });
        if (r.exists) return n;
      }
      return null;
    },
    enviar: (destino, texto, o) => mandar("send-text", { phone: destino, message: texto, delayTyping: Math.min(15, Math.ceil(texto.length / 30)), ...citar(o) }, 45_000),
    enviarAudio: (destino, audio, _mime, o) => mandar("send-audio", { phone: destino, audio: dataUrl(audio, "audio/ogg"), waveform: true, delayMessage: 3, ...citar(o) }, 90_000),
    enviarMidia(destino, a, o) {
      const arquivo = dataUrl(a.dados, a.mime);
      const comum = { phone: destino, caption: a.legenda, ...citar(o) };
      if (a.tipo === "imagem") return mandar("send-image", { ...comum, image: arquivo }, 180_000);
      if (a.tipo === "video") return mandar("send-video", { ...comum, video: arquivo }, 180_000);
      const ext = a.nome.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
      return mandar(`send-document/${ext}`, { ...comum, document: arquivo, fileName: a.nome }, 180_000);
    },
    async reagir(destino, ref, emoji) {
      await http(`${base}/${emoji ? "send-reaction" : "send-remove-reaction"}`, { method: "POST", headers: h, body: JSON.stringify({ phone: destino, messageId: ref.id, ...(emoji ? { reaction: emoji } : {}) }) });
    },
    async editar(destino, ref, texto) {
      await http(`${base}/send-text`, { method: "POST", headers: h, body: JSON.stringify({ phone: destino, message: texto, editMessageId: ref.id }) });
    },
    async apagar(destino, ref) {
      await http(`${base}/messages?${new URLSearchParams({ messageId: ref.id, phone: destino, owner: String(ref.deMim) })}`, { method: "DELETE", headers: h });
    },
    async marcarLidas(destino, ids) {
      for (const messageId of ids) await http(`${base}/read-message`, { method: "POST", headers: h, body: JSON.stringify({ phone: destino, messageId }) });
    },
  };
}
