import { isJidBroadcast, isJidGroup, isJidNewsletter, isJidStatusBroadcast, jidNormalizedUser, type BaileysEventMap, type WAMessage } from "@whiskeysockets/baileys";

import { MAX_TEXTO, type Cartao } from "./leitor";

/**
 * Histórico: o WhatsApp manda as conversas antigas uma vez só, logo depois do QR, em vários
 * pacotes. Aqui cada pacote vira uma lista de conversas para o Garimpo. Grupo não entra.
 */

type Conteudo = { texto: string; cartao?: Cartao; citada?: { id: string; texto: string; deMim: boolean } | null; encaminhada?: boolean };
export type MensagemAntiga = { id: string; deMim: boolean; em: string } & Conteudo;
export type ConversaAntiga = { jid: string; telefone: string | null; nome: string | null; naoLidas: number; ultimaEm: string | null; mensagens: MensagemAntiga[] };
type Pacote = BaileysEventMap["messaging-history.set"];

/** O bastante para lembrar do assunto sem encher o banco. */
const POR_CONVERSA = 500;

const digitos = (jid: string) => jid.split("@")[0]!.split(":")[0]!.replace(/\D/g, "");
const deGente = (jid: string) => !!jid && !isJidGroup(jid) && !isJidBroadcast(jid) && !isJidStatusBroadcast(jid) && !isJidNewsletter(jid) && /^[1-9][\d:]*@(s\.whatsapp\.net|lid)$/.test(jid);
const data = (s: unknown) => {
  const n = Number(s ?? 0);
  return n > 0 ? new Date(n * 1000).toISOString() : null;
};

/** `telefones`: código interno (@lid) → número. Vai crescendo a cada pacote. */
export function conversasDoPacote(p: Pacote, telefones: Map<string, string>, ler: (m: WAMessage) => Conteudo | null): ConversaAntiga[] {
  for (const m of p.lidPnMappings ?? []) if (m.lid && m.pn) telefones.set(jidNormalizedUser(m.lid), digitos(m.pn));
  const nomes = new Map<string, string>();
  for (const c of p.contacts) {
    const nome = c.name || c.verifiedName || c.notify;
    if (c.id && nome) nomes.set(jidNormalizedUser(c.id), nome);
    if (c.id && c.phoneNumber) telefones.set(jidNormalizedUser(c.id), digitos(c.phoneNumber));
  }
  const conversas = new Map<string, ConversaAntiga>();
  const abrir = (bruto: string | null | undefined) => {
    if (!bruto) return null;
    const jid = jidNormalizedUser(bruto);
    if (!deGente(jid)) return null;
    let c = conversas.get(jid);
    if (!c) {
      c = { jid, telefone: jid.endsWith("@lid") ? (telefones.get(jid) ?? null) : digitos(jid), nome: nomes.get(jid) ?? null, naoLidas: 0, ultimaEm: null, mensagens: [] };
      conversas.set(jid, c);
    }
    return c;
  };
  for (const chat of p.chats) {
    const c = abrir(chat.id);
    if (!c) continue;
    c.naoLidas = Math.max(0, chat.unreadCount ?? 0);
    c.ultimaEm = data(chat.conversationTimestamp);
  }
  for (const m of p.messages) {
    const conteudo = m.key?.id ? ler(m) : null;
    const em = data(m.messageTimestamp);
    const c = conteudo && em ? abrir(m.key.remoteJid) : null;
    if (!c) continue;
    if (!c.nome && !m.key.fromMe && m.pushName) c.nome = m.pushName;
    c.mensagens.push({ id: m.key.id!, deMim: Boolean(m.key.fromMe), texto: conteudo!.texto.slice(0, MAX_TEXTO), cartao: conteudo!.cartao, citada: conteudo!.citada, encaminhada: conteudo!.encaminhada, em: em! });
  }
  for (const c of conversas.values()) c.mensagens = c.mensagens.sort((a, b) => a.em.localeCompare(b.em)).slice(-POR_CONVERSA);
  // Contato que nunca conversou vem no pacote sem data e sem mensagem: não é conversa.
  return [...conversas.values()].filter((c) => c.mensagens.length || c.ultimaEm);
}
