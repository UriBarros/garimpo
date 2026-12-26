import { lerRanking } from "@/lib/ranking";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** O ranking ao vivo, para a tela atualizar sozinha (só para quem está logado). */
export async function GET(req: Request) {
  if (!(await usuarioAtual())) return Response.json({ erro: "sem_sessao" }, { status: 401 });
  return Response.json(await lerRanking(Number(new URL(req.url).searchParams.get("pagina")) || 1), { headers: { "cache-control": "no-store" } });
}
