import { tr } from "@/lib/i18n";
import "server-only";

import { EnvioBloqueado, enviarMensagem, type OpcoesEnvio } from "@/lib/conversa";
import { db } from "@/lib/db";
import { registrarEvento, type Autor } from "@/lib/negocios";

/**
 * Envia um rascunho da IA uma vez só. Quem apaga o rascunho é quem envia: duas abas
 * (ou painel e API) aprovando juntas não mandam a mensagem duas vezes.
 */
export async function enviarRascunho(id: string, texto: string, autor: Autor, opcoes: OpcoesEnvio) {
  const r = await db.evento.findUnique({ where: { id } });
  if (!r || r.tipo !== "RASCUNHO_IA" || !(await db.evento.deleteMany({ where: { id, tipo: "RASCUNHO_IA" } })).count) throw new Error(tr("Rascunho não existe mais."));
  try {
    return await enviarMensagem(r.negocioId, texto, autor, { ...opcoes, porIa: r.porIa && texto === r.texto, tokens: r.tokens });
  } catch (e) {
    // Barrado antes de sair: volta. Outro erro: pode ter saído, então vira aviso em vez de convite para repetir.
    if (e instanceof EnvioBloqueado) await db.evento.create({ data: r });
    else await registrarEvento({ negocioId: r.negocioId, agente: "IA", tipo: "NOTA", texto: tr("Não sei se esta mensagem saiu. Confira no WhatsApp antes de repetir: {0}", texto) });
    throw e;
  }
}
