import { comecos } from "@/lib/i18n";
import "server-only";

import { db } from "@/lib/db";

const PARAR = () => ["Pediu para não receber", "Conversa parada à mão"].flatMap(comecos);
const PESSOA = () => ["Pediu para falar com uma pessoa", "IA passou para você"].flatMap(comecos);

/** Das conversas paradas, quais esperam você: a IA passou adiante ou a pessoa pediu gente (e não pediu para parar). */
export async function passadasParaVoce(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const pessoa = PESSOA();
  const notas = await db.evento.findMany({
    where: { negocioId: { in: ids }, tipo: "NOTA", OR: [...PARAR(), ...pessoa].map((t) => ({ texto: { startsWith: t } })) },
    orderBy: { criadoEm: "desc" },
    distinct: ["negocioId"],
    select: { negocioId: true, texto: true },
  });
  return new Set(notas.filter((n) => pessoa.some((t) => n.texto.startsWith(t))).map((n) => n.negocioId));
}

/** Conversas em que a última palavra foi do cliente. É o número do menu. */
export async function esperandoResposta(): Promise<number> {
  const ns = await db.negocio.findMany({
    where: { etapa: { in: ["RESPONDEU", "FECHADO"] } },
    select: { id: true, conversaPausada: true, eventos: { where: { OR: [{ tipo: "MENSAGEM_ENVIADA" }, { tipo: "RESPOSTA_RECEBIDA", automatica: false }] }, orderBy: { criadoEm: "desc" }, take: 1, select: { tipo: true } } },
  });
  const abertas = ns.filter((n) => n.eventos[0]?.tipo === "RESPOSTA_RECEBIDA");
  const passadas = await passadasParaVoce(abertas.filter((n) => n.conversaPausada).map((n) => n.id));
  return abertas.filter((n) => !n.conversaPausada || passadas.has(n.id)).length;
}
