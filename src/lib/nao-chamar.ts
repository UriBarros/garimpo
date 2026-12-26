import "server-only";

import { db } from "@/lib/db";
import { numeroCompleto, variantes } from "@/lib/telefone";

/** Quem pediu para parar. Só sai daqui quando o dono libera a conversa. */

const chave = (numero: string | null | undefined) => numeroCompleto(numero);

export async function naoChamar(numero: string | null | undefined) {
  const n = chave(numero);
  if (n) await db.naoChamar.upsert({ where: { numero: n }, update: {}, create: { numero: n } });
}

export async function podeChamar(numero: string | null | undefined) {
  const n = chave(numero);
  if (n) await db.naoChamar.deleteMany({ where: { numero: { in: [n, ...variantes(n)] } } });
}

export async function pediuParaParar(numero: string | null | undefined): Promise<boolean> {
  const n = chave(numero);
  return !!n && (await db.naoChamar.count({ where: { numero: { in: [n, ...variantes(n)] } } })) > 0;
}
