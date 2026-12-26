import { z } from "zod";

import { autorDe, corpo, erro, ok, rota } from "@/lib/api";
import { avulsaParaNegocio } from "@/lib/conversa";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Põe a conversa avulsa na esteira: vira negócio, com as mensagens. */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ nome: z.string().trim().max(120).optional() }));
  if (!(await db.conversaAvulsa.count({ where: { id } }))) return erro(404, "nao_encontrado", "Conversa não encontrada.");
  return ok({ negocioId: await avulsaParaNegocio(id, d.nome ?? null, autorDe(quem)) }, 201);
});
