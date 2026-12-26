import { z } from "zod";

import { corpo, erro, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import { apagarProduto, focar } from "@/lib/produtos";

import { CAMPOS_PRODUTO } from "../campos";

export const dynamic = "force-dynamic";

export const PATCH = rota<{ id: string }>(async (req, _, { id }) => {
  const { foco, ...d } = await corpo(req, z.object({ ...z.object(CAMPOS_PRODUTO).partial().shape, foco: z.literal(true).optional() }));
  if (!(await db.produto.updateMany({ where: { id }, data: d })).count) return erro(404, "nao_encontrado", "Produto não existe.");
  if (foco) {
    try {
      await focar(id);
    } catch (e) {
      return erro(409, "desligado", e instanceof Error ? e.message : String(e));
    }
  }
  return ok({ salvo: true });
});

export const DELETE = rota<{ id: string }>(async (_, __, { id }) => {
  if (!(await db.produto.count({ where: { id } }))) return erro(404, "nao_encontrado", "Produto não encontrado.");
  const r = await apagarProduto(id);
  return ok({ apagado: r === "apagado", desligado: r === "desligado" });
});
