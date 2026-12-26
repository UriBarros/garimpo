import { z } from "zod";

import { autorDe, corpo, erro, ok, rota } from "@/lib/api";
import { EnvioBloqueado } from "@/lib/conversa";
import { db } from "@/lib/db";
import { aprovarRascunhoDoPiloto, descartarRascunhoDoPiloto } from "@/lib/piloto";
import { enviarRascunho } from "@/lib/rascunhos";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Aprova (envia, com texto editado ou não) ou descarta um rascunho da IA. */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ acao: z.enum(["enviar", "descartar"]), texto: z.string().trim().min(1).max(4000).optional(), audio: z.boolean().optional() }));
  const r = await db.evento.findUnique({ where: { id } });
  if (!r || r.tipo !== "RASCUNHO_IA") return erro(404, "nao_encontrado", "Rascunho não existe.");
  if (d.acao === "descartar") {
    await db.evento.deleteMany({ where: { id } });
    if (r.agente === "PILOTO") await descartarRascunhoDoPiloto(r.negocioId);
    return ok({ descartado: true });
  }
  const texto = d.texto ?? r.texto;
  try {
    if (r.agente === "PILOTO") return ok({ situacao: await aprovarRascunhoDoPiloto(r, texto, autorDe(quem), quem.tipo === "painel") });
    const env = await enviarRascunho(id, texto, autorDe(quem), { manual: quem.tipo === "painel", emAudio: d.audio });
    return ok({ enviada: env });
  } catch (e) {
    if (e instanceof EnvioBloqueado) return erro(409, e.motivo, e.message, e.extra);
    throw e;
  }
});
