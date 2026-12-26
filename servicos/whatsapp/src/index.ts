/**
 * WhatsApp do Garimpo — serviço local (127.0.0.1 por padrão; WHATSAPP_HOST=0.0.0.0 no Docker).
 *
 * - Uma sessão Baileys, salva em disco (.sessao/). Conecta por QR code, mostrado na página Conversas.
 * - A Garimpo fala com ele por HTTP com o cabeçalho x-whatsapp-token (= WHATSAPP_TOKEN).
 * - Só recebe e envia: avisa a Garimpo do que chega (POST /api/whatsapp/baileys…) e
 *   faz o que a Garimpo mandar (POST /enviar, /reagir…). Quem decide o que dizer é o agente externo, pela
 *   API da Garimpo. Sem banco aqui.
 *
 * Números: a Garimpo guarda só dígitos com DDD (sem o 55). Para enviar, /verificar acha o JID que
 * o WhatsApp aceita (com e sem o nono dígito, via onWhatsApp). Conversa que chega por @lid tem o
 * telefone resolvido pelo remoteJidAlt ou pelo mapa LID→PN do Baileys.
 */
import http from "node:http";
import path from "node:path";
import fs from "node:fs/promises";
import { timingSafeEqual } from "node:crypto";
import makeWASocket, {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  getBinaryNodeChild,
  isJidBroadcast,
  isJidGroup,
  isJidNewsletter,
  isJidStatusBroadcast,
  jidNormalizedUser,
  proto,
  useMultiFileAuthState,
  USyncQuery,
  USyncUser,
  type AnyMessageContent,
  type BinaryNode,
  type Contact,
  type WACallEvent,
  type WAMessage,
  type WASocket,
} from "@whiskeysockets/baileys";
import pino from "pino";
import QRCode from "qrcode";
import { z } from "zod";

import { conversasDoPacote, type ConversaAntiga } from "./historico";
import { arquivoDa, contextoDe, copiaEmHd, lerMensagem, MAX_TEXTO, SO_NO_CELULAR } from "./leitor";

try { process.loadEnvFile(); } catch { /* sem .env: usa só o ambiente do processo */ }

const HOST = process.env.WHATSAPP_HOST || "127.0.0.1";
const PORT = Number(process.env.WHATSAPP_PORT) || 4320;
const TOKEN = process.env.WHATSAPP_TOKEN || "";
const APP_URL = (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const SESSAO_DIR = path.resolve(process.cwd(), ".sessao");
const MAX_BODY_BYTES = 20_000;
/** Voz, foto, vídeo e documento vão em base64. */
const MAX_ARQUIVO_BYTES = 30_000_000;

type Estado = "desconectado" | "aguardando_qr" | "reconectando" | "conectado";

const log = pino({ level: "silent" });
// A biblioteca de criptografia imprime a sessão inteira, com as chaves: do que ela escreve, só o texto passa.
for (const n of ["info", "warn"] as const) {
  const original = console[n].bind(console);
  console[n] = (...a: unknown[]) => original(...a.filter((x) => typeof x !== "object" || x instanceof Error));
}
let sock: WASocket | null = null;
let estado: Estado = "desconectado";
let qr: string | null = null;
let numero: string | null = null;
let iniciando = false;
let tentativas = 0;
let desligando = false;
/** Conversas antigas que chegaram depois do QR (só para mostrar na tela). */
let trazidas = new Set<string>();
let lotesNaFila = 0;
let filaHistorico: Promise<unknown> = Promise.resolve();
let filaMidia: Promise<unknown> = Promise.resolve();
const fimDaLigacao = new Map<string, string>();
const telefones = new Map<string, string>();
/** Ids que este serviço enviou: o eco deles em messages.upsert não volta para a Garimpo. */
const enviados = new Set<string>();
/** Mensagens que não abriram, esperando a segunda via. */
const esperando = new Map<string, ReturnType<typeof setTimeout>>();
/** O painel renova a cada 40 s. */
const ACOMPANHA_MS = Number(process.env.WHATSAPP_ACOMPANHA_MS) || 70_000;
const ESPERA_CHAVE = Number(process.env.WHATSAPP_ESPERA_MS) || 45_000;
/** Sobe quando o painel passa a depender de algo novo daqui (ver VERSAO_SERVICO no painel). */
const VERSAO = 4;

const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));
const digitos = (s: string) => s.replace(/\D/g, "");

// ---------------------------------------------------------------------------
// Sessão
// ---------------------------------------------------------------------------

async function temSessaoSalva() {
  try { await fs.access(path.join(SESSAO_DIR, "creds.json")); return true; } catch { return false; }
}

/**
 * Esvazia a pasta da sessão sem apagar a própria pasta: no Docker ela é o ponto
 * de montagem do volume, e remover um ponto de montagem dá EBUSY.
 */
async function limparSessao() {
  try {
    for (const nome of await fs.readdir(SESSAO_DIR)) await fs.rm(path.join(SESSAO_DIR, nome), { recursive: true, force: true });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") console.error("[whatsapp] não consegui limpar a sessão salva:", e);
  }
}

