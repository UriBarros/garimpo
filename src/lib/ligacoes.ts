import { tr } from "@/lib/i18n";
import "server-only";

import { avisarTela, type LigacaoNaTela } from "@/lib/ao-vivo";
import { configConversa } from "@/lib/config";
import { avulsaDe, nomeReal } from "@/lib/conversa";
import { db } from "@/lib/db";
import { urlMidia } from "@/lib/midia";
import { numeroLegivel, variantes } from "@/lib/telefone";
import { whatsapp, type LigacaoRecebida } from "@/lib/whatsapp";

/** Ligações: avisa na tela, deixa recusar e guarda as perdidas. O som fica no celular. */

const TOCA_POR = 60_000;

type Ligacao = { id: string; jid: string; telefone: string | null; nome: string | null; video: boolean };

const negocioDe = (jid: string, telefone: string | null) => {
  const vs = variantes(telefone);
  return db.negocio.findFirst({ where: { OR: [{ whatsappJid: jid }, ...(vs.length ? [{ whatsapp: { in: vs } }] : [])] }, orderBy: { criadoEm: "asc" }, select: { id: true, nome: true } });
};

async function naTela(l: Ligacao): Promise<LigacaoNaTela> {
  const [n, a, p, c] = await Promise.all([negocioDe(l.jid, l.telefone), avulsaDe(l.jid, l.telefone), db.perfilWhatsapp.findUnique({ where: { jid: l.jid } }), whatsapp()]);
  return { id: l.id, nome: n?.nome ?? a?.nome ?? l.nome ?? (numeroLegivel(l.telefone) || tr("Número não informado")), foto: urlMidia(p?.arquivo), video: l.video, href: n ? `/conversas?n=${n.id}` : a ? `/conversas?ver=todas&a=${a.id}` : "/conversas?ver=todas", recusavel: !!c?.recusarLigacao };
}

export async function ligacoesTocando() {
  const ls = await db.ligacao.findMany({ where: { estado: "TOCANDO", em: { gt: new Date(Date.now() - TOCA_POR) } }, orderBy: { em: "desc" }, take: 3 });
  return Promise.all(ls.map(naTela));
}

export async function registrarLigacao(l: LigacaoRecebida) {
  const ja = await db.ligacao.findUnique({ where: { id: l.id } });
  if (ja && (ja.estado === "ATENDIDA" || ja.estado === "RECUSADA" || ja.estado === l.estado)) return;
  if (ja) await db.ligacao.update({ where: { id: l.id }, data: { estado: l.estado } });
  // Fim de uma ligação que não vimos começar: não dá para saber de quem foi nem se era sua.
  else if (l.estado === "TOCANDO" || l.estado === "PERDIDA") await db.ligacao.create({ data: { id: l.id, de: l.de, jid: l.destino, telefone: l.telefone, nome: nomeReal(l.nome), video: l.video, grupo: l.grupo, estado: l.estado, em: l.em } });
  else return;
  const lig = ja ?? { id: l.id, jid: l.destino, telefone: l.telefone, nome: nomeReal(l.nome), video: l.video };

  if (l.estado === "TOCANDO") {
    const { ligacao } = await configConversa();
    if (ligacao === "recusar") return void (await recusar(l.id).catch((e) => console.error("[ligação]", e instanceof Error ? e.message : e)));
    avisarTela({ tipo: "ligacao", ligacao: await naTela(lig) });
    return;
  }
  if (l.estado === "PERDIDA") await subirConversa(lig, ja?.em ?? l.em);
  avisarTela({ tipo: "ligacao_fim", id: l.id });
  avisarTela({ tipo: "mensagem" });
}

/** Ligou e ninguém atendeu: a conversa sobe na lista, mesmo de quem nunca escreveu. */
async function subirConversa(l: Ligacao, em: Date) {
  if (await negocioDe(l.jid, l.telefone)) return;
  const ja = await avulsaDe(l.jid, l.telefone);
  if (ja) await db.conversaAvulsa.update({ where: { id: ja.id }, data: { ultimaEm: em > ja.ultimaEm ? em : ja.ultimaEm, naoLidas: { increment: 1 } } });
  else await db.conversaAvulsa.create({ data: { jid: l.jid, telefone: l.telefone, nome: l.nome, ultimaEm: em, naoLidas: 1 } });
}

export async function recusar(id: string) {
  const l = await db.ligacao.findUnique({ where: { id } });
  if (!l || l.estado !== "TOCANDO") throw new Error(tr("Esta ligação já terminou."));
  const c = await whatsapp();
  if (!c?.recusarLigacao) throw new Error(tr("O provedor ligado não recusa ligação."));
  await c.recusarLigacao({ id: l.id, de: l.de });
  await db.ligacao.update({ where: { id }, data: { estado: "RECUSADA", vistaEm: new Date() } });
  avisarTela({ tipo: "ligacao_fim", id });
  avisarTela({ tipo: "mensagem" });
}

/** Ligações de uma conversa. Tocando há mais de um minuto sem fim é perdida (o serviço caiu no meio). */
export async function ligacoesDe(jid: string | null, telefone: string | null) {
  const vs = variantes(telefone);
  const onde = [...(jid ? [{ jid }] : []), ...(vs.length ? [{ telefone: { in: vs } }] : [])];
  if (!onde.length) return [];
  await db.ligacao.updateMany({ where: { OR: onde, vistaEm: null, em: { lt: new Date(Date.now() - TOCA_POR) } }, data: { vistaEm: new Date() } });
  const ls = await db.ligacao.findMany({ where: { OR: onde }, orderBy: { em: "asc" }, take: 200 });
  return ls.map((l) => ({ ...l, estado: l.estado === "TOCANDO" && l.em.getTime() < Date.now() - TOCA_POR ? "PERDIDA" : l.estado }));
}

/** Perdidas dos últimos 3 dias que você ainda não abriu. */
export const perdidasNovas = () => db.ligacao.findMany({ where: { vistaEm: null, estado: { in: ["PERDIDA", "TOCANDO"] }, em: { gt: new Date(Date.now() - 3 * 86_400_000), lt: new Date(Date.now() - TOCA_POR) } }, orderBy: { em: "desc" } });

export { naTela };
