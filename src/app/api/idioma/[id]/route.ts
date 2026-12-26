import { ehIdioma } from "@/lib/i18n";
import { dicionario } from "@/lib/regiao";

/** O dicionário que o navegador lê uma vez. São só os textos da tela: não tem nada seu aqui. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ehIdioma(id)) return new Response(null, { status: 404 });
  return Response.json(dicionario(id), { headers: { "cache-control": "public, max-age=31536000, immutable" } });
}
