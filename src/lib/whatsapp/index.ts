import "server-only";

import QRCode from "qrcode";

import { ativo, type Valores } from "@/lib/config";
import { variantes } from "@/lib/telefone";
import { enderecosWebhook } from "@/lib/webhooks";

/**
 * Uma interface para todos os provedores de WhatsApp. O resto do sistema só
 * chama `whatsapp()` e não sabe se do outro lado está Baileys, Evolution,
 * a API da Meta ou a Z-API.
 */

export type Estado = "sem_configuracao" | "fora_do_ar" | "desconectado" | "aguardando_qr" | "reconectando" | "conectado";
export type Situacao = { provedor: string | null; estado: Estado; qr: string | null; numero: string | null; detalhe?: string };

export type ClienteWhatsapp = {
  id: string;
  situacao(): Promise<Situacao>;
  /** Pede o QR (Baileys, Evolution, Z-API). */
  conectar?(): Promise<Situacao>;
  desconectar?(): Promise<Situacao>;
  /** Destino aceito pelo WhatsApp (JID ou número); null = o número não tem WhatsApp. */
  verificar(numero: string): Promise<string | null>;
  enviar(destino: string, texto: string, opcoes: { primeira: boolean }): Promise<{ id: string; em: Date }>;
  /** Nota de voz (ogg/opus), como se tivesse gravado no celular. */
  enviarAudio(destino: string, audio: Buffer, mime: string): Promise<{ id: string; em: Date }>;
};

export class WhatsappIndisponivel extends Error {}

async function http<T>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(init.timeoutMs ?? 20_000), cache: "no-store" });
  } catch (e) {
    throw new WhatsappIndisponivel(`Sem resposta de ${new URL(url).host}: ${e instanceof Error ? e.message : e}`);
  }
  const texto = await r.text();
  if (r.status === 409) throw new WhatsappIndisponivel("WhatsApp desconectado");
  if (!r.ok) throw new Error(`${new URL(url).host} respondeu ${r.status}: ${texto.slice(0, 240)}`);
  return (texto ? JSON.parse(texto) : {}) as T;
}

const sem = (base: string) => base.replace(/\/+$/, "");
const fora = (p: string, detalhe: string): Situacao => ({ provedor: p, estado: "fora_do_ar", qr: null, numero: null, detalhe });

// ------------------------------------------------------------------ Baileys

function baileys(v: Valores): ClienteWhatsapp {
  const base = sem(String(v.url || "http://127.0.0.1:4320"));
  const h = { "content-type": "application/json", "x-whatsapp-token": String(v.token || "") };
  const situ = (s: { estado: Estado; qr: string | null; numero: string | null }): Situacao => ({ provedor: "baileys", ...s });
  return {
    id: "baileys",
    async situacao() {
      try {
        return situ(await http(`${base}/estado`, { headers: h, timeoutMs: 4000 }));
      } catch (e) {
        return fora("baileys", `O serviço servicos/whatsapp não respondeu em ${base}. Rode "npm run tudo" ou "npm start" dentro de servicos/whatsapp. (${e instanceof Error ? e.message : e})`);
      }
    },
    conectar: async () => situ(await http(`${base}/conectar`, { method: "POST", headers: h, body: "{}" })),
    desconectar: async () => situ(await http(`${base}/desconectar`, { method: "POST", headers: h, body: "{}" })),
    async verificar(numero) {
      const r = await http<{ achado: { jid: string } | null }>(`${base}/verificar`, { method: "POST", headers: h, body: JSON.stringify({ telefone: numero }), timeoutMs: 30_000 });
      return r.achado?.jid ?? null;
    },
    async enviar(destino, texto) {
      const r = await http<{ id: string; em: string }>(`${base}/enviar`, { method: "POST", headers: h, body: JSON.stringify({ jid: destino, texto }), timeoutMs: 45_000 });
      return { id: r.id, em: new Date(r.em) };
    },
    async enviarAudio(destino, audio, mime) {
      const r = await http<{ id: string; em: string }>(`${base}/enviar-audio`, { method: "POST", headers: h, body: JSON.stringify({ jid: destino, base64: audio.toString("base64"), mimetype: mime }), timeoutMs: 90_000 });
      return { id: r.id, em: new Date(r.em) };
    },
  };
}

// ------------------------------------------------------------------ Evolution API (v2)

