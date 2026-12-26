import { z } from "zod";

import { autorDe, corpo, ok, rota } from "@/lib/api";
import { encaminhar, encaminharPelaIa, MAX_DESTINOS, MAX_ENCAMINHAR } from "@/lib/mensagens";
import { traduzir } from "@/lib/mensagens-api";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const alvo = z.union([z.strictObject({ negocioId: z.string().min(1) }), z.strictObject({ conversaId: z.string().min(1) })]);

/** Encaminha mensagens entre conversas. Pedido de agente espera o ok do dono, se ele não liberou. */
export const POST = rota(async (req, quem) => {
  const d = await corpo(req, z.object({ mensagens: z.array(z.string().min(1)).min(1).max(MAX_ENCAMINHAR), para: z.array(alvo).min(1).max(MAX_DESTINOS) }));
  if (quem.tipo === "painel") return ok({ esperando: false, resultado: await traduzir(() => encaminhar(d.mensagens, d.para, autorDe(quem))) });
  const r = await traduzir(() => encaminharPelaIa(d.mensagens, d.para, autorDe(quem)));
  return ok(r.esperando ? { ...r, mensagem: "O dono precisa aprovar em Conversas. Não repita o pedido." } : r, r.esperando ? 202 : 200);
});