async function conectar() {
  if (iniciando || (sock && estado !== "desconectado")) return;
  iniciando = true;
  try {
    await fs.mkdir(SESSAO_DIR, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(SESSAO_DIR);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
    const s = makeWASocket({
      ...(version ? { version } : {}),
      auth: state,
      logger: log,
      browser: Browsers.macOS("Garimpo"),
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });
    sock = s;
    online = null;
    acompanhadas.clear();
    if (estado === "desconectado") estado = "reconectando";

    s.ev.on("creds.update", saveCreds);

    s.ev.on("connection.update", async (u) => {
      if (sock !== s) return;
      if (u.qr) {
        estado = "aguardando_qr";
        qr = await QRCode.toDataURL(u.qr, { margin: 1, width: 320 }).catch(() => null);
      }
      if (u.connection === "open") {
        estado = "conectado";
        qr = null;
        tentativas = 0;
        numero = s.user?.id ? digitos(s.user.id.split(":")[0]!.split("@")[0]!) : null;
        console.log(`[whatsapp] conectado como ${numero ?? "?"}`);
      }
      if (u.connection === "close") {
        const codigo = (u.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
        sock = null;
        if (codigo === DisconnectReason.loggedOut || codigo === DisconnectReason.badSession) {
          console.log("[whatsapp] sessão encerrada no celular; apagando sessão salva");
          await limparSessao();
          estado = "desconectado";
          qr = null;
          numero = null;
          return;
        }
        if (desligando) return;
        // QR expirado sem leitura: volta para desconectado e espera alguém pedir de novo.
        if (estado === "aguardando_qr" && codigo === DisconnectReason.timedOut) {
          estado = "desconectado";
          qr = null;
          return;
        }
        estado = "reconectando";
        tentativas += 1;
        const espera = Math.min(60_000, 2_000 * 2 ** Math.min(tentativas, 5));
        console.log(`[whatsapp] caiu (código ${codigo ?? "?"}); reconectando em ${Math.round(espera / 1000)} s`);
        setTimeout(() => { void conectar(); }, espera);
      }
    });

    s.ev.on("messaging-history.set", (p) => {
      const conversas = conversasDoPacote(p, telefones, (m) => { const l = ler(m); return l && { ...l, ...extrasDa(m) }; });
      levarHistorico({ conversas, nomes: nomesDe(p.contacts) });
      levarMidias(s, p.messages, conversas);
    });
    s.ev.on("lid-mapping.update", (m) => { telefones.set(jidNormalizedUser(m.lid), digitos(m.pn.split("@")[0]!.split(":")[0]!)); });
    s.ev.on("contacts.upsert", (cs) => levarHistorico({ conversas: [], nomes: nomesDe(cs) }));

    s.ev.on("messages.upsert", ({ messages, type }) => {
      if (type !== "notify" && type !== "append") return;
      for (const m of messages) void repassar(s, m);
    });
    s.ev.on("presence.update", ({ id, presences }) => { const p = Object.values(presences)[0]; if (p && pessoa(id)) void presencaMudou(s, id, p); });
    s.ev.on("messages.reaction", (rs) => {
      for (const r of rs) if (r.key.id && pessoa(r.key.remoteJid)) void mudou({ id: r.key.id, tipo: "reacao", emoji: r.reaction.text ?? "", deMim: Boolean(r.reaction.key?.fromMe) });
    });
    s.ev.on("messages.update", (us) => {
      for (const u of us) {
        if (!u.key.id || !pessoa(u.key.remoteJid)) continue;
        const editada = u.update.message?.editedMessage?.message;
        if (u.update.messageStubType === proto.WebMessageInfo.StubType.REVOKE) void mudou({ id: u.key.id, tipo: "apagada" });
        else if (editada) {
          const texto = lerMensagem(editada)?.texto;
          if (texto) void mudou({ id: u.key.id, tipo: "edicao", texto: texto.slice(0, MAX_TEXTO) });
        } else if (u.key.fromMe && u.update.status != null) {
          const entrega = ({ 0: "FALHOU", 2: "ENVIADA", 3: "ENTREGUE", 4: "LIDA", 5: "LIDA" } as Record<number, string>)[u.update.status];
          if (entrega) void mudou({ id: u.key.id, tipo: "entrega", entrega });
        }
      }
    });
    // O aviso de fim traz o motivo (atendeu ou recusou no celular), mas o Baileys não repassa.
    s.ws.on("CB:call", (no: BinaryNode) => {
      const fim = getBinaryNodeChild(no, "terminate");
      if (fim?.attrs["call-id"] && fim.attrs.reason) fimDaLigacao.set(fim.attrs["call-id"], fim.attrs.reason);
      if (fimDaLigacao.size > 200) fimDaLigacao.delete(fimDaLigacao.keys().next().value!);
    });
    s.ev.on("call", (cs) => { for (const c of cs) void ligou(s, c); });
    // Visualização única e algumas mensagens de empresa não chegam em aparelho conectado: o WhatsApp só avisa que existem.
    s.ws.on("CB:message", (no: BinaryNode) => {
      const falta = getBinaryNodeChild(no, "unavailable")?.attrs.type ?? "";
      if (!/view_once|hosted|bot/.test(falta) || !pessoa(no.attrs.from) || !no.attrs.id) return;
      const deMim = Boolean(no.attrs.recipient);
      void soAviso(s, /view_once/.test(falta), { remoteJid: deMim ? no.attrs.recipient : no.attrs.from, remoteJidAlt: no.attrs.sender_pn, fromMe: deMim, id: no.attrs.id }, no.attrs.notify ?? null, Number(no.attrs.t ?? 0));
    });
  } finally {
    iniciando = false;
  }
}

async function desconectar() {
  const s = sock;
  sock = null;
  estado = "desconectado";
  qr = null;
  numero = null;
  trazidas = new Set();
  telefones.clear();
  if (s) await s.logout().catch(() => s.end(undefined));
  await limparSessao();
}

// ---------------------------------------------------------------------------
// Mensagens que chegam → Garimpo
// ---------------------------------------------------------------------------

/** Conversa de gente: grupo, status, canal e lista de transmissão ficam de fora. */
const pessoa = (jid?: string | null): jid is string => !!jid && !isJidGroup(jid) && !isJidBroadcast(jid) && !isJidStatusBroadcast(jid) && !isJidNewsletter(jid);

const mudou = (corpo: Record<string, unknown>) => avisarApp("/api/whatsapp/baileys/mudou", corpo, 3);

// ---------------------------------------------------------------------------
// Presença: digitando, gravando, online
// ---------------------------------------------------------------------------

const PRESENCA: Record<string, string> = { available: "online", unavailable: "offline", composing: "digitando", recording: "gravando", paused: "online" };
let filaPresenca: Promise<unknown> = Promise.resolve();
/** Na ordem em que aconteceu e sem insistir: presença atrasada não serve. */
async function presencaMudou(s: WASocket, id: string, p: { lastKnownPresence: string; lastSeen?: number | null }) {
  filaPresenca = filaPresenca.then(async () => {
    const jid = jidNormalizedUser(id);
    // A conversa no painel pode estar pelo número ou pelo código interno: vão os dois.
    const mapa = s.signalRepository.lidMapping;
    const outro = await (jid.endsWith("@lid") ? mapa.getPNForLID(jid) : mapa.getLIDForPN(jid)).catch(() => null);
    await avisarApp("/api/whatsapp/baileys/mudou", { presenca: { destinos: [jid, ...(outro ? [jidNormalizedUser(outro)] : [])], estado: PRESENCA[p.lastKnownPresence] ?? "offline", visto: p.lastSeen ? new Date(p.lastSeen * 1000).toISOString() : null } }, 1);
  });
}

let online: WASocket | null = null;
let onlineAte = 0;
let relogioOnline: ReturnType<typeof setTimeout> | undefined;
const acompanhadas = new Set<string>();
/**
 * O WhatsApp só mostra quem digita para quem está online, e com um aparelho online o celular para
 * de apitar. Por isso é por pouco tempo: acabou o prazo, volta a offline.
 */
async function ficarOnline(s: WASocket, ms: number) {
  onlineAte = Math.max(onlineAte, Date.now() + ms);
  clearTimeout(relogioOnline);
  relogioOnline = setTimeout(() => {
    acompanhadas.clear();
    if (online && online === sock) void online.sendPresenceUpdate("unavailable").catch(() => {});
    online = null;
  }, onlineAte - Date.now());
  if (online === s) return;
  online = s;
  await s.sendPresenceUpdate("available").catch(() => { online = null; });
}

/** Uma conversa aberta no painel: enquanto ele renovar, chega o que a pessoa está fazendo. */
async function acompanhar(jid: string) {
  const s = ligado();
  await ficarOnline(s, ACOMPANHA_MS);
  if (acompanhadas.has(jid)) return;
  acompanhadas.add(jid);
  await s.presenceSubscribe(jid);
}

async function digitar(jid: string, oque: "digitando" | "gravando" | "parou") {
  const s = ligado();
  if (oque !== "parou") await ficarOnline(s, 10_000);
  await s.sendPresenceUpdate(({ digitando: "composing", gravando: "recording", parou: "paused" } as const)[oque], jid);
}

/** Alguém ligando. O som não passa por aqui: dá para avisar e recusar. */
async function ligou(s: WASocket, c: WACallEvent) {
  const estadoDa = ({ offer: c.offline ? "PERDIDA" : "TOCANDO", accept: "ATENDIDA", reject: "RECUSADA", timeout: "PERDIDA", terminate: "PERDIDA" } as Record<string, string>)[c.status];
  const motivo = fimDaLigacao.get(c.id) ?? "";
  const estadoFinal = c.status !== "terminate" ? estadoDa : /accept/.test(motivo) ? "ATENDIDA" : /reject|decline/.test(motivo) ? "RECUSADA" : estadoDa;
  const jid = jidNormalizedUser(c.chatId || c.from);
  if (!estadoDa || !pessoa(jid) || [s.user?.id, s.user?.lid].some((eu) => eu && jidNormalizedUser(eu) === jidNormalizedUser(c.from))) return;
  const telefone = c.callerPn ? digitos(c.callerPn.split("@")[0]!) : jid.endsWith("@lid") ? await telefoneDoLid(s, jid) : digitos(jid.split("@")[0]!);
  await avisarApp("/api/whatsapp/baileys/mudou", { ligacao: { id: c.id, de: c.from, destino: jid, telefone, video: Boolean(c.isVideo), grupo: Boolean(c.isGroup), estado: estadoFinal, em: c.date.toISOString() } }, 3);
}

async function soAviso(s: WASocket, vistaUnica: boolean, key: WAMessage["key"], nome: string | null, ts: number) {
  const jid = key.remoteJid!;
  await avisarApp("/api/whatsapp/baileys", { id: key.id, jid: jidNormalizedUser(jid), telefone: await telefoneDo(s, { key } as WAMessage), deMim: Boolean(key.fromMe), nome, texto: vistaUnica ? "[visualização única]" : SO_NO_CELULAR, tipo: vistaUnica ? "vista_unica" : "desconhecida", vistaUnica, em: new Date(ts > 0 ? ts * 1000 : Date.now()).toISOString() });
}

/** Mensagem que esta responde, e se veio encaminhada. */
function extrasDa(m: WAMessage) {
  const ctx = contextoDe(m.message);
  const eu = [sock?.user?.id, sock?.user?.lid];
  const citada = ctx?.stanzaId && ctx.quotedMessage ? { id: ctx.stanzaId as string, texto: (lerMensagem(ctx.quotedMessage)?.texto ?? "").slice(0, 300), deMim: eu.some((x) => x && ctx.participant && jidNormalizedUser(x) === jidNormalizedUser(ctx.participant)) } : null;
  return { citada, encaminhada: Boolean(ctx?.isForwarded) };
}

/** O que a mensagem diz. `isViewOnce` é a marca que o Baileys põe quando só o aviso chegou. */
const ler = (m: WAMessage) => ((m.key as { isViewOnce?: boolean }).isViewOnce ? { texto: "[visualização única]", tipo: "vista_unica" } : lerMensagem(m.message));

/** O código interno (@lid) vira número pelo mapa que o WhatsApp manda e o Baileys guarda na sessão. */
async function telefoneDoLid(s: WASocket, jid: string): Promise<string | null> {
  const pn = await s.signalRepository.lidMapping.getPNForLID(jid).catch(() => null);
  return pn ? digitos(pn.split("@")[0]!.split(":")[0]!) : null;
}

/** Telefone (só dígitos, com 55) de quem está do outro lado. Conversa por @lid usa o PN alternativo. */
async function telefoneDo(s: WASocket, m: WAMessage): Promise<string | null> {
  const jid = m.key.remoteJid ?? "";
  if (jid.endsWith("@s.whatsapp.net")) return digitos(jid.split("@")[0]!);
  if (jid.endsWith("@lid")) {
    const alt = (m.key as { remoteJidAlt?: string }).remoteJidAlt;
    if (alt?.endsWith("@s.whatsapp.net")) return digitos(alt.split("@")[0]!);
    return telefoneDoLid(s, jid);
  }
  return null;
}

type Arquivo = NonNullable<ReturnType<typeof arquivoDa>>;
const MAX_MIDIA = 30_000_000;

async function baixar(s: WASocket, m: WAMessage, a: Arquivo): Promise<string | null> {
  if (a.tamanho > MAX_MIDIA) return null;
  const buf = (await downloadMediaMessage({ ...m, message: a.no }, "buffer", {}, { logger: log, reuploadRequest: s.updateMediaMessage })) as Buffer;
  return buf.length && buf.length <= MAX_MIDIA ? buf.toString("base64") : null;
}

/** Foto, vídeo e áudio das conversas antigas: depois dos textos, um por vez, do mais novo ao mais velho. */
function levarMidias(s: WASocket, mensagens: WAMessage[], conversas: ConversaAntiga[]) {
  const valem = new Set(conversas.flatMap((c) => c.mensagens.map((m) => m.id)));
  const lista = mensagens.filter((m) => m.key?.id && valem.has(m.key.id)).flatMap((m): { m: WAMessage; a: Arquivo; de?: string }[] => { const a = arquivoDa(m.message); return a ? [{ m, a }] : []; });
  // A cópia em HD entra no lugar da versão leve da mesma foto.
  for (const m of mensagens) { const hd = copiaEmHd(m.message); if (hd && valem.has(hd.de)) lista.push({ m, a: hd.arquivo, de: hd.de }); }
  lista.sort((x, y) => Number(y.m.messageTimestamp ?? 0) - Number(x.m.messageTimestamp ?? 0));
  for (const { m, a, de } of lista.slice(0, 400)) {
    filaMidia = filaMidia.then(async () => {
      await filaHistorico;
      if (sock !== s) return;
      try {
        const base64 = await baixar(s, m, a);
        if (base64) await avisarApp("/api/whatsapp/baileys/historico", { midia: { id: de ?? m.key.id, hd: !!de, tipo: a.tipo, mime: a.mime, base64 } }, 3);
      } catch (e) {
        console.error(`[whatsapp] ${a.tipo} antigo não baixou:`, e instanceof Error ? e.message : e);
      }
    });
  }
}

/** Foto de perfil no tamanho inteiro. null = não tem, ou só mostra para os contatos. */
async function foto(jid: string): Promise<string | null> {
  if (!sock || estado !== "conectado") throw new HttpError(409, { motivo: "desconectado" });
  let url: string | undefined;
  try {
    url = (await sock.profilePictureUrl(jid, "image", 10_000)) ?? (await sock.profilePictureUrl(jid, "preview", 10_000));
  } catch (e) {
    const codigo = Number((e as { data?: unknown }).data ?? (e as { output?: { statusCode?: number } }).output?.statusCode);
    if ([401, 403, 404].includes(codigo)) return null;
    throw new HttpError(503, { motivo: "consulta_falhou" });
  }
  if (!url) return null;
  const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  await dorme(250);
  return r.ok ? Buffer.from(await r.arrayBuffer()).toString("base64") : null;
}

/** Conta comercial e selo: o WhatsApp responde o nome registrado e o nível ("high" é o selo de verificada). */
async function comercialDe(jid: string): Promise<{ comercial: string | null; verificado: boolean }> {
  const nada = { comercial: null, verificado: false };
  const s = sock!;
  const telefone = jid.endsWith("@lid") ? await telefoneDoLid(s, jid) : digitos(jid.split("@")[0]!);
  if (!telefone) return nada;
  const consulta = new USyncQuery().withContext("interactive").withMode("query").withUser(new USyncUser().withId(`${telefone}@s.whatsapp.net`));
  consulta.protocols.push({
    name: "business",
    getQueryElement: () => ({ tag: "business", attrs: {}, content: [{ tag: "verified_name", attrs: {} }] }),
    getUserElement: () => null,
    parser: (no: BinaryNode) => {
      const v = getBinaryNodeChild(no, "verified_name");
      if (!v) return nada;
      const cert = v.content instanceof Uint8Array ? proto.VerifiedNameCertificate.decode(v.content) : null;
      const detalhes = cert?.details ? proto.VerifiedNameCertificate.Details.decode(cert.details) : null;
      return { comercial: detalhes?.verifiedName || "Conta comercial", verificado: v.attrs.verified_level === "high" };
    },
  });
  const r = await s.executeUSyncQuery(consulta).catch(() => { throw new HttpError(503, { motivo: "consulta_falhou" }); });
  return (r?.list[0]?.business as typeof nada | undefined) ?? nada;
}

/** O recado ("Disponível", frase…). null = não tem ou esconde. */
async function recadoDe(jid: string): Promise<string | null> {
  const r = await sock?.fetchStatus(jid).catch(() => null);
  const s = (r?.[0] as { status?: { status?: string | null } } | undefined)?.status?.status;
  return s?.trim().slice(0, 300) || null;
}

/** Vai para a agenda do WhatsApp e, por ele, para a do celular. */
async function salvarContato(jid: string, nome: string) {
  if (!sock || estado !== "conectado") throw new HttpError(409, { motivo: "desconectado" });
  const telefone = jid.endsWith("@lid") ? await telefoneDoLid(sock, jid) : digitos(jid.split("@")[0]!);
  if (!telefone) throw new HttpError(422, { motivo: "sem_telefone" });
  const pnJid = `${telefone}@s.whatsapp.net`;
  const lidJid = jid.endsWith("@lid") ? jid : ((await sock.signalRepository.lidMapping.getLIDForPN(pnJid).catch(() => null)) ?? undefined);
  await sock.addOrEditContact(pnJid, { fullName: nome, firstName: nome.split(" ")[0], lidJid, saveOnPrimaryAddressbook: true });
}

async function repassar(s: WASocket, m: WAMessage) {
  const jid = m.key.remoteJid;
  const id = m.key.id;
  if (!jid || !id) return;
  if (!pessoa(jid)) return;
  if (m.key.fromMe && enviados.has(id)) return;
  // Não abriu (falta a chave): o WhatsApp costuma mandar de novo. Se não mandar, a conversa mostra que existiu.
  if (!m.message && m.messageStubType === proto.WebMessageInfo.StubType.CIPHERTEXT && !(m.key as { isViewOnce?: boolean }).isViewOnce) {
    clearTimeout(esperando.get(id));
    esperando.set(id, setTimeout(() => { esperando.delete(id); void soAviso(s, false, m.key, m.pushName ?? null, Number(m.messageTimestamp ?? 0)); }, ESPERA_CHAVE));
    return;
  }
  const hd = copiaEmHd(m.message);
  if (hd) {
    const base64 = await baixar(s, m, hd.arquivo).catch((e) => { console.error("[whatsapp] a versão em HD não baixou:", e instanceof Error ? e.message : e); return null; });
    if (base64) await avisarApp("/api/whatsapp/baileys/historico", { midia: { id: hd.de, hd: true, tipo: hd.arquivo.tipo, mime: hd.arquivo.mime, base64 } }, 3);
    return;
  }
  const conteudo = ler(m);
  if (!conteudo) return;
  clearTimeout(esperando.get(id));
  esperando.delete(id);
  if (conteudo.tipo === "desconhecida") console.warn(`[whatsapp] tipo de mensagem novo: ${Object.keys(m.message ?? {}).join(", ")}`);
  const telefone = await telefoneDo(s, m);
  const ts = Number(m.messageTimestamp ?? 0);
  // Arquivo: baixa aqui e manda junto, para a Garimpo guardar (e transcrever, se for áudio).
  const arquivo = conteudo.tipo === "vista_unica" ? null : arquivoDa(m.message);
  let base64: string | null = null;
  if (arquivo) base64 = await baixar(s, m, arquivo).catch((e) => { console.error(`[whatsapp] não consegui baixar (${arquivo.tipo}):`, e instanceof Error ? e.message : e); return null; });
  await avisarApp("/api/whatsapp/baileys", {
    id,
    jid: jidNormalizedUser(jid),
    telefone,
    deMim: Boolean(m.key.fromMe),
    nome: m.pushName ?? null,
    texto: conteudo.texto.slice(0, MAX_TEXTO),
    tipo: conteudo.tipo,
    cartao: "cartao" in conteudo ? conteudo.cartao : undefined,
    vistaUnica: conteudo.tipo === "vista_unica",
    ...extrasDa(m),
    audio: base64 && arquivo?.tipo === "audio" ? { base64, mimetype: arquivo.mime } : null,
    midia: base64 && arquivo && arquivo.tipo !== "audio" ? { base64, tipo: arquivo.tipo, mime: arquivo.mime } : null,
    em: ts > 0 ? new Date(ts * 1000).toISOString() : new Date().toISOString(),
  });
}

type NomeDe = { jid: string; telefone: string | null; nome: string; agenda: boolean };

function nomesDe(contatos: Contact[]): NomeDe[] {
  return contatos.flatMap((c) => {
    const nome = c.name || c.verifiedName || c.notify;
    if (!c.id || !nome || isJidGroup(c.id)) return [];
    const jid = jidNormalizedUser(c.id);
    return [{ jid, telefone: jid.endsWith("@lid") ? (c.phoneNumber ? digitos(c.phoneNumber.split("@")[0]!) : (telefones.get(jid) ?? null)) : digitos(jid.split("@")[0]!), nome, agenda: !!c.name }];
  });
}

/** Um lote por vez e na ordem: o Garimpo grava com calma e os nomes chegam depois das conversas. */
function levarHistorico({ conversas, nomes }: { conversas: ConversaAntiga[]; nomes: NomeDe[] }) {
  const completar = async (itens: { jid: string; telefone: string | null }[]) => {
    for (const x of itens) if (!x.telefone && sock && x.jid.endsWith("@lid")) x.telefone = await telefoneDoLid(sock, x.jid);
  };
  const mandar = (corpo: { conversas?: ConversaAntiga[]; nomes?: NomeDe[] }, depois?: () => void) => {
    lotesNaFila += 1;
    filaHistorico = filaHistorico.then(async () => {
      await completar([...(corpo.conversas ?? []), ...(corpo.nomes ?? [])]);
      if (await avisarApp("/api/whatsapp/baileys/historico", corpo)) depois?.();
      lotesNaFila -= 1;
    });
  };
  // Lote pelo tamanho: 25 conversas curtas ou poucas longas, para caber no tempo do pedido.
  for (let i = 0; i < conversas.length; ) {
    const lote = [conversas[i++]!];
    for (let n = lote[0]!.mensagens.length; lote.length < 25 && i < conversas.length && n + conversas[i]!.mensagens.length <= 1500; ) {
      n += conversas[i]!.mensagens.length;
      lote.push(conversas[i++]!);
    }
    mandar({ conversas: lote }, () => { for (const c of lote) trazidas.add(c.telefone ?? c.jid); });
  }
  for (let i = 0; i < nomes.length; i += 500) mandar({ nomes: nomes.slice(i, i + 500) });
}

/** POST na Garimpo com o token; tenta de novo por até ~2 min se ela estiver fora. */
async function avisarApp(caminho: string, corpo: unknown, tentativasMax = 6) {
  for (let i = 0; i < tentativasMax; i++) {
    try {
      const r = await fetch(`${APP_URL}${caminho}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-whatsapp-token": TOKEN },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(60_000),
      });
      if (r.ok || (r.status >= 400 && r.status < 500)) return r.ok;
    } catch { /* Garimpo fora do ar: tenta de novo */ }
    if (i + 1 < tentativasMax) await dorme(2_000 * 2 ** i);
  }
  if (tentativasMax > 1) console.error(`[whatsapp] não consegui avisar a Garimpo (${caminho})`);
  return false;
}

// ---------------------------------------------------------------------------
// Envio
// ---------------------------------------------------------------------------

/** Variantes de um número BR: com e sem o nono dígito do celular. */
function variantes(telefone: string): string[] {
  const d = digitos(telefone).replace(/^0+/, "");
  // O painel sempre manda com o código do país: 11 dígitos podem ser dos Estados Unidos.
  if (!/^\d{8,15}$/.test(d)) return [];
  const com9 = d.match(/^55(\d{2})9(\d{8})$/);
  if (com9) return [d, `55${com9[1]}${com9[2]}`];
  const sem9 = d.match(/^55(\d{2})([6-9]\d{7})$/);
  if (sem9) return [d, `55${sem9[1]}9${sem9[2]}`];
  // México (com e sem o 1) e Argentina (com e sem o 9).
  const mx = d.match(/^521?(\d{10})$/);
  if (mx) return [...new Set([d, `52${mx[1]}`, `521${mx[1]}`])];
  const ar = d.match(/^549?(\d{10})$/);
  if (ar) return [...new Set([d, `549${ar[1]}`, `54${ar[1]}`])];
  return [d];
}

async function verificar(telefone: string): Promise<{ jid: string } | null> {
  if (!sock || estado !== "conectado") throw new HttpError(409, { motivo: "desconectado" });
  for (const v of variantes(telefone)) {
    // A consulta falhar não é "não tem WhatsApp": avisa, para tentar de novo depois.
    const r = await sock.onWhatsApp(v).catch(() => { throw new HttpError(503, { motivo: "consulta_falhou" }); });
    const achado = r?.find((x) => x.exists);
    if (achado) return { jid: achado.jid };
  }
  return null;
}

type Extras = { citar?: { id: string; deMim: boolean; texto: string } | null; encaminhada?: boolean };

/** Manda e devolve o id. Citar só precisa da chave e do texto que aparece na caixinha. */
async function mandar(s: WASocket, jid: string, conteudo: AnyMessageContent, x: Extras = {}) {
  const r = await s.sendMessage(
    jid,
    (x.encaminhada ? { ...conteudo, contextInfo: { isForwarded: true, forwardingScore: 1 } } : conteudo) as AnyMessageContent,
    x.citar ? { quoted: { key: { remoteJid: jid, id: x.citar.id, fromMe: x.citar.deMim }, message: { conversation: x.citar.texto || " " } } as WAMessage } : {},
  );
  const id = r?.key.id;
  if (!id) throw new HttpError(502, { motivo: "envio_sem_id" });
  enviados.add(id);
  if (enviados.size > 5_000) enviados.delete(enviados.values().next().value!);
  return { id, jid: r.key.remoteJid ?? jid, em: new Date().toISOString() };
}

const ligado = () => {
  if (!sock || estado !== "conectado") throw new HttpError(409, { motivo: "desconectado" });
  return sock;
};

async function enviarMidia(d: z.infer<typeof midiaSchema>) {
  const s = ligado();
  const dados = Buffer.from(d.base64, "base64");
  const caption = d.legenda || undefined;
  const conteudo: AnyMessageContent = d.tipo === "imagem" ? { image: dados, caption, mimetype: d.mimetype } : d.tipo === "video" ? { video: dados, caption, mimetype: d.mimetype } : { document: dados, caption, mimetype: d.mimetype, fileName: d.nome };
  return mandar(s, d.jid, conteudo, d);
}

async function enviar(jid: string, texto: string, x: Extras) {
  if (!sock || estado !== "conectado") throw new HttpError(409, { motivo: "desconectado" });
  const s = sock;
  // "Digitando…" por um tempo proporcional ao texto (2–8 s), como uma pessoa.
  await digitar(jid, "digitando").catch(() => {});
  await dorme(Math.min(8_000, 2_000 + texto.length * 40));
  await s.sendPresenceUpdate("paused", jid).catch(() => {});
  return mandar(s, jid, { text: texto }, x);
}

/** Entra num grupo pelo código do convite. Só roda quando a pessoa clica no painel. */
async function entrarNoGrupo(codigo: string): Promise<{ resultado: "entrou" | "ja_estava" | "aguardando" }> {
  if (!sock || estado !== "conectado") throw new HttpError(409, { motivo: "desconectado" });
  try {
    return { resultado: (await sock.groupAcceptInvite(codigo)) ? "entrou" : "aguardando" };
  } catch (e) {
    const status = (e as { output?: { statusCode?: number }; data?: unknown }).data ?? (e as { output?: { statusCode?: number } }).output?.statusCode;
    if (Number(status) === 409) return { resultado: "ja_estava" };
    console.error("[whatsapp] não entrou no grupo:", e instanceof Error ? e.message : e);
    throw new HttpError(422, { motivo: "convite_recusado" });
  }
}

/** Nota de voz: "gravando…" por um tempo e envia como PTT (o círculo azul do WhatsApp). */
async function enviarAudio(jid: string, base64: string, mimetype: string, x: Extras) {
  if (!sock || estado !== "conectado") throw new HttpError(409, { motivo: "desconectado" });
  const s = sock;
  const audio = Buffer.from(base64, "base64");
  await digitar(jid, "gravando").catch(() => {});
  await dorme(Math.min(9_000, 2_500 + audio.length / 4));
  await s.sendPresenceUpdate("paused", jid).catch(() => {});
  return mandar(s, jid, { audio, mimetype: mimetype.includes("ogg") ? "audio/ogg; codecs=opus" : mimetype, ptt: true }, x);
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

class HttpError extends Error {
  constructor(public readonly status: number, public readonly body: Record<string, unknown>) { super(String(body.motivo ?? status)); }
}

function responder(res: http.ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(payload), "cache-control": "no-store" });
  res.end(payload);
}

function autorizado(req: http.IncomingMessage) {
  const dado = req.headers["x-whatsapp-token"];
  if (!TOKEN || typeof dado !== "string") return false;
  const a = Buffer.from(dado);
  const b = Buffer.from(TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function lerJson(req: http.IncomingMessage, limite = MAX_BODY_BYTES): Promise<unknown> {
  const partes: Buffer[] = [];
  let tamanho = 0;
  for await (const p of req) {
    tamanho += (p as Buffer).length;
    if (tamanho > limite) throw new HttpError(413, { motivo: "corpo_grande_demais" });
    partes.push(p as Buffer);
  }
  try { return JSON.parse(Buffer.concat(partes).toString("utf8") || "{}"); }
  catch { throw new HttpError(400, { motivo: "json_invalido" }); }
}

function validar<T>(schema: z.ZodType<T>, dado: unknown): T {
  const r = schema.safeParse(dado);
  if (!r.success) throw new HttpError(400, { motivo: "parametros_invalidos", erros: r.error.issues.map((i) => i.message) });
  return r.data;
}

const verificarSchema = z.object({ telefone: z.string().trim().min(8).max(20) });
const jidSchema = z.string().regex(/^\d+@(s\.whatsapp\.net|lid)$/);
const idSchema = z.string().min(1).max(120);
const extras = { citar: z.object({ id: idSchema, deMim: z.boolean(), texto: z.string().max(4000) }).nullish(), encaminhada: z.boolean().optional() };
const enviarSchema = z.object({ jid: jidSchema, texto: z.string().trim().min(1).max(4000), ...extras });
const midiaSchema = z.object({ jid: jidSchema, tipo: z.enum(["imagem", "video", "documento"]), base64: z.string().min(4), mimetype: z.string().max(200), nome: z.string().max(200), legenda: z.string().max(4000), ...extras });
const refSchema = z.object({ jid: jidSchema, id: idSchema, deMim: z.boolean() });
const reagirSchema = refSchema.extend({ emoji: z.string().max(16) });
const editarSchema = refSchema.extend({ texto: z.string().trim().min(1).max(4000) });
const lidasSchema = z.object({ jid: jidSchema, ids: z.array(idSchema).min(1).max(100) });
const recusarSchema = z.object({ id: idSchema, de: z.string().regex(/^[\d:._-]+@(s\.whatsapp\.net|lid)$/) });
const grupoSchema = z.object({ codigo: z.string().regex(/^[A-Za-z0-9]{16,40}$/) });
const perfilSchema = z.object({ jid: jidSchema });
const contatoSchema = perfilSchema.extend({ nome: z.string().trim().min(1).max(80) });
const antigasSchema = z.object({ jid: jidSchema, id: z.string().max(120), deMim: z.boolean(), em: z.string().datetime(), quantas: z.number().int().min(1).max(50) });
const audioSchema = z.object({
  jid: jidSchema,
  base64: z.string().min(100),
  mimetype: z.string().default("audio/ogg; codecs=opus"),
  ...extras,
});

async function tratar(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url || "/", `http://${HOST}`);
  if (req.method === "GET" && url.pathname === "/saude") return responder(res, 200, { ok: true });
  if (!autorizado(req)) return responder(res, 401, { motivo: "nao_autorizado" });

  if (req.method === "GET" && url.pathname === "/estado") return responder(res, 200, { versao: VERSAO, estado, qr, numero, historico: { conversas: trazidas.size, chegando: lotesNaFila > 0 } });
  if (req.method === "POST" && url.pathname === "/conectar") {
    await conectar();
    return responder(res, 200, { estado, qr, numero });
  }
  if (req.method === "POST" && url.pathname === "/desconectar") {
    await desconectar();
    return responder(res, 200, { estado, qr, numero });
  }
  if (req.method === "POST" && url.pathname === "/verificar") {
    const { telefone } = validar(verificarSchema, await lerJson(req));
    return responder(res, 200, { achado: await verificar(telefone) });
  }
  if (req.method === "POST" && url.pathname === "/enviar") {
    const { jid, texto, ...x } = validar(enviarSchema, await lerJson(req));
    return responder(res, 200, await enviar(jid, texto, x));
  }
  if (req.method === "POST" && url.pathname === "/enviar-midia") return responder(res, 200, await enviarMidia(validar(midiaSchema, await lerJson(req, MAX_ARQUIVO_BYTES))));
  if (req.method === "POST" && url.pathname === "/reagir") {
    const r = validar(reagirSchema, await lerJson(req));
    await ligado().sendMessage(r.jid, { react: { text: r.emoji, key: { remoteJid: r.jid, id: r.id, fromMe: r.deMim } } });
    return responder(res, 200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/editar") {
    const r = validar(editarSchema, await lerJson(req));
    await ligado().sendMessage(r.jid, { text: r.texto, edit: { remoteJid: r.jid, id: r.id, fromMe: r.deMim } });
    return responder(res, 200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/apagar") {
    const r = validar(refSchema, await lerJson(req));
    await ligado().sendMessage(r.jid, { delete: { remoteJid: r.jid, id: r.id, fromMe: r.deMim } });
    return responder(res, 200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/lidas") {
    const r = validar(lidasSchema, await lerJson(req));
    await ligado().readMessages(r.ids.map((id) => ({ remoteJid: r.jid, id, fromMe: false })));
    return responder(res, 200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/acompanhar") {
    await acompanhar(validar(perfilSchema, await lerJson(req)).jid);
    return responder(res, 200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/digitar") {
    const { jid, oque } = validar(perfilSchema.extend({ oque: z.enum(["digitando", "gravando", "parou"]) }), await lerJson(req));
    await digitar(jid, oque);
    return responder(res, 200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/recusar-ligacao") {
    const r = validar(recusarSchema, await lerJson(req));
    await ligado().rejectCall(r.id, r.de);
    return responder(res, 200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/entrar-grupo") {
    const { codigo } = validar(grupoSchema, await lerJson(req));
    return responder(res, 200, await entrarNoGrupo(codigo));
  }
  if (req.method === "POST" && url.pathname === "/perfil") {
    const { jid } = validar(perfilSchema, await lerJson(req));
    return responder(res, 200, { base64: await foto(jid), ...(await comercialDe(jid)), recado: await recadoDe(jid) });
  }
  if (req.method === "POST" && url.pathname === "/bloquear") {
    const { jid, bloquear } = validar(perfilSchema.extend({ bloquear: z.boolean() }), await lerJson(req));
    await ligado().updateBlockStatus(jid, bloquear ? "block" : "unblock");
    return responder(res, 200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/contato") {
    const { jid, nome } = validar(contatoSchema, await lerJson(req));
    await salvarContato(jid, nome);
    return responder(res, 200, { ok: true });
  }
  // O celular responde depois, por messaging-history.set.
  if (req.method === "POST" && url.pathname === "/antigas") {
    const r = validar(antigasSchema, await lerJson(req));
    if (!sock || estado !== "conectado") throw new HttpError(409, { motivo: "desconectado" });
    await sock.fetchMessageHistory(r.quantas, { remoteJid: r.jid, id: r.id, fromMe: r.deMim }, new Date(r.em).getTime());
    return responder(res, 200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/enviar-audio") {
    const { jid, base64, mimetype, ...x } = validar(audioSchema, await lerJson(req, MAX_ARQUIVO_BYTES));
    return responder(res, 200, await enviarAudio(jid, base64, mimetype, x));
  }
  return responder(res, 404, { motivo: "rota_inexistente" });
}

const server = http.createServer((req, res) => {
  tratar(req, res).catch((erro) => {
    if (erro instanceof HttpError) return responder(res, erro.status, erro.body);
    console.error("[whatsapp] erro:", erro);
    if (!res.headersSent) responder(res, 500, { motivo: "erro_interno" });
  });
});
server.headersTimeout = 30_000;

server.listen(PORT, HOST, async () => {
  console.log(`[whatsapp] ouvindo em http://${HOST}:${PORT} · Garimpo em ${APP_URL}`);
  if (!TOKEN) console.warn("[whatsapp] WHATSAPP_TOKEN não definido: todas as rotas com token responderão 401.");
  if (await temSessaoSalva()) void conectar();
});

async function desligar() {
  desligando = true;
  server.close();
  sock?.end(undefined);
  process.exit(0);
}
process.on("SIGINT", desligar);
process.on("SIGTERM", desligar);
