import { lerVersaoNova } from "@/lib/comunidade";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** Saiu versão nova do Garimpo? O aviso do painel pergunta aqui (só para quem está logado). */
export async function GET() {
  if (!(await usuarioAtual())) return Response.json({ erro: "sem_sessao" }, { status: 401 });
  return Response.json({ nova: await lerVersaoNova() }, { headers: { "cache-control": "no-store" } });
}
