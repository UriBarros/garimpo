import { z } from "zod";

import { corpo, erro, ok, rota } from "@/lib/api";
import { lerArquivo } from "@/lib/mensagens-api";
import { EnvioBloqueado, enviarAvulsa } from "@/lib/conversa";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Responde numa conversa fora da esteira (valem lista negra, modo teste, pausa, horário e pedido de parar). */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ texto: z.string().trim().max(4000).default(""), audio: z.boolean().optional(), arquivo: z.object({ base64: z.string().min(4).max(28_000_000), nome: z.string().max(200), mime: z.string().max(100).optional() }).optional(), citar: z.string().max(60).optional() }).refine((x) => x.texto || x.arquivo, "Mande texto ou arquivo."));
  const arquivo = d.arquivo ? lerArquivo(d.arquivo) : null;
  try {
    return ok({ enviada: await enviarAvulsa(id, d.texto, { arquivo, citar: d.citar, emAudio: d.audio && !arquivo, robo: quem.tipo !== "painel" }) });
  } catch (e) {
    if (e instanceof EnvioBloqueado) return erro(e.motivo === "nao_encontrado" ? 404 : 409, e.motivo, e.message, e.extra);
    throw e;
  }
});
