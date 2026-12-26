import "server-only";

import { avulsaDe, nomeReal, pedidoDe } from "@/lib/conversa";
import { db } from "@/lib/db";
import { naoChamar } from "@/lib/nao-chamar";
import { avancarEtapa, extrasDe, registrarEvento } from "@/lib/negocios";
import { pareceAutomatica } from "@/lib/regras";
import { variantes } from "@/lib/telefone";
import { MAX_TEXTO, type Cartao } from "@/lib/whatsapp";

/**
 * Conversas antigas que o WhatsApp entrega ao conectar. Entram como já lidas e caladas:
 * nada aqui acorda a IA. Quem já conversou com você some da lista do piloto.
 */
export type ConversaAntiga = { jid: string; telefone: string | null; nome: string | null; naoLidas: number; ultimaEm: string | null; mensagens: { id: string; deMim: boolean; texto: string; em: string; cartao?: Cartao; citada?: { id: string; texto: string; deMim: boolean } | null; encaminhada?: boolean }[] };

const extras = (m: ConversaAntiga["mensagens"][number]) => extrasDe({ cartao: m.cartao ? JSON.stringify(m.cartao) : null, encaminhada: m.encaminhada, ...(m.citada ? { citaId: m.citada.id, citaTexto: m.citada.texto, citaDeMim: m.citada.deMim } : {}) });

const quando = (iso: string | null) => {
  const d = new Date(iso ?? "");
  return Number.isFinite(d.getTime()) && d.getTime() <= Date.now() ? d : new Date();
};

export async function importarHistorico(conversas: ConversaAntiga[]) {
  let novas = 0;
  for (const bruta of conversas) {
    const c = { ...bruta, nome: nomeReal(bruta.nome) };
    const vs = variantes(c.telefone);
    const n = await db.negocio.findFirst({ where: { OR: [{ whatsappJid: c.jid }, ...(vs.length ? [{ whatsapp: { in: vs } }] : [])] }, orderBy: { criadoEm: "asc" }, select: { id: true, whatsappJid: true } });
    const ids = c.mensagens.map((m) => m.id);
    const [a, b] = await Promise.all([db.evento.findMany({ where: { externoId: { in: ids } }, select: { externoId: true } }), db.mensagemAvulsa.findMany({ where: { externoId: { in: ids } }, select: { externoId: true } })]);
    const tem = new Set([...a, ...b].map((x) => x.externoId));
    const faltam = [...new Map(c.mensagens.filter((m) => !tem.has(m.id)).map((m) => [m.id, m])).values()];
    novas += faltam.length;
    if (faltam.some((m) => !m.deMim && pedidoDe(m.texto) === "parar")) await naoChamar(c.telefone);
    if (n) await noNegocio(n, c, faltam);
    else await naAvulsa(c, faltam);
  }
  return novas;
}

/** Conversa inteira de uma vez: o prazo padrão (5 s) não basta em computador lento. */
const PRAZO = { timeout: 60_000, maxWait: 20_000 };

async function noNegocio(n: { id: string; whatsappJid: string | null }, c: ConversaAntiga, faltam: ConversaAntiga["mensagens"]) {
  if (!faltam.length) return;
  await db.$transaction(async (tx) => {
    for (const m of faltam)
      await registrarEvento({ negocioId: n.id, agente: m.deMim ? "VOCE" : "CONVERSA", tipo: m.deMim ? "MENSAGEM_ENVIADA" : "RESPOSTA_RECEBIDA", texto: m.texto, externoId: m.id, ...extras(m), automatica: !m.deMim && pareceAutomatica(m.texto), criadoEm: quando(m.em), lidaEm: new Date() }, tx);
    if (!n.whatsappJid) await tx.negocio.update({ where: { id: n.id }, data: { whatsappJid: c.jid } });
    const minha = faltam.find((m) => m.deMim);
    if (minha) await tx.negocio.updateMany({ where: { id: n.id, contatadoEm: null }, data: { contatadoEm: quando(minha.em) } });
    if (faltam.some((m) => !m.deMim && pedidoDe(m.texto) === "parar")) await tx.negocio.update({ where: { id: n.id }, data: { conversaPausada: true } });
    if (faltam.some((m) => !m.deMim && !pareceAutomatica(m.texto))) await avancarEtapa(n.id, "RESPONDEU", { agente: "CONVERSA" }, tx);
    else if (minha) await avancarEtapa(n.id, "CONTATADO", { agente: "CONVERSA" }, tx);
  }, PRAZO);
}

async function naAvulsa(c: ConversaAntiga, faltam: ConversaAntiga["mensagens"]) {
  const ultima = quando(c.mensagens.at(-1)?.em ?? c.ultimaEm);
  await db.$transaction(async (tx) => {
    const ja = await avulsaDe(c.jid, c.telefone, tx);
    const conversa = ja
      ? await tx.conversaAvulsa.update({ where: { id: ja.id }, data: { ...(ultima > ja.ultimaEm ? { ultimaEm: ultima } : {}), ...(ja.nome ? {} : { nome: c.nome }), ...(ja.telefone ? {} : { telefone: c.telefone }) } })
      : await tx.conversaAvulsa.create({ data: { jid: c.jid, telefone: c.telefone, nome: c.nome, ultimaEm: ultima, naoLidas: c.naoLidas } });
    if (faltam.length) await tx.mensagemAvulsa.createMany({ data: faltam.map((m) => ({ conversaId: conversa.id, externoId: m.id, deMim: m.deMim, texto: m.texto.slice(0, MAX_TEXTO), ...extras(m), automatica: !m.deMim && pareceAutomatica(m.texto), criadoEm: quando(m.em) })) });
  }, PRAZO);
}

/** Nomes da agenda chegam depois das conversas. O da agenda vale mais que o que a pessoa escolheu. */
export async function darNomes(nomes: { jid: string; telefone: string | null; nome: string; agenda: boolean }[]) {
  const conversas = await db.conversaAvulsa.findMany({ select: { id: true, jid: true, telefone: true, nome: true } });
  const porJid = new Map(conversas.map((c) => [c.jid, c]));
  const porFone = new Map(conversas.flatMap((c) => variantes(c.telefone).map((v) => [v, c] as const)));
  for (const bruto of nomes) {
    const x = { ...bruto, nome: nomeReal(bruto.nome) };
    if (!x.nome) continue;
    const c = porJid.get(x.jid) ?? variantes(x.telefone).map((v) => porFone.get(v)).find(Boolean);
    if (c && c.nome !== x.nome && (x.agenda || !c.nome)) await db.conversaAvulsa.updateMany({ where: { id: c.id }, data: { nome: x.nome } });
  }
}
