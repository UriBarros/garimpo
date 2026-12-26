import { tr } from "@/lib/i18n";
import { db } from "@/lib/db";

/**
 * Fila de tarefas guardada no banco: o que está marcado para depois sobrevive a
 * reinício. Quem pega uma tarefa muda o status numa operação só, então ela nunca
 * roda duas vezes ao mesmo tempo.
 *
 * Tarefa interrompida no meio NÃO é refeita sozinha: a mensagem pode já ter saído,
 * e mandar em dobro é pior do que avisar o dono.
 */

export type RespostaIaTarefa = { eventoId: string; veioDeAudio: boolean };

const A_CADA_MS = 10_000;
const INTERROMPIDA_MS = 10 * 60_000;
/** Passou disso, a resposta automática vira rascunho para o dono conferir. */
const ATRASADA_MS = 60 * 60_000;

export async function enfileirarResposta(negocioId: string, dados: RespostaIaTarefa, rodarEm: Date) {
  return db.tarefa.create({ data: { tipo: "RESPONDER_IA", negocioId, dados: JSON.stringify(dados), rodarEm }, select: { id: true } });
}

export async function executarTarefa(id: string) {
  const peguei = await db.tarefa.updateMany({ where: { id, status: "PENDENTE" }, data: { status: "RODANDO" } });
  if (!peguei.count) return;
  const t = await db.tarefa.findUniqueOrThrow({ where: { id } });
  try {
    if (t.tipo === "RESPONDER_IA") {
      const { responderAgora } = await import("@/lib/ia/agente");
      const d = JSON.parse(t.dados) as RespostaIaTarefa;
      const r = await responderAgora(t.negocioId, { ...d, atrasada: Date.now() - t.rodarEm.getTime() > ATRASADA_MS });
      if (r.ocupada) {
        await db.tarefa.update({ where: { id }, data: { status: "PENDENTE", rodarEm: new Date(Date.now() + 15_000) } });
        return;
      }
    }
    await db.tarefa.update({ where: { id }, data: { status: "FEITA" } });
  } catch (e) {
    const erro = e instanceof Error ? e.message : String(e);
    console.error("[fila]", erro);
    await db.tarefa.update({ where: { id }, data: { status: "FALHOU", erro: erro.slice(0, 500) } });
    await avisar(t.negocioId, tr("A IA não conseguiu responder. Responda você."));
  }
}

async function avisar(negocioId: string, texto: string) {
  const { registrarEvento } = await import("@/lib/negocios");
  await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "NOTA", texto }).catch(() => null);
}

/** Uma volta da fila: avisa das interrompidas, roda as vencidas e limpa as antigas. */
export async function rodarVencidas(agora = new Date()) {
  const paradas = await db.tarefa.findMany({ where: { status: "RODANDO", atualizadoEm: { lt: new Date(agora.getTime() - INTERROMPIDA_MS) } }, take: 20 });
  for (const t of paradas) {
    const r = await db.tarefa.updateMany({ where: { id: t.id, status: "RODANDO" }, data: { status: "FALHOU", erro: tr("interrompida") } });
    if (r.count) await avisar(t.negocioId, tr("O sistema parou enquanto a IA respondia. Confira se a mensagem saiu antes de responder."));
  }
  const vencidas = await db.tarefa.findMany({ where: { status: "PENDENTE", rodarEm: { lte: agora } }, orderBy: { rodarEm: "asc" }, take: 10, select: { id: true } });
  for (const t of vencidas) await executarTarefa(t.id);
  await db.tarefa.deleteMany({ where: { status: { in: ["FEITA", "FALHOU"] }, atualizadoEm: { lt: new Date(agora.getTime() - 7 * 86_400_000) } } });
}

const global = globalThis as unknown as { filaGarimpo?: ReturnType<typeof setInterval>; pilotoGarimpo?: ReturnType<typeof setInterval>; rondaGarimpo?: ReturnType<typeof setInterval> };

export function ligarFila() {
  if (global.filaGarimpo) clearInterval(global.filaGarimpo);
  let ocupada = false;
  global.filaGarimpo = setInterval(async () => {
    if (ocupada) return;
    ocupada = true;
    try {
      await rodarVencidas();
    } catch (e) {
      console.error("[fila]", e instanceof Error ? e.message : e);
    } finally {
      ocupada = false;
    }
  }, A_CADA_MS);
  global.filaGarimpo.unref();
  if (global.pilotoGarimpo) clearInterval(global.pilotoGarimpo);
  global.pilotoGarimpo = setInterval(() => {
    import("@/lib/piloto").then((m) => m.voltaDoPiloto()).catch((e) => console.error("[piloto]", e instanceof Error ? e.message : e));
  }, Number(process.env.PILOTO_CADA_MS) || 60_000);
  global.pilotoGarimpo.unref();
  if (global.rondaGarimpo) clearInterval(global.rondaGarimpo);
  global.rondaGarimpo = setInterval(async () => {
    await import("@/lib/checkout").then((m) => m.conferirAbertas().then(() => m.conferirDevolucoes())).catch((e) => console.error("[cobranças]", e instanceof Error ? e.message : e));
    await import("@/lib/cloudflare-pages").then((m) => m.tirarVencidas()).catch((e) => console.error("[páginas]", e instanceof Error ? e.message : e));
  }, 10 * 60_000);
  global.rondaGarimpo.unref();
}
