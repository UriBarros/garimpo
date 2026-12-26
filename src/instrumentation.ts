/** Roda uma vez quando o servidor sobe: liga a fila de tarefas. Na Vercel não há processo fixo, então lá só vale o after() de cada pedido. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL) return;
  // A fila escreve notas e avisos: precisa saber o idioma antes de começar.
  const { carregarRegiao } = await import("@/lib/regiao");
  await carregarRegiao();
  const { ligarFila } = await import("@/lib/fila");
  ligarFila();
}
