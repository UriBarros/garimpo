import { regiao, tr } from "@/lib/i18n";
import "server-only";

import { db } from "@/lib/db";
import { LISTA_INICIAL } from "@/lib/lista-negra";
import { MODELO_EXEMPLO } from "@/lib/modelos";
import { montar, sortear } from "@/lib/mistura";
import { montarVitrine } from "@/lib/vitrine";
import { MODELOS_PRONTOS as PRONTOS_FIXOS, type ModeloPronto } from "@/lib/modelos-prontos";
import { sincronizarPasta } from "@/lib/skills";

const MODELOS_PRONTOS: ModeloPronto[] = [
  ...PRONTOS_FIXOS,
  { slug: "misturado", nome: "Misturado (uma página diferente para cada negócio)", resumo: "", html: montar(sortear("geral", 11)), exemplo: { nome: "Ateliê Lume", categoria: "Loja" } },
  { slug: "vitrine", nome: "Vitrine do produto (serve para qualquer coisa)", resumo: "", html: montarVitrine(4), exemplo: { nome: "Ateliê Lume", produto: "Caixa kraft para entrega", produto_descricao: "Pacote com 50 caixas.\nAguenta peso e não vaza.", produto_preco: "R$ 89,00", meu_whatsapp_link: "#" } },
];

const PADROES = ["misturado", "vitrine"];

/** O que vem pronto na instalação: lista negra de partida, um modelo de exemplo e as skills da pasta. */
export async function semear() {
  for (const i of LISTA_INICIAL[regiao().idioma]) {
    await db.itemListaNegra.upsert({
      where: { tipo_termo: { tipo: i.tipo, termo: i.termo } },
      update: {},
      create: { termo: i.termo, tipo: i.tipo, substituicao: i.substituicao ?? null, motivo: i.motivo },
    });
  }
  if (!(await db.modelo.count())) {
    await db.modelo.create({ data: { nome: tr("Exemplo: página de negócio local"), slug: "exemplo-negocio-local", html: MODELO_EXEMPLO } });
  }
  await garantirModelosProntos();
  await sincronizarPasta().catch((e) => console.error("[semente] skills:", e));
}

/**
 * Põe os modelos prontos (clínica, editorial, bento) uma vez só, inclusive em
 * quem atualizou. Se a pessoa apagar um, ele não volta.
 */
export async function garantirModelosProntos() {
  const marca = await db.config.findUnique({ where: { chave: "modelosProntos" } });
  const antes: string[] = marca ? JSON.parse(marca.valor) : [];
  // Versões antigas gravaram os prontos com um prefixo no nome: tira, sem duplicar o modelo.
  const feitos: string[] = [];
  for (const velho of antes) {
    const novo = MODELOS_PRONTOS.find((m) => velho !== m.slug && velho.endsWith(`-${m.slug}`))?.slug;
    if (novo && !(await db.modelo.findUnique({ where: { slug: novo } }))) await db.modelo.updateMany({ where: { slug: velho }, data: { slug: novo } });
    feitos.push(novo ?? velho);
  }
  // Quem já tinha os prontos sem exemplo próprio ganha o nome do nicho e os dados de exemplo.
  for (const m of MODELOS_PRONTOS) await db.modelo.updateMany({ where: { slug: m.slug, exemplo: "{}" }, data: { exemplo: JSON.stringify(m.exemplo), nome: m.nome } });
  // Sem estes dois nenhuma página é criada: voltam mesmo que tenham sido apagados.
  const existem = new Set((await db.modelo.findMany({ where: { slug: { in: PADROES } }, select: { slug: true } })).map((m) => m.slug));
  const faltam = MODELOS_PRONTOS.filter((m) => !feitos.includes(m.slug) || (PADROES.includes(m.slug) && !existem.has(m.slug)));
  if (!faltam.length && feitos.join() === antes.join()) return;
  for (const m of faltam) {
    if (!(await db.modelo.findUnique({ where: { slug: m.slug } }))) await db.modelo.create({ data: { nome: m.nome, slug: m.slug, html: m.html, exemplo: JSON.stringify(m.exemplo) } });
  }
  const todos = JSON.stringify([...new Set([...feitos, ...faltam.map((m) => m.slug)])]);
  await db.config.upsert({ where: { chave: "modelosProntos" }, update: { valor: todos }, create: { chave: "modelosProntos", valor: todos } });
}
