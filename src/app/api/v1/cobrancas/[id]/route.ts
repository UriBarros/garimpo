import { z } from "zod";

import { corpo, ErroApi, exigirTudo, ok, rota } from "@/lib/api";
import { cancelar, confirmarPagamento, conferirPagamento, registrarDevolucao } from "@/lib/checkout";
import { enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = rota<{ id: string }>(async (req, _, { id }) => {
  await conferirPagamento(id);
  const c = await db.cobranca.findUnique({ where: { id } });
  if (!c) throw new ErroApi(404, "nao_encontrado", "Cobrança não encontrada.");
  return ok({ cobranca: { ...c, link: `${await enderecoPublico(req)}/pagar/${c.token}` } });
});

export const PATCH = rota<{ id: string }>(async (req, quem, { id }) => {
  const { status, entregue } = await corpo(req, z.object({ status: z.enum(["PAGA", "CANCELADA", "DEVOLVIDA"]).optional(), entregue: z.literal(true).optional() }));
  if (!status && !entregue) throw new ErroApi(400, "parametros_invalidos", "Mande status e/ou entregue.");
  if (status) exigirTudo(quem);
  if (!(await db.cobranca.count({ where: { id } }))) throw new ErroApi(404, "nao_encontrado", "Cobrança não encontrada.");
  if (status === "PAGA") await confirmarPagamento(id, "manual");
  if (status === "CANCELADA") await cancelar(id);
  if (status === "DEVOLVIDA") await registrarDevolucao(id, "manual");
  if (entregue) await db.cobranca.updateMany({ where: { id, status: "PAGA", entregueEm: null }, data: { entregueEm: new Date() } });
  return ok({ cobranca: await db.cobranca.findUnique({ where: { id } }) });
});
