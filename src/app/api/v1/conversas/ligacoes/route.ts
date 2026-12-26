import { ok, rota } from "@/lib/api";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** As últimas ligações que chegaram no número. */
export const GET = rota(async () => {
  const ls = await db.ligacao.findMany({ orderBy: { em: "desc" }, take: 100 });
  return ok({ ligacoes: ls.map((l) => ({ id: l.id, telefone: l.telefone, nome: l.nome, video: l.video, estado: l.estado, em: l.em })) });
});
