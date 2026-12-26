import { dinheiro, tr } from "@/lib/i18n";
import "server-only";

import { db } from "@/lib/db";
import { passadasParaVoce } from "@/lib/esperando";
import { perdidasNovas, naTela } from "@/lib/ligacoes";
import { interessePorNegocio } from "@/lib/interesse";
import { lerPiloto } from "@/lib/piloto";

/** O que pede você agora. Cada negócio aparece uma vez só, no motivo mais urgente. */
export type ItemHoje = { id: string; nome: string; cidade: string | null; texto: string; em: Date; rascunhoId?: string; cobrancaId?: string; href?: string; nivel?: 1 | 2 | 3 };
export type GrupoHoje = { id: "responder" | "perdidas" | "devolvidas" | "entregar" | "quentes" | "aprovar" | "retomar"; itens: ItemHoje[]; total: number };

const DIA = 86_400_000;
const POR_GRUPO = 8;

/** Ligou e ninguém atendeu: uma linha por pessoa, com quantas vezes tentou. */
async function perdidasParaVoce(): Promise<ItemHoje[]> {
  const porPessoa = new Map<string, Awaited<ReturnType<typeof perdidasNovas>>>();
  for (const l of await perdidasNovas()) porPessoa.set(l.telefone ?? l.jid, [...(porPessoa.get(l.telefone ?? l.jid) ?? []), l]);
  return Promise.all(
    [...porPessoa.values()].map(async (ls) => {
      const t = await naTela(ls[0]);
      return { id: "", nome: t.nome, cidade: null, texto: ls.length === 1 ? (ls[0].video ? tr("Ligação de vídeo perdida") : tr("Ligação perdida")) : tr("{0} ligações perdidas", ls.length), em: ls[0].em, href: t.href };
    }),
  );
}

export async function oQueFazerHoje(agora = new Date()) {
  const perdidas = await perdidasParaVoce();
  const [devolvidas, aEntregar, produtos, negocios, interesses, sugeridas, cobrancas, piloto, agendados] = await Promise.all([
    db.cobranca.findMany({ where: { status: "DEVOLVIDA", devolucaoVistaEm: null }, orderBy: { devolvidaEm: "asc" }, include: { negocio: { select: { id: true, nome: true, cidade: true } } } }),
    db.cobranca.findMany({ where: { status: "PAGA", produtoId: { not: null }, entregueEm: null }, orderBy: { pagaEm: "asc" }, include: { negocio: { select: { id: true, nome: true, cidade: true } } } }),
    db.produto.findMany({ select: { id: true, nome: true } }),
    db.negocio.findMany({
      where: { etapa: { not: "DESCARTADO" }, OR: [{ eventos: { some: { tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA", "RASCUNHO_IA"] } } } }, { previas: { some: { eventos: { some: {} } } } }] },
      orderBy: { atualizadoEm: "desc" },
      take: 500,
      select: { id: true, nome: true, cidade: true, etapa: true, conversaPausada: true, contatadoEm: true, semWhatsapp: true, eventos: { where: { tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA", "RASCUNHO_IA"] } }, orderBy: { criadoEm: "desc" }, take: 6, select: { id: true, tipo: true, texto: true, automatica: true, criadoEm: true, transcricao: true, midia: true } } },
    }),
    interessePorNegocio(),
    db.memoriaIa.count({ where: { estado: "SUGERIDA" } }),
    db.cobranca.count({ where: { status: { in: ["ABERTA", "PENDENTE"] }, expiraEm: { gt: agora, lt: new Date(agora.getTime() + 2 * DIA) } } }),
    lerPiloto(),
    db.passoPiloto.findMany({ where: { estado: { in: ["PRONTO", "APROVADA", "ENVIANDO"] } }, select: { negocioId: true, estado: true } }),
  ]);
  const comPiloto = new Set(agendados.filter((a) => piloto.ligado || a.estado !== "PRONTO").map((a) => a.negocioId));
  const g: Record<GrupoHoje["id"], ItemHoje[]> = { responder: [], perdidas, devolvidas: [], entregar: [], quentes: [], aprovar: [], retomar: [] };
  const nomes = new Map(produtos.map((p) => [p.id, p.nome]));
  for (const c of devolvidas) g.devolvidas.push({ id: c.negocio?.id ?? "", nome: c.negocio?.nome ?? c.nomeCliente ?? tr("Cliente"), cidade: c.negocio?.cidade ?? null, texto: `${dinheiro(c.valor, c.moeda)} · ${c.titulo}${c.entregueEm ? tr(" · já entregue") : ""}`, em: c.devolvidaEm ?? c.criadoEm, cobrancaId: c.id });
  for (const c of aEntregar) g.entregar.push({ id: c.negocio?.id ?? "", nome: c.negocio?.nome ?? c.nomeCliente ?? tr("Cliente"), cidade: c.negocio?.cidade ?? null, texto: nomes.get(c.produtoId!) ?? c.titulo, em: c.pagaEm ?? c.criadoEm, cobrancaId: c.id });
  const passadas = await passadasParaVoce(negocios.filter((n) => n.conversaPausada).map((n) => n.id));
  for (const n of negocios) {
    if (n.conversaPausada && !passadas.has(n.id)) continue;
    const base = { id: n.id, nome: n.nome, cidade: n.cidade };
    const msgs = n.eventos.filter((e) => e.tipo !== "RASCUNHO_IA" && !(e.tipo === "RESPOSTA_RECEBIDA" && e.automatica));
    const ultima = msgs[0];
    const rascunho = n.eventos.find((e) => e.tipo === "RASCUNHO_IA");
    const quente = interesses.get(n.id);
    if (rascunho) g.aprovar.push({ ...base, texto: rascunho.texto, em: rascunho.criadoEm, rascunhoId: rascunho.id });
    else if (ultima?.tipo === "RESPOSTA_RECEBIDA") g.responder.push({ ...base, texto: ultima.midia === "audio" ? (ultima.transcricao ?? tr("Mandou um áudio")) : ultima.texto, em: ultima.criadoEm });
    // Cliente fechado ou conversa parada: só aparece se estiver esperando você.
    else if (n.semWhatsapp || n.etapa === "FECHADO" || n.conversaPausada || comPiloto.has(n.id)) continue;
    // Chamou há menos de um dia: insistir agora é pressa, mesmo com a prévia aberta.
    else if (quente && quente.nivel >= 2 && (!ultima || ultima.criadoEm.getTime() < agora.getTime() - DIA)) g.quentes.push({ ...base, texto: quente.rotulo, em: ultima?.criadoEm ?? agora, nivel: quente.nivel });
    else if (ultima && ultima.criadoEm.getTime() < agora.getTime() - 3 * DIA && ultima.criadoEm.getTime() > agora.getTime() - 30 * DIA) g.retomar.push({ ...base, texto: ultima.texto, em: ultima.criadoEm });
  }
  g.responder.sort((a, b) => a.em.getTime() - b.em.getTime());
  g.quentes.sort((a, b) => b.nivel! - a.nivel! || a.em.getTime() - b.em.getTime());
  g.retomar.sort((a, b) => a.em.getTime() - b.em.getTime());
  const grupos: GrupoHoje[] = (Object.keys(g) as GrupoHoje["id"][]).map((id) => ({ id, total: g[id].length, itens: g[id].slice(0, POR_GRUPO) })).filter((x) => x.total);
  return { grupos, total: grupos.reduce((t, x) => t + x.total, 0), sugeridas, cobrancas, pilotoParado: piloto.parada };
}
