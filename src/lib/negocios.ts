import { ehPais, paisAtual, regiao, tr } from "@/lib/i18n";
import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { NOME_ETAPA, NOME_MOTIVO, ordemEtapa, type Etapa, type Motivo } from "@/lib/etapas";
import { pediuParaParar, podeChamar } from "@/lib/nao-chamar";
import { normalizarNumero, paisDoNumero, variantes } from "@/lib/telefone";
import { MAX_TEXTO } from "@/lib/whatsapp/contrato";

type Cliente = Prisma.TransactionClient | typeof db;

export type Autor = { agente: string; agenteNome?: string | null };

/** O que uma mensagem do WhatsApp pode carregar além do texto. */
export type ExtrasMensagem = { citaId?: string | null; citaTexto?: string | null; citaDeMim?: boolean; encaminhada?: boolean; vistaUnica?: boolean; entrega?: string | null; vistaEm?: Date | null; reacoes?: string | null; editadaEm?: Date | null; apagadaEm?: Date | null; cartao?: string | null; favorita?: boolean; fixada?: boolean };
export const extrasDe = (m: ExtrasMensagem) => ({ citaId: m.citaId ?? null, citaTexto: m.citaTexto?.slice(0, 300) ?? null, citaDeMim: m.citaDeMim ?? false, encaminhada: m.encaminhada ?? false, vistaUnica: m.vistaUnica ?? false, entrega: m.entrega ?? null, vistaEm: m.vistaEm ?? null, reacoes: m.reacoes ?? null, editadaEm: m.editadaEm ?? null, apagadaEm: m.apagadaEm ?? null, cartao: m.cartao ?? null, favorita: m.favorita ?? false, fixada: m.fixada ?? false });

export async function registrarEvento(
  e: {
    negocioId: string;
    tipo: string;
    texto: string;
    externoId?: string | null;
    porAgente?: boolean;
    automatica?: boolean;
    criadoEm?: Date;
    midia?: string | null;
    midiaArquivo?: string | null;
    transcricao?: string | null;
    porIa?: boolean;
    tokens?: number | null;
    lidaEm?: Date | null;
  } & ExtrasMensagem & Autor,
  c: Cliente = db,
) {
  return c.evento.create({
    data: {
      negocioId: e.negocioId,
      agente: e.agente,
      agenteNome: e.agenteNome ?? null,
      tipo: e.tipo,
      texto: e.texto.slice(0, MAX_TEXTO),
      externoId: e.externoId ?? null,
      porAgente: e.porAgente ?? false,
      automatica: e.automatica ?? false,
      midia: e.midia ?? null,
      midiaArquivo: e.midiaArquivo ?? null,
      transcricao: e.transcricao?.slice(0, 8000) ?? null,
      porIa: e.porIa ?? false,
      tokens: e.tokens ?? null,
      lidaEm: e.lidaEm ?? null,
      ...extrasDe(e),
      ...(e.criadoEm ? { criadoEm: e.criadoEm } : {}),
    },
  });
}

async function aplicar(c: Cliente, id: string, de: string, para: Etapa, autor: Autor, extra: Prisma.NegocioUpdateInput = {}, motivo?: Motivo | null) {
  const motivoDescarte = para === "DESCARTADO" ? (motivo ?? "outro") : null;
  await c.negocio.update({ where: { id }, data: { etapa: para, etapaEm: new Date(), motivoDescarte, ...extra } });
  await registrarEvento(
    { negocioId: id, ...autor, tipo: "ETAPA_MUDOU", texto: `${NOME_ETAPA[de as Etapa] ?? de} → ${NOME_ETAPA[para]}${motivoDescarte ? ` (${NOME_MOTIVO[motivoDescarte as Motivo]})` : ""}` },
    c,
  );
}

/** Avança sozinho (prévia, contato, resposta); nunca volta. Descartado só volta quando responde. */
export async function avancarEtapa(id: string, para: Etapa, autor: Autor, c: Cliente = db): Promise<boolean> {
  const n = await c.negocio.findUnique({ where: { id }, select: { etapa: true } });
  if (!n) return false;
  const voltou = n.etapa === "DESCARTADO" && para === "RESPONDEU";
  if (!voltou && (para === "DESCARTADO" || ordemEtapa(para) <= ordemEtapa(n.etapa))) return false;
  await aplicar(c, id, n.etapa, para, autor);
  return true;
}

/** Mover à mão (arrastar na esteira, API): vai para qualquer etapa. */
export async function moverEtapa(id: string, para: Etapa, autor: Autor, opcoes: { valorFechado?: number | null; moeda?: string; motivo?: Motivo | null } = {}, c: Cliente = db) {
  const n = await c.negocio.findUnique({ where: { id }, select: { etapa: true, contatadoEm: true } });
  if (!n) return false;
  if (n.etapa === para && para !== "FECHADO") return false;
  const extra: Prisma.NegocioUpdateInput = {};
  if (para === "FECHADO" && opcoes.valorFechado !== undefined) Object.assign(extra, { valorFechado: opcoes.valorFechado, moedaFechada: opcoes.valorFechado === null ? null : (opcoes.moeda ?? regiao().moeda) });
  if (para !== "DESCARTADO" && ordemEtapa(para) >= ordemEtapa("CONTATADO") && !n.contatadoEm) extra.contatadoEm = new Date();
  await aplicar(c, id, n.etapa, para, autor, extra, opcoes.motivo);
  return true;
}

/** Parar ou liberar à mão. Liberar também tira o número da lista de quem pediu para parar: é a sua decisão. */
export async function pararConversa(id: string, parar: boolean, autor: Autor) {
  const n = await db.negocio.update({ where: { id }, data: { conversaPausada: parar }, select: { whatsapp: true } });
  if (!parar) await podeChamar(n.whatsapp);
  await registrarEvento({ negocioId: id, ...autor, tipo: "NOTA", texto: parar ? tr("Conversa parada à mão.") : tr("Conversa liberada.") });
}

