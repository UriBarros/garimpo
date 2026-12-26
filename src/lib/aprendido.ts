import { tr } from "@/lib/i18n";
import "server-only";

import { db } from "@/lib/db";

/**
 * O que dá resposta: conta contato frio e resposta de gente (automática não vale),
 * por ramo, cidade, modelo e primeira mensagem. Sempre com a quantidade do lado,
 * porque 1 de 2 não é "50% de resposta".
 */
export type Linha = { chave: string; contatados: number; responderam: number; fecharam: number };
export type Aprendido = { total: Linha; produto: Linha[]; ramo: Linha[]; cidade: Linha[]; modelo: Linha[]; mensagem: Linha[] };

/** Menos que isso é sorte, não padrão. */
export const MINIMO = 15;

/** Piso da taxa com 90% de confiança (Wilson): 1 de 2 fica bem abaixo de 30 de 100. */
export function piso(responderam: number, contatados: number) {
  if (!contatados) return 0;
  const z = 1.645;
  const p = responderam / contatados;
  const z2 = (z * z) / contatados;
  return (p + z2 / 2 - z * Math.sqrt((p * (1 - p) + z2 / 4) / contatados)) / (1 + z2);
}

/** Testa todas até cada uma ter MINIMO contatos; depois usa a melhor em 4 de cada 5. */
export function escolher(opcoes: string[], linhas: Linha[], sorte = Math.random(), qual = Math.random()): string {
  const com = opcoes.map((o) => linhas.find((l) => l.chave === o) ?? { chave: o, contatados: 0, responderam: 0, fecharam: 0 });
  const crua = [...com].sort((a, b) => a.contatados - b.contatados)[0];
  if (crua.contatados < MINIMO) return crua.chave;
  if (sorte < 0.2) return opcoes[Math.floor(qual * opcoes.length)];
  return [...com].sort((a, b) => piso(b.responderam, b.contatados) - piso(a.responderam, a.contatados))[0].chave;
}

export async function oQueFunciona(agora = new Date()): Promise<Aprendido> {
  const ontem = new Date(agora.getTime() - 86_400_000);
  const [negocios, passos, produtos] = await Promise.all([
    db.negocio.findMany({
      where: { eventos: { some: { tipo: "MENSAGEM_ENVIADA" } } },
      orderBy: { contatadoEm: "desc" },
      take: 2000,
      select: {
        id: true, produtoId: true, categoria: true, cidade: true, etapa: true,
        eventos: { where: { tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"] } }, orderBy: { criadoEm: "asc" }, select: { tipo: true, automatica: true, criadoEm: true } },
        previas: { orderBy: { criadoEm: "asc" }, take: 1, select: { modelo: { select: { nome: true } } } },
      },
    }),
    db.passoPiloto.findMany({ where: { passo: 0, estado: "ENVIADA" }, select: { negocioId: true, base: true } }),
    db.produto.findMany({ select: { id: true, nome: true } }),
  ]);
  const bases = new Map(passos.map((p) => [p.negocioId, p.base]));
  const nomes = new Map(produtos.map((p) => [p.id, p.nome]));
  const mapas = { produto: new Map<string, Linha>(), ramo: new Map<string, Linha>(), cidade: new Map<string, Linha>(), modelo: new Map<string, Linha>(), mensagem: new Map<string, Linha>() };
  const total: Linha = { chave: "total", contatados: 0, responderam: 0, fecharam: 0 };
  for (const n of negocios) {
    const primeira = n.eventos[0];
    // Quem escreveu primeiro não é contato frio, e quem recebeu há menos de 24 h ainda pode responder.
    if (primeira?.tipo !== "MENSAGEM_ENVIADA") continue;
    const respondeu = n.eventos.some((e) => e.tipo === "RESPOSTA_RECEBIDA" && !e.automatica);
    if (!respondeu && primeira.criadoEm > ontem) continue;
    const soma = (l: Linha) => {
      l.contatados++;
      if (respondeu) l.responderam++;
      if (n.etapa === "FECHADO") l.fecharam++;
    };
    soma(total);
    const chaves = { produto: nomes.get(n.produtoId ?? ""), ramo: n.categoria, cidade: n.cidade, modelo: n.previas[0]?.modelo.nome.replace(/ \(uma página.*/, "") ?? tr("Sem página"), mensagem: bases.get(n.id) };
    for (const [d, chave] of Object.entries(chaves) as [keyof typeof mapas, string | null | undefined][]) {
      if (!chave) continue;
      const l = mapas[d].get(chave) ?? { chave, contatados: 0, responderam: 0, fecharam: 0 };
      soma(l);
      mapas[d].set(chave, l);
    }
  }
  const ordena = (m: Map<string, Linha>) => [...m.values()].sort((a, b) => piso(b.responderam, b.contatados) - piso(a.responderam, a.contatados) || b.contatados - a.contatados);
  return { total, produto: ordena(mapas.produto), ramo: ordena(mapas.ramo), cidade: ordena(mapas.cidade), modelo: ordena(mapas.modelo), mensagem: ordena(mapas.mensagem) };
}
