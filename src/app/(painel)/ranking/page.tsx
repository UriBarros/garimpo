import { tr } from "@/lib/i18n";
import { RankingAoVivo } from "@/components/ranking";
import { lerRanking } from "@/lib/ranking";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Ranking"); } };
export const dynamic = "force-dynamic";

export default async function PaginaRanking({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  await exigirUsuario();
  const pagina = Number((await searchParams).pagina) || 1;
  return <RankingAoVivo key={pagina} pagina={pagina} inicial={await lerRanking(pagina)} />;
}
