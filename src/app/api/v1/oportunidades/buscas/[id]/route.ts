import { erro, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import { apagarBuscaDaMemoria } from "@/lib/achados";

export const dynamic = "force-dynamic";

/** Apaga uma busca da memória. Lugares achados só por ela vão junto; os que estão na esteira ficam. */
export const DELETE = rota<{ id: string }>(async (_req, _quem, { id }) => {
  if (!(await db.busca.count({ where: { id } }))) return erro(404, "nao_encontrado", "Busca não encontrada.");
  await apagarBuscaDaMemoria(id);
  return ok({ apagada: id });
});
