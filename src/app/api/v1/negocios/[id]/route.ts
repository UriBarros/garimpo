import { z } from "zod";

import { autorDe, corpo, erro, ErroApi, ok, rota } from "@/lib/api";
import { apagarNegocio } from "@/lib/apagar";
import { enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { extrasApi } from "@/lib/mensagens-api";
import { urlMidia } from "@/lib/midia";
import { pararConversa } from "@/lib/negocios";
import { normalizarNumero } from "@/lib/telefone";

export const dynamic = "force-dynamic";

export const GET = rota<{ id: string }>(async (req, _, { id }) => {
  const n = await db.negocio.findUnique({
    where: { id },
    include: { eventos: { orderBy: { criadoEm: "asc" } }, previas: { orderBy: { criadoEm: "desc" } }, cobrancas: { orderBy: { criadoEm: "desc" } } },
  });
  if (!n) throw new ErroApi(404, "nao_encontrado", "Negócio não encontrado.");
  const base = await enderecoPublico(req);
  return ok({
    negocio: { ...n, eventos: undefined, previas: undefined, cobrancas: undefined },
    conversa: n.eventos.filter((e) => e.tipo === "MENSAGEM_ENVIADA" || e.tipo === "RESPOSTA_RECEBIDA").map((e) => ({ id: e.id, de: e.tipo === "MENSAGEM_ENVIADA" ? "nos" : "eles", texto: e.texto, midia: e.midia, midiaUrl: urlMidia(e.midiaArquivo), transcricao: e.transcricao, em: e.criadoEm, automatica: e.automatica, ...extrasApi(e) })),
    historico: n.eventos,
    previas: n.previas.map((p) => ({ ...p, link: `${base}/p/${p.slug}` })),
    cobrancas: n.cobrancas.map((c) => ({ ...c, link: `${base}/pagar/${c.token}` })),
  });
});

const opt = z.string().trim().max(400).nullish();
export const PATCH = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ nome: z.string().trim().min(2).max(200).optional(), whatsapp: opt, cidade: opt, categoria: opt, endereco: opt, site: opt, instagram: opt, observacoes: z.string().max(4000).nullish(), conversaPausada: z.boolean().optional(), produtoId: z.string().max(60).nullish() }));
  const { conversaPausada, ...resto } = d;
  const dados: Record<string, unknown> = { ...resto };
  if (d.produtoId && !(await db.produto.count({ where: { id: d.produtoId } }))) throw new ErroApi(400, "produto_invalido", "Produto não existe.");
  if (d.whatsapp !== undefined) {
    const w = d.whatsapp ? normalizarNumero(d.whatsapp) : null;
    if (d.whatsapp && !w) throw new ErroApi(400, "whatsapp_invalido", "WhatsApp inválido.");
    Object.assign(dados, { whatsapp: w, whatsappJid: null, semWhatsapp: false });
  }
  const n = await db.negocio.update({ where: { id }, data: dados }).catch(() => null);
  if (!n) throw new ErroApi(404, "nao_encontrado", "Negócio não encontrado.");
  if (conversaPausada !== undefined && conversaPausada !== n.conversaPausada) await pararConversa(id, conversaPausada, autorDe(quem));
  return ok({ negocio: { ...n, conversaPausada: conversaPausada ?? n.conversaPausada } });
});

export const DELETE = rota<{ id: string }>(async (_, __, { id }) => {
  if (!(await apagarNegocio(id))) return erro(404, "nao_encontrado", "Negócio não encontrado.");
  return ok();
});
