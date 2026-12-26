import { tr } from "@/lib/i18n";
import "server-only";

import { db } from "@/lib/db";

/**
 * O que o dono ensinou à IA. Escrever aqui não gasta token: a memória ativa entra
 * junto das instruções em toda resposta, com teto para não encarecer cada mensagem.
 */

export const TIPOS_MEMORIA = ["REGRA", "FATO", "EXEMPLO"] as const;
export type TipoMemoria = (typeof TIPOS_MEMORIA)[number];
export const ehTipoMemoria = (v: unknown): v is TipoMemoria => TIPOS_MEMORIA.includes(v as TipoMemoria);

/** Quanto da memória cabe numa resposta. As mais novas entram primeiro. */
export const TETO_MEMORIA = 7000;
const LINHA: Record<string, (m: { texto: string; contexto: string | null }) => string> = {
  REGRA: (m) => `- Regra: ${m.texto}`,
  FATO: (m) => `- Fato: ${m.texto}`,
  EXEMPLO: (m) => `- Exemplo. Cliente disse: "${m.contexto ?? ""}". O dono responderia: "${m.texto}"`,
};
const limpar = (t: string, max: number) => t.replace(/\s+/g, " ").trim().slice(0, max);

/** O texto que vai para a IA e quais memórias couberam. Regras e fatos vêm antes dos exemplos. */
export async function memoriaQueCabe() {
  const todas = await db.memoriaIa.findMany({ where: { estado: "ATIVA" }, orderBy: { criadoEm: "desc" }, take: 300 });
  const ordem = [...todas.filter((m) => m.tipo !== "EXEMPLO"), ...todas.filter((m) => m.tipo === "EXEMPLO")];
  const linhas: string[] = [];
  const dentro = new Set<string>();
  let usado = 0;
  for (const m of ordem) {
    const l = (LINHA[m.tipo] ?? LINHA.FATO)(m);
    if (usado + l.length > TETO_MEMORIA) continue;
    usado += l.length + 1;
    linhas.push(l);
    dentro.add(m.id);
  }
  return { texto: linhas.join("\n"), dentro, usado };
}
export const memoriaParaIa = async () => (await memoriaQueCabe()).texto;

export async function guardarMemoria(m: { tipo: TipoMemoria; texto: string; contexto?: string | null; origem: string; estado?: string }) {
  const texto = limpar(m.texto, 600);
  const contexto = m.tipo === "EXEMPLO" ? limpar(m.contexto ?? "", 300) : null;
  if (texto.length < 3) throw new Error(tr("Escreva o que a IA deve lembrar."));
  if (m.tipo === "EXEMPLO" && !contexto) throw new Error(tr("Diga também o que o cliente falou."));
  const igual = await db.memoriaIa.findFirst({ where: { tipo: m.tipo, texto, contexto } });
  if (igual) return m.estado === "SUGERIDA" ? igual : db.memoriaIa.update({ where: { id: igual.id }, data: { estado: "ATIVA" } });
  return db.memoriaIa.create({ data: { tipo: m.tipo, texto, contexto, origem: m.origem, estado: m.estado ?? "ATIVA" } });
}

const essencia = (t: string) => t.normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();

/** Você mudou o texto da IA antes de mandar: vira sugestão de memória. Nunca atrapalha o envio. */
export async function aprenderComCorrecao(negocioId: string, sugerido: string, enviado: string) {
  try {
    if (essencia(sugerido) === essencia(enviado)) return false;
    const ultima = await db.evento.findFirst({ where: { negocioId, tipo: "RESPOSTA_RECEBIDA", automatica: false }, orderBy: { criadoEm: "desc" }, select: { texto: true, transcricao: true, midia: true } });
    const disse = ultima ? (ultima.midia === "audio" ? ultima.transcricao : ultima.texto) : null;
    if (!disse?.trim()) return false;
    await guardarMemoria({ tipo: "EXEMPLO", contexto: disse, texto: enviado, origem: "correcao", estado: "SUGERIDA" });
    return true;
  } catch (e) {
    console.error("[memória]", e instanceof Error ? e.message : e);
    return false;
  }
}