function evolution(v: Valores): ClienteWhatsapp {
  const base = sem(String(v.url || ""));
  const inst = encodeURIComponent(String(v.instancia || ""));
  const h = { "content-type": "application/json", apikey: String(v.apiKey || "") };
  return {
    id: "evolution",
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
    async enviar(destino, texto) {
      const r = await http<{ key?: { id?: string } }>(`${base}/message/sendText/${inst}`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ number: destino.split("@")[0], text: texto, delay: Math.min(8000, 1500 + texto.length * 35) }),
        timeoutMs: 45_000,
      });
      if (!r.key?.id) throw new Error("A Evolution não devolveu o id da mensagem");
      return { id: r.key.id, em: new Date() };
    },
    async enviarAudio(destino, audio) {
      const r = await http<{ key?: { id?: string } }>(`${base}/message/sendWhatsAppAudio/${inst}`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ number: destino.split("@")[0], audio: audio.toString("base64"), encoding: true, delay: 3000 }),
        timeoutMs: 90_000,
      });
      if (!r.key?.id) throw new Error("A Evolution não devolveu o id do áudio");
      return { id: r.key.id, em: new Date() };
    },
  };
}

// ------------------------------------------------------------------ Evolution Go

/**
 * Evolution Go (github.com/evolution-foundation/evolution-go): outra API que a
 * Evolution v2. A instância é achada pelo token no header `apikey` (não vai no
 * caminho), as respostas vêm em `{ data }` e o webhook é o evento "Message" do
 * whatsmeow. Ao conectar, o Garimpo aponta o webhook da instância para ele.
 */
type EvoGoMsg = { data?: { Info?: { ID?: string } } };

function evolutionGo(v: Valores): ClienteWhatsapp {
  const base = sem(String(v.url || ""));
  const h = { "content-type": "application/json", apikey: String(v.token || "") };
  const situ = (estado: Estado, qr: string | null = null, numero: string | null = null): Situacao => ({ provedor: "evolution_go", estado, qr, numero });
  const idDe = (r: EvoGoMsg, oque: string) => {
    const id = r.data?.Info?.ID;
    if (!id) throw new Error(`A Evolution Go não devolveu o id ${oque}`);
    return { id, em: new Date() };
  };
  return {
    id: "evolution_go",
    async situacao() {
      try {
        const r = await http<{ data?: { Connected?: boolean; LoggedIn?: boolean } }>(`${base}/instance/status`, { headers: h, timeoutMs: 6000 });
        const { Connected: on, LoggedIn: logado } = r.data ?? {};
        // Ligado sem login = cliente no ar esperando a leitura do QR.
        return situ(logado ? (on ? "conectado" : "reconectando") : on ? "aguardando_qr" : "desconectado");
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        return fora("evolution_go", / 401: /.test(msg) ? "A Evolution Go recusou o token: use o token da instância (não a GLOBAL_API_KEY)." : msg);
      }
    },
    async conectar() {
      // Sobe o cliente da instância e cadastra o webhook do Garimpo (só o evento de mensagem).
      const webhookUrl = (await enderecosWebhook()).evolution_go?.[0] ?? "";
      await http(`${base}/instance/connect`, { method: "POST", headers: h, body: JSON.stringify({ webhookUrl, subscribe: ["MESSAGE"] }) });
      let r: { data?: { qrcode?: string; code?: string } };
      try {
        r = await http(`${base}/instance/qr`, { headers: h, timeoutMs: 20_000 });
      } catch (e) {
        if (/already logged in/i.test(e instanceof Error ? e.message : "")) return situ("conectado");
        throw e;
      }
      const { qrcode, code } = r.data ?? {};
      const qr = qrcode?.startsWith("data:") ? qrcode : code ? await QRCode.toDataURL(code, { margin: 1, width: 320 }) : null;
      return situ(qr ? "aguardando_qr" : "desconectado", qr);
    },
    async desconectar() {
      await http(`${base}/instance/logout`, { method: "DELETE", headers: h }).catch(() => null);
      return situ("desconectado");
    },
    async verificar(numero) {
      const vs = variantes(numero);
      if (!vs.length) return null;
      const r = await http<{ data?: { Users?: { Query?: string; IsInWhatsapp?: boolean; JID?: string; RemoteJID?: string }[] } }>(`${base}/user/check`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ number: vs }),
        timeoutMs: 30_000,
      });
      const achado = (r.data?.Users ?? []).find((u) => u.IsInWhatsapp);
      return achado ? (achado.JID || achado.RemoteJID || null) : null;
    },
    async enviar(destino, texto) {
      const r = await http<EvoGoMsg>(`${base}/send/text`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ number: destino, text: texto, delay: Math.min(8000, 1500 + texto.length * 35) }),
        timeoutMs: 45_000,
      });
      return idDe(r, "da mensagem");
    },
    async enviarAudio(destino, audio) {
      // type "audio" vira nota de voz (PTT); a Evolution Go converte para ogg/opus.
      const r = await http<EvoGoMsg>(`${base}/send/media`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ number: destino, type: "audio", url: audio.toString("base64"), delay: 3000 }),
        timeoutMs: 90_000,
      });
      return idDe(r, "do áudio");
    },
  };
}

// ------------------------------------------------------------------ Meta (Cloud API)

const GRAPH = "https://graph.facebook.com/v21.0";

