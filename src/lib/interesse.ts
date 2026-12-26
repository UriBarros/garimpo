import { tr } from "@/lib/i18n";
import "server-only";

import { db } from "@/lib/db";

/** Interesse de um negócio pela prévia: 1 abriu, 2 voltou ou leu quase tudo, 3 foi pro contato. */
export type Interesse = { nivel: 1 | 2 | 3; rotulo: string };

const CONTATO = [{ href: { contains: "wa.me" } }, { href: { contains: "whatsapp" } }, { href: { startsWith: "tel:" } }, { href: { startsWith: "mailto:" } }];
/** Recarregar a página não é voltar: precisa de um intervalo. */
const VOLTOU_MS = 30 * 60_000;

export async function interessePorNegocio(): Promise<Map<string, Interesse>> {
  const viva = { previa: { status: { not: "DESCARTADA" } } };
  const [abriu, leu, contato] = await Promise.all([
    db.eventoPrevia.groupBy({ by: ["previaId"], where: { ...viva, tipo: "ABRIU" }, _min: { criadoEm: true }, _max: { criadoEm: true } }),
    db.eventoPrevia.groupBy({ by: ["previaId"], where: { ...viva, tipo: "ROLAGEM" }, _max: { valor: true } }),
    db.eventoPrevia.groupBy({ by: ["previaId"], where: { ...viva, tipo: "CLIQUE", OR: CONTATO }, _count: { _all: true } }),
  ]);
  const m = new Map<string, Interesse>();
  if (!abriu.length && !contato.length) return m;
  const donos = new Map((await db.previa.findMany({ where: { eventos: { some: {} } }, select: { id: true, negocioId: true } })).map((p) => [p.id, p.negocioId]));
  const por = (previaId: string, i: Interesse) => {
    const n = donos.get(previaId);
    if (n && (m.get(n)?.nivel ?? 0) < i.nivel) m.set(n, i);
  };
  for (const a of abriu) {
    const voltou = a._max.criadoEm!.getTime() - a._min.criadoEm!.getTime() >= VOLTOU_MS;
    por(a.previaId, voltou ? { nivel: 2, rotulo: tr("Voltou na prévia") } : { nivel: 1, rotulo: tr("Abriu a prévia") });
  }
  for (const l of leu) if ((l._max.valor ?? 0) >= 85) por(l.previaId, { nivel: 2, rotulo: tr("Leu quase tudo") });
  for (const c of contato) por(c.previaId, { nivel: 3, rotulo: tr("Foi pro contato") });
  return m;
}
