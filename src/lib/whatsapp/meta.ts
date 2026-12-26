import { tr } from "@/lib/i18n";
import type { Valores } from "@/lib/config";
import { variantes } from "@/lib/telefone";
import { fora, http } from "@/lib/whatsapp/comum";
import type { ClienteWhatsapp, OpcoesMensagem } from "@/lib/whatsapp/contrato";

const GRAPH = "https://graph.facebook.com/v21.0";

/** API oficial da Meta (Cloud API). Não edita nem apaga: a Meta não oferece. */
export function meta(v: Valores): ClienteWhatsapp {
  const h = { "content-type": "application/json", authorization: `Bearer ${v.token}` };
  const pid = String(v.phoneNumberId || "");
  const citar = (o?: OpcoesMensagem) => (o?.citar ? { context: { message_id: o.citar.id } } : {});
  /** Número vai em "to"; identificador de quem usa nome de usuário, em "recipient". */
  const para = (d: string) => (/^\d+$/.test(d) ? { to: d } : { recipient_type: "individual", recipient: d });
  const mandar = async (corpo: Record<string, unknown>) => {
    const r = await http<{ messages?: { id: string }[] }>(`${GRAPH}/${pid}/messages`, { method: "POST", headers: h, body: JSON.stringify({ messaging_product: "whatsapp", ...corpo }) });
    const id = r.messages?.[0]?.id;
    if (!id) throw new Error(tr("A Meta não devolveu o id da mensagem"));
    return { id, em: new Date() };
  };
  const subir = async (dados: Buffer, mime: string, nome: string) => {
    const tipo = mime.split(";")[0];
    const f = new FormData();
    f.append("messaging_product", "whatsapp");
    f.append("type", tipo);
    f.append("file", new Blob([new Uint8Array(dados)], { type: tipo }), nome);
    const up = await http<{ id?: string }>(`${GRAPH}/${pid}/media`, { method: "POST", headers: { authorization: `Bearer ${v.token}` }, body: f, timeoutMs: 180_000 });
    if (!up.id) throw new Error(tr("A Meta não aceitou o arquivo"));
    return up.id;
  };
  return {
    id: "meta",
    sabe: ["responder", "midia", "reagir", "lida", "ligacao", "recusar", "digitar"],
    async situacao() {
      try {
        const r = await http<{ display_phone_number?: string }>(`${GRAPH}/${pid}?fields=display_phone_number`, { headers: h, timeoutMs: 8000 });
        return { provedor: "meta", estado: "conectado", qr: null, numero: r.display_phone_number ?? null };
      } catch (e) {
        return fora("meta", e instanceof Error ? e.message : String(e));
      }
    },
    // A Cloud API não diz antes se o número tem WhatsApp: o erro aparece no envio.
    verificar: async (numero) => variantes(numero)[0] ?? null,
    async enviar(destino, texto, o) {
      const template = String(v.template || "");
      return mandar(
        o.primeira && template
          ? { ...para(destino), type: "template", template: { name: template, language: { code: "pt_BR" }, components: [{ type: "body", parameters: [{ type: "text", text: texto }] }] } }
          : { ...para(destino), type: "text", text: { body: texto, preview_url: true }, ...citar(o) },
      );
    },
    async enviarAudio(destino, audio, _mime, o) {
      return mandar({ ...para(destino), type: "audio", audio: { id: await subir(audio, "audio/ogg", "voz.ogg") }, ...citar(o) });
    },
    async enviarMidia(destino, a, o) {
      const tipo = ({ imagem: "image", video: "video", documento: "document" } as const)[a.tipo];
      const id = await subir(a.dados, a.mime, a.nome);
      return mandar({ ...para(destino), type: tipo, [tipo]: { id, ...(a.legenda ? { caption: a.legenda } : {}), ...(tipo === "document" ? { filename: a.nome } : {}) }, ...citar(o) });
    },
    async reagir(destino, ref, emoji) {
      await mandar({ ...para(destino), type: "reaction", reaction: { message_id: ref.id, emoji } });
    },
    // Marcar a última marca as anteriores também.
    async marcarLidas(_destino, ids) {
      if (ids.length) await http(`${GRAPH}/${pid}/messages`, { method: "POST", headers: h, body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: ids.at(-1) }) });
    },
    // Vale 25 s ou até a resposta sair, e só existe em cima de uma mensagem recebida, que fica como lida.
    digitarMarcaLida: true,
    async digitar(_destino, oque, ultima) {
      if (oque === "parou" || !ultima) return 0;
      await http(`${GRAPH}/${pid}/messages`, { method: "POST", headers: h, body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: ultima, typing_indicator: { type: "text" } }) });
      return 22_000;
    },
    async recusarLigacao(l) {
      await http(`${GRAPH}/${pid}/calls`, { method: "POST", headers: h, body: JSON.stringify({ messaging_product: "whatsapp", call_id: l.id, action: "reject" }) });
    },
  };
}
