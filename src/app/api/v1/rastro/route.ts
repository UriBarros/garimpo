import { ehPais, paisAtual, tr } from "@/lib/i18n";
import { z } from "zod";

import { autorDe, corpo, ErroApi, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import { criarNegocio, registrarEvento } from "@/lib/negocios";
import { cidadeDoLugar, guardarBusca, ligarAchado } from "@/lib/achados";
import { buscarPorNome, buscarPorTipo, FONTES_RASTRO, RastroErro, type ResultadoRastro } from "@/lib/rastro";
import { temSiteProprio } from "@/lib/site";
import { normalizarNumero } from "@/lib/telefone";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const POST = rota(async (req, quem) => {
  const d = await corpo(req, z.object({ tipo: z.string().trim().min(2).max(100).optional(), nome: z.string().trim().min(2).max(150).optional(), cidade: z.string().trim().min(2).max(150).optional(), pais: z.string().trim().toUpperCase().refine(ehPais, "Use o código de duas letras do país (BR, US, PT…).").optional(), perto: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), raioKm: z.number().min(1).max(100) }).optional(), origem: z.string().trim().max(80).optional(), limite: z.number().int().min(1).max(40).default(5), adicionar: z.boolean().default(false), semSite: z.boolean().default(false), fontes: z.array(z.enum(FONTES_RASTRO as [string, ...string[]])).max(4).optional() }));
  if (!d.tipo && !d.nome) throw new ErroApi(400, "parametros_invalidos", "Mande tipo (vários lugares) ou nome (um negócio).");
  if (d.perto && !d.tipo) throw new ErroApi(400, "parametros_invalidos", "Busca em raio (perto) é por tipo.");
  if (!d.perto && !d.cidade) throw new ErroApi(400, "parametros_invalidos", "Mande cidade, ou perto: { lat, lng, raioKm }.");
  if (!d.perto && d.limite > 20) throw new ErroApi(400, "parametros_invalidos", "Limite máximo é 20 (40 só em raio).");
  const cidade = d.cidade ?? `${d.perto!.raioKm} km de ${d.origem || "ponto no mapa"}`;
  const pais = d.pais ?? paisAtual();
  const fontes = d.fontes as ResultadoRastro["fontes"] | undefined;
  let res: ResultadoRastro;
  try {
    if (d.nome) res = await buscarPorNome(d.nome, cidade, { fontes, pais });
    else {
      const ja = await db.negocio.findMany({ where: { placeId: { not: null }, ...(d.perto ? {} : { cidade }) }, select: { placeId: true }, take: 20, orderBy: { criadoEm: "desc" } });
      res = await buscarPorTipo(d.tipo!, cidade, d.semSite && !d.perto ? Math.min(20, d.limite * 3) : d.limite, ja.map((x) => x.placeId!), { fontes, semSite: d.semSite, perto: d.perto, pais });
    }
  } catch (e) {
    if (e instanceof RastroErro) throw new ErroApi(e.status, e.motivo, e.message);
    throw e;
  }
  // Tudo o que veio fica guardado no Rastro, como no painel.
  const memoria = res.lugares.length ? await guardarBusca({ termo: d.tipo ?? d.nome!, cidade, pais, modo: d.perto ? "raio" : d.nome ? "nome" : "tipo", autor: quem.nome, resultado: res }) : null;
  let lugares = res.lugares;
  if (d.semSite) lugares = lugares.filter((l) => !temSiteProprio(l.site));
  lugares = lugares.slice(0, d.limite);
  const autor = { ...autorDe(quem), agente: "RASTRO" };
  const saida = [];
  for (const l of lugares) {
    if (!d.adicionar) {
      saida.push({ ...l, negocioId: (await db.negocio.findFirst({ where: { placeId: l.placeId ?? "-" }, select: { id: true } }))?.id ?? null });
      continue;
    }
    const onde = d.perto ? ((await cidadeDoLugar(l, pais)) ?? cidade) : cidade;
    const r = await criarNegocio({ nome: l.nome, telefone: l.telefone, whatsapp: normalizarNumero(l.telefone, pais), cidade: onde, pais, categoria: l.categoria, endereco: l.endereco, site: l.site, nota: l.nota, avaliacoes: l.totalAvaliacoes, linkMaps: l.linkMaps, placeId: l.placeId, origem: "rastro" }, autor);
    if (r.novo) await registrarEvento({ negocioId: r.negocio.id, ...autor, tipo: "BUSCA", texto: tr("Achado no Maps buscando \"{0}\" em {1}", d.tipo ?? d.nome, cidade) });
    await ligarAchado(l, onde, r.negocio.id);
    saida.push({ ...l, negocioId: r.negocio.id, novo: r.novo });
  }
  return ok({ lugares: saida, total: res.lugares.length, fontes: res.fontes, erros: res.erros, parcial: res.parcial, buscaId: memoria?.buscaId ?? null });
});
