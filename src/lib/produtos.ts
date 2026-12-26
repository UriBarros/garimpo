import { dinheiro, local, regiao, tr, tradutor, type Idioma } from "@/lib/i18n";
import "server-only";

import type { Produto } from "@/generated/prisma/client";
import { configGeral, gravarFoco, lerFoco, ofertaAntiga, salvarGeral } from "@/lib/config";
import { db } from "@/lib/db";
import { nomeDoTipo } from "@/lib/oferta";
import { SLUG_MISTURA } from "@/lib/previas";
import { normalizarNumero } from "@/lib/telefone";

/**
 * O catálogo é o que liga o sistema: o produto em foco define quem buscar e quem é
 * quente; cada negócio guarda o que está sendo oferecido a ele; a página, a IA, a
 * cobrança e a entrega saem daí.
 */

export const SLUG_VITRINE = "vitrine";

/** Quem escreveu "O que você vende" em Conta, antes do catálogo, ganha o primeiro produto com aquele texto. */
async function trazerOfertaAntiga() {
  const o = await ofertaAntiga();
  if (!o.descricao || (await db.config.findUnique({ where: { chave: "ofertaMigrada" } }))) return;
  await db.config.create({ data: { chave: "ofertaMigrada", valor: "1" } });
  if (await db.produto.count()) return;
  await db.produto.create({ data: { nome: nomeDoTipo(o.tipo), tipo: o.tipo, descricao: o.descricao, publico: o.publico, semSite: o.tipo === "site", moeda: "BRL" } });
}

export async function listarProdutos(soAtivos = false) {
  await trazerOfertaAntiga().catch(() => null);
  return db.produto.findMany({ where: soAtivos ? { ativo: true } : {}, orderBy: [{ ativo: "desc" }, { criadoEm: "asc" }] });
}

/** O produto que você está garimpando agora: o escolhido ou, sem escolha, o primeiro ligado. */
export async function produtoEmFoco(): Promise<Produto | null> {
  const id = await lerFoco();
  const p = id ? await db.produto.findFirst({ where: { id, ativo: true } }) : null;
  return p ?? (await db.produto.findFirst({ where: { ativo: true }, orderBy: { criadoEm: "asc" } }));
}

export async function focar(id: string) {
  if (!(await db.produto.count({ where: { id, ativo: true } }))) throw new Error(tr("Este produto não existe ou está desligado."));
  await gravarFoco(id);
}

/** O que está sendo vendido para este negócio. */
export async function produtoDo(n: { produtoId: string | null }): Promise<Produto | null> {
  return n.produtoId ? db.produto.findUnique({ where: { id: n.produtoId } }) : null;
}

export const precoDe = (p: Pick<Produto, "preco" | "mensal" | "moeda">, idioma: Idioma = regiao().idioma) => (p.preco ? `${dinheiro(p.preco, p.moeda, idioma === regiao().idioma ? local() : idioma)}${p.mensal ? tradutor(idioma)(" por mês") : ""}` : "");
export const ramosDe = (p: Pick<Produto, "ramos"> | null) => (p?.ramos ?? "").split(/[\n,;]/).map((s) => s.trim()).filter(Boolean);
export const acabou = (p: Pick<Produto, "estoque">) => p.estoque !== null && p.estoque <= 0;

/** Página que mostra o produto: a escolhida por você ou a padrão (site mostra um site; o resto, a vitrine). */
export async function modeloDoProduto(p: Pick<Produto, "modeloId" | "tipo"> | null): Promise<string | null> {
  if (p?.modeloId && (await db.modelo.count({ where: { id: p.modeloId } }))) return p.modeloId;
  const slug = p && p.tipo !== "site" ? SLUG_VITRINE : SLUG_MISTURA;
  const achar = async () => (await db.modelo.findUnique({ where: { slug }, select: { id: true } }))?.id ?? null;
  const id = await achar();
  if (id) return id;
  // Atualizou de uma versão antiga e ainda não abriu os modelos: põe os padrões agora.
  await import("@/lib/semente").then((m) => m.garantirModelosProntos());
  return achar();
}

/** Variáveis {{produto…}} das páginas. */
export async function valoresDoProduto(p: Produto | null, idioma?: Idioma): Promise<Record<string, string>> {
  if (!p) return {};
  const fone = normalizarNumero((await configGeral()).meuWhatsapp ?? null);
  return { produto: p.nome, produto_descricao: p.descricao, produto_preco: precoDe(p, idioma), produto_foto: p.foto ?? "", produto_link: p.link ?? "", meu_whatsapp_link: fone ? `https://wa.me/${fone}` : "" };
}

/** O número conectado vira o WhatsApp de vendas, se você ainda não disse outro. */
export async function descobrirMeuWhatsapp() {
  if ((await configGeral()).meuWhatsapp) return;
  const { whatsapp } = await import("@/lib/whatsapp");
  const numero = await whatsapp().then((w) => w?.situacao()).then((s) => (s?.estado === "conectado" ? s.numero : null)).catch(() => null);
  if (numero) await salvarGeral({ meuWhatsapp: numero });
}

