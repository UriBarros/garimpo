import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { apagarParaTodos, editar } from "@/lib/mensagens";
import { traduzir } from "@/lib/mensagens-api";

export const dynamic = "force-dynamic";

export const PATCH = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ texto: z.string().trim().min(1).max(4000) }));
  await traduzir(() => editar(id, d.texto, quem.tipo !== "painel"));
  return ok();
});

/** Apaga para todos: não tem volta, então chave de trabalho não chega aqui. */
export const DELETE = rota<{ id: string }>(async (_, __, { id }) => {
  await traduzir(() => apagarParaTodos(id));
  return ok();
});
