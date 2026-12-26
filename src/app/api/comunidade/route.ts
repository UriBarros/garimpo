import { lerAtualizacao, lerEstrelas, lerVersaoNova } from "@/lib/comunidade";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** Estrelas e atualizações do repositório, para a página Atualizações (só para quem está logado). */
export async function GET() {
  if (!(await usuarioAtual())) return Response.json({ erro: "sem_sessao" }, { status: 401 });
  const [estrelas, atualizacao, nova] = await Promise.all([lerEstrelas(), lerAtualizacao(), lerVersaoNova()]);
  return Response.json({ estrelas, atualizacao, nova }, { headers: { "cache-control": "no-store" } });
}
