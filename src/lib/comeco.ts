import "server-only";

import { db } from "@/lib/db";
import { NOVIDADE_ATUAL } from "@/lib/novidades";

/** A primeira conta e o quadro de versão nova passam pelo mesmo portão: seguir no X. Fica no banco, então vale em qualquer navegador. */
type Comeco = { seguiuEm?: string; versao?: string };
const CHAVE = "comeco";

export async function lerComeco(): Promise<Comeco> {
  const v = (await db.config.findUnique({ where: { chave: CHAVE } }))?.valor;
  return v ? (JSON.parse(v) as Comeco) : {};
}
export async function gravarComeco(m: Comeco) {
  const valor = JSON.stringify({ ...(await lerComeco()), ...m });
  await db.config.upsert({ where: { chave: CHAVE }, update: { valor }, create: { chave: CHAVE, valor } });
}
/** Quem já tinha conta passa pelo quadro uma vez a cada versão. */
export const faltaVerNovidade = async () => (await lerComeco()).versao !== NOVIDADE_ATUAL;
export const jaEscolheuIdioma = async () => (await db.config.count({ where: { chave: "regiao" } })) > 0;