const linha = (p: Produto) => [`${p.nome} (${nomeDoTipo(p.tipo).toLowerCase()})`, p.descricao, precoDe(p) ? `Preço: ${precoDe(p)}` : "Preço: não informado, não invente", p.publico && `Para quem: ${p.publico}`, p.link && `Página: ${p.link}`, acabou(p) && "ACABOU O ESTOQUE: não ofereça"].filter(Boolean).join(". ");

/** Catálogo no topo das instruções da IA. Com negócio, separa o que está sendo oferecido a ele do resto. */
export async function produtosParaIa(produtoId?: string | null): Promise<string> {
  const todos = await listarProdutos(true);
  if (!todos.length) {
    const o = await ofertaAntiga();
    return o.descricao ? `O que ele vende: ${o.descricao}` : "(o dono ainda não cadastrou o que vende: não diga o que é nem quanto custa)";
  }
  // Produto desligado continua valendo para quem já estava sendo atendido com ele.
  const atual = todos.find((p) => p.id === produtoId) ?? (await produtoDo({ produtoId: produtoId ?? null })) ?? (await produtoEmFoco());
  const outros = todos.filter((p) => p.id !== atual?.id).slice(0, 12);
  return [atual && `Nesta conversa ele está vendendo: ${linha(atual).slice(0, 1600)}`, outros.length && `Também vende (só fale se o cliente perguntar ou precisar disso):\n${outros.map((p) => `- ${linha(p).slice(0, 300)}`).join("\n")}`].filter(Boolean).join("\n");
}

export type NumerosProduto = { garimpo: number; responderam: number; vendidos: number; receitas: { moeda: string; valor: number }[] };
/** Resultado de cada produto, para comparar no catálogo. */
export async function numerosPorProduto(): Promise<Map<string, NumerosProduto>> {
  const [negocios, vendas] = await Promise.all([
    db.negocio.groupBy({ by: ["produtoId", "etapa"], where: { produtoId: { not: null } }, _count: { _all: true } }),
    db.cobranca.groupBy({ by: ["produtoId", "moeda"], where: { produtoId: { not: null }, status: "PAGA" }, _count: { _all: true }, _sum: { valor: true } }),
  ]);
  const m = new Map<string, NumerosProduto>();
  const de = (id: string) => m.get(id) ?? m.set(id, { garimpo: 0, responderam: 0, vendidos: 0, receitas: [] }).get(id)!;
  for (const n of negocios) {
    const x = de(n.produtoId!);
    if (n.etapa !== "DESCARTADO") x.garimpo += n._count._all;
    if (n.etapa === "RESPONDEU" || n.etapa === "FECHADO") x.responderam += n._count._all;
  }
  for (const v of vendas) {
    const x = de(v.produtoId!);
    x.vendidos += v._count._all;
    x.receitas.push({ moeda: v.moeda, valor: v._sum.valor ?? 0 });
  }
  return m;
}

/** Produtos que já apareceram em negócio, página ou cobrança. */
export async function produtosEmUso(): Promise<Set<string>> {
  const usado = { where: { produtoId: { not: null } }, distinct: ["produtoId" as const], select: { produtoId: true } };
  const listas = await Promise.all([db.negocio.findMany(usado), db.previa.findMany(usado), db.cobranca.findMany(usado)]);
  return new Set(listas.flat().map((x) => x.produtoId!));
}

/** Em uso, só desliga: a página que o cliente recebeu, a entrega e a conversa continuam sabendo o que foi vendido. */
export async function apagarProduto(id: string): Promise<"apagado" | "desligado"> {
  const usos = await Promise.all([db.negocio.count({ where: { produtoId: id } }), db.previa.count({ where: { produtoId: id } }), db.cobranca.count({ where: { produtoId: id } })]);
  if (usos.some(Boolean)) {
    await db.produto.updateMany({ where: { id }, data: { ativo: false } });
    return "desligado";
  }
  await db.produto.deleteMany({ where: { id } });
  return "apagado";
}

/** Pagou: manda a mensagem que você escreveu. Digital com a mensagem enviada já conta como entregue. */
export async function depoisDePagar(cobrancaId: string) {
  const c = await db.cobranca.findUnique({ where: { id: cobrancaId }, include: { negocio: { select: { id: true, nome: true } } } });
  const p = c?.produtoId ? await db.produto.findUnique({ where: { id: c.produtoId } }) : null;
  if (!c || !p) return;
  if (!p.posVenda || !c.negocio) return;
  const { registrarEvento } = await import("@/lib/negocios");
  const texto = p.posVenda.replace(/\{\s*nome\s*\}/gi, c.negocio.nome).replace(/\{\s*produto\s*\}/gi, p.nome);
  try {
    const { enviarMensagem } = await import("@/lib/conversa");
    await enviarMensagem(c.negocio.id, texto, { agente: "CHECKOUT", agenteNome: "Depois da venda" }, { manual: true, entrega: true });
    if (p.tipo === "digital") await db.cobranca.update({ where: { id: c.id }, data: { entregueEm: new Date() } });
  } catch (e) {
    await registrarEvento({ negocioId: c.negocio.id, agente: "CHECKOUT", tipo: "NOTA", texto: tr("A mensagem depois da venda não saiu: {0}. Entregue por Hoje.", e instanceof Error ? e.message : String(e)) });
  }
}