function meta(v: Valores): ClienteWhatsapp {
  const h = { "content-type": "application/json", authorization: `Bearer ${v.token}` };
  const pid = String(v.phoneNumberId || "");
  return {
    id: "meta",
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
    async enviar(destino, texto, { primeira }) {
      const template = String(v.template || "");
      const corpo =
        primeira && template
          ? { messaging_product: "whatsapp", to: destino, type: "template", template: { name: template, language: { code: "pt_BR" }, components: [{ type: "body", parameters: [{ type: "text", text: texto }] }] } }
          : { messaging_product: "whatsapp", to: destino, type: "text", text: { body: texto, preview_url: true } };
      const r = await http<{ messages?: { id: string }[] }>(`${GRAPH}/${pid}/messages`, { method: "POST", headers: h, body: JSON.stringify(corpo) });
      const id = r.messages?.[0]?.id;
      if (!id) throw new Error("A Meta não devolveu o id da mensagem");
      return { id, em: new Date() };
    },
    async enviarAudio(destino, audio) {
      const f = new FormData();
      f.append("messaging_product", "whatsapp");
      f.append("type", "audio/ogg");
      f.append("file", new Blob([new Uint8Array(audio)], { type: "audio/ogg" }), "voz.ogg");
      const up = await http<{ id?: string }>(`${GRAPH}/${pid}/media`, { method: "POST", headers: { authorization: `Bearer ${v.token}` }, body: f, timeoutMs: 60_000 });
      if (!up.id) throw new Error("A Meta não aceitou o áudio");
      const r = await http<{ messages?: { id: string }[] }>(`${GRAPH}/${pid}/messages`, { method: "POST", headers: h, body: JSON.stringify({ messaging_product: "whatsapp", to: destino, type: "audio", audio: { id: up.id } }) });
      const id = r.messages?.[0]?.id;
      if (!id) throw new Error("A Meta não devolveu o id do áudio");
      return { id, em: new Date() };
    },
  };
}

// ------------------------------------------------------------------ Z-API

function zapi(v: Valores): ClienteWhatsapp {
  const base = `https://api.z-api.io/instances/${encodeURIComponent(String(v.instancia || ""))}/token/${encodeURIComponent(String(v.token || ""))}`;
  const h: Record<string, string> = { "content-type": "application/json" };
  if (v.clientToken) h["Client-Token"] = String(v.clientToken);
  return {
    id: "zapi",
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
    async enviar(destino, texto) {
      const r = await http<{ messageId?: string; id?: string; zaapId?: string }>(`${base}/send-text`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ phone: destino, message: texto, delayTyping: Math.min(15, Math.ceil(texto.length / 30)) }),
        timeoutMs: 45_000,
      });
      const id = r.messageId ?? r.id ?? r.zaapId;
      if (!id) throw new Error("A Z-API não devolveu o id da mensagem");
      return { id, em: new Date() };
    },
    async enviarAudio(destino, audio) {
      const r = await http<{ messageId?: string; id?: string; zaapId?: string }>(`${base}/send-audio`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ phone: destino, audio: `data:audio/ogg;base64,${audio.toString("base64")}`, waveform: true, delayMessage: 3 }),
        timeoutMs: 90_000,
      });
      const id = r.messageId ?? r.id ?? r.zaapId;
      if (!id) throw new Error("A Z-API não devolveu o id do áudio");
      return { id, em: new Date() };
    },
  };
}

const FABRICAS: Record<string, (v: Valores) => ClienteWhatsapp> = { baileys, evolution, evolution_go: evolutionGo, meta, zapi };

export function clienteDe(provedor: string, v: Valores): ClienteWhatsapp {
  const f = FABRICAS[provedor];
  if (!f) throw new Error(`Provedor de WhatsApp desconhecido: ${provedor}`);
  return f(v);
}

/** O cliente do provedor ligado em Conexões; null se nenhum está ligado. */
export async function whatsapp(): Promise<ClienteWhatsapp | null> {
  const a = await ativo("whatsapp");
  if (!a) return null;
  return FABRICAS[a.id]?.(a.valores) ?? null;
}

export async function situacaoWhatsapp(): Promise<Situacao> {
  const c = await whatsapp();
  if (!c) return { provedor: null, estado: "sem_configuracao", qr: null, numero: null };
  return c.situacao();
}

/** Mensagem que chegou, já no formato comum. */
export type Recebida = {
  id: string;
  /** JID ou número do outro lado. */
  destino: string;
  telefone: string | null;
  deMim: boolean;
  texto: string;
  em: Date;
  /** Nome que a pessoa pôs no WhatsApp (quando o provedor manda). */
  nome?: string | null;
  /** Áudio da mensagem: os bytes, ou como buscá-los. Vira arquivo + transcrição. */
  audio?: { base64?: string; buscar?: () => Promise<Buffer>; mime?: string | null } | null;
};
