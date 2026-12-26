import { tr } from "@/lib/i18n";
import { AtualizacoesAoVivo } from "@/components/atualizacoes-ao-vivo";
import { lerAtualizacao, lerEstrelas, lerVersaoNova } from "@/lib/comunidade";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Atualizações"); } };
export const dynamic = "force-dynamic";

export default async function Atualizacoes() {
  await exigirUsuario();
  const [estrelas, atualizacao, nova] = await Promise.all([lerEstrelas(), lerAtualizacao(), lerVersaoNova()]);
  return <AtualizacoesAoVivo inicial={{ estrelas, atualizacao, nova }} />;
}
