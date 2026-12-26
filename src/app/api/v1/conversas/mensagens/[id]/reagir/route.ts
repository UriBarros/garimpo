import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { reagir } from "@/lib/mensagens";
import { traduzir } from "@/lib/mensagens-api";

export const dynamic = "force-dynamic";

/** Reage a uma mensagem. Emoji vazio tira a reação. */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ emoji: z.string().max(16).regex(/^$|\p{Extended_Pictographic}/u, "Mande um emoji (ou vazio para tirar).") }));
  await traduzir(() => reagir(id, d.emoji, quem.tipo !== "painel"));
  return ok();
});
