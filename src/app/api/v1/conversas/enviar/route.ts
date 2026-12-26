import { z } from "zod";

import { autorDe, corpo, erro, ok, rota } from "@/lib/api";
import { lerArquivo } from "@/lib/mensagens-api";
import { EnvioBloqueado, enviarMensagem } from "@/lib/conversa";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

export const POST = rota(async (req, quem) => {
  const d = await corpo(req, z.object({ negocioId: z.string().min(1), texto: z.string().trim().max(4000).default(""), arquivo: z.object({ base64: z.string().min(4).max(28_000_000), nome: z.string().max(200), mime: z.string().max(100).optional() }).optional(), citar: z.string().max(60).optional() }).refine((x) => x.texto || x.arquivo, "Mande texto ou arquivo."));
  const arquivo = d.arquivo ? lerArquivo(d.arquivo) : null;
  try {
    const r = await enviarMensagem(d.negocioId, d.texto, autorDe(quem), { manual: quem.tipo === "painel", arquivo, citar: d.citar });
    return ok({ enviada: r });
  } catch (e) {
    if (e instanceof EnvioBloqueado) return erro(e.motivo === "nao_encontrado" ? 404 : 409, e.motivo, e.message, e.extra);
    throw e;
  }
});