export type NovoNegocio = {
  nome: string;
  whatsapp?: string | null;
  telefone?: string | null;
  cidade?: string | null;
  /** Sem isso, é o país do telefone; sem telefone, onde você está procurando. */
  pais?: string | null;
  categoria?: string | null;
  endereco?: string | null;
  site?: string | null;
  instagram?: string | null;
  nota?: number | null;
  avaliacoes?: number | null;
  linkMaps?: string | null;
  placeId?: string | null;
  foto?: string | null;
  observacoes?: string | null;
  origem?: string;
  /** O que vender para ele. Sem isso, entra com o produto em foco. */
  produtoId?: string | null;
};

/**
 * Cria o negócio, ou devolve o que já existe com o mesmo placeId ou WhatsApp
 * (nunca prospecta o mesmo duas vezes).
 */
export async function criarNegocio(dados: NovoNegocio, autor: Autor): Promise<{ negocio: { id: string; nome: string }; novo: boolean }> {
  const daqui = ehPais(dados.pais) ? dados.pais : paisAtual();
  const whatsapp = normalizarNumero(dados.whatsapp ?? null, daqui) ?? (dados.whatsapp ? null : normalizarNumero(dados.telefone ?? null, daqui));
  const pais = ehPais(dados.pais) ? dados.pais : (paisDoNumero(whatsapp) ?? daqui);
  const ou: Prisma.NegocioWhereInput[] = [];
  if (dados.placeId) ou.push({ placeId: dados.placeId });
  const vs = variantes(whatsapp);
  if (vs.length) ou.push({ whatsapp: { in: vs } });
  if (ou.length) {
    const existe = await db.negocio.findFirst({ where: { OR: ou }, select: { id: true, nome: true } });
    if (existe) return { negocio: existe, novo: false };
  }
  const { produtoEmFoco } = await import("@/lib/produtos");
  const produtoId = dados.produtoId ?? (await produtoEmFoco())?.id ?? null;
  const parou = await pediuParaParar(whatsapp);
  const n = await db.negocio.create({
    data: {
      produtoId,
      pais,
      conversaPausada: parou,
      nome: dados.nome.trim().slice(0, 200),
      whatsapp,
      telefone: dados.telefone ?? null,
      cidade: dados.cidade ?? null,
      categoria: dados.categoria ?? null,
      endereco: dados.endereco ?? null,
      site: dados.site ?? null,
      instagram: dados.instagram ?? null,
      nota: dados.nota ?? null,
      avaliacoes: dados.avaliacoes ?? null,
      linkMaps: dados.linkMaps ?? null,
      placeId: dados.placeId ?? null,
      foto: dados.foto ?? null,
      observacoes: dados.observacoes ?? null,
      origem: dados.origem ?? "manual",
      etapaEm: new Date(),
    },
    select: { id: true, nome: true },
  });
  await registrarEvento({ negocioId: n.id, ...autor, tipo: "NEGOCIO_CRIADO", texto: tr("Entrou na esteira{0}", dados.cidade ? ` (${dados.cidade})` : "") });
  if (parou) await registrarEvento({ negocioId: n.id, agente: "CONVERSA", tipo: "NOTA", texto: tr("Pediu para não receber mais mensagens antes de sair da esteira. Conversa parada.") });
  return { negocio: n, novo: true };
}

const DIA = 86_400_000;

/** Funil: últimos 7 dias contra os 7 anteriores. */
export async function numerosDaSemana(agora = new Date()) {
  const janela = async (desde: Date, ate: Date) => {
    const periodo = { gte: desde, lt: ate };
    const distintos = async (where: Prisma.EventoWhereInput) =>
      (await db.evento.findMany({ where: { ...where, criadoEm: periodo }, distinct: ["negocioId"], select: { negocioId: true } })).length;
    const [encontrados, previas, contatados, responderam, fechados, pagas, aMao] = await Promise.all([
      db.negocio.count({ where: { criadoEm: periodo } }),
      distintos({ tipo: "PREVIA_GERADA" }),
      distintos({ tipo: "MENSAGEM_ENVIADA" }),
      distintos({ tipo: "RESPOSTA_RECEBIDA", automatica: false }),
      db.negocio.count({ where: { etapa: "FECHADO", etapaEm: periodo } }),
      // Receita: o que caiu no período, mais o que você fechou à mão sem link de pagamento.
      db.cobranca.groupBy({ by: ["moeda"], where: { status: "PAGA", pagaEm: periodo }, _sum: { valor: true } }),
      db.negocio.groupBy({ by: ["moedaFechada"], where: { etapa: "FECHADO", etapaEm: periodo, cobrancas: { none: { status: "PAGA" } } }, _sum: { valorFechado: true } }),
    ]);
    const receitas = [...pagas.map((p) => ({ moeda: p.moeda, valor: p._sum.valor ?? 0 })), ...aMao.map((n) => ({ moeda: n.moedaFechada ?? "BRL", valor: n._sum.valorFechado ?? 0 }))];
    // `receita` é só a da sua moeda: moedas diferentes não se somam.
    return { encontrados, previas, contatados, responderam, receitas, receita: receitas.filter((r) => r.moeda === regiao().moeda).reduce((s, r) => s + r.valor, 0), fechados };
  };
  const [a, b] = await Promise.all([janela(new Date(agora.getTime() - 7 * DIA), agora), janela(new Date(agora.getTime() - 14 * DIA), new Date(agora.getTime() - 7 * DIA))]);
  return { atual: a, anterior: b };
}
