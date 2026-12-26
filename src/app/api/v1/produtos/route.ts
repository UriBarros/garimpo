import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import { listarProdutos, numerosPorProduto, produtoEmFoco } from "@/lib/produtos";

import { CAMPOS_PRODUTO } from "./campos";

export const dynamic = "force-dynamic";

const { nome, ...opcionais } = CAMPOS_PRODUTO;

export const GET = rota(async () => {
  const [produtos, foco, numeros] = await Promise.all([listarProdutos(), produtoEmFoco(), numerosPorProduto()]);
  // A foto vai dentro do banco: só diz se tem.
  return ok({ foco: foco?.id ?? null, produtos: produtos.map(({ foto, ...p }) => ({ ...p, ramos: p.ramos.split("\n").filter(Boolean), temFoto: !!foto, numeros: numeros.get(p.id) ?? null })) });
});

export const POST = rota(async (req) => {
  const d = await corpo(req, z.object({ nome, ...z.object(opcionais).partial().shape }));
  const { foto: _, ...produto } = await db.produto.create({ data: d });
  return ok({ produto }, 201);
});
