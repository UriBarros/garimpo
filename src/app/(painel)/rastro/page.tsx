import { tr } from "@/lib/i18n";
import Link from "next/link";

import { BuscaRastro } from "@/components/busca-rastro";
import { FileiraFontes } from "@/components/fontes-rastro";
import { Icone } from "@/components/icones";
import { PainelOportunidades } from "@/components/painel-oportunidades";
import { Cabecalho } from "@/components/ui";
import { configOferta } from "@/lib/config";
import { pesoDoSite } from "@/lib/oferta";
import { carregarOportunidades } from "@/lib/oportunidades";
import { produtoEmFoco, ramosDe } from "@/lib/produtos";
import { fontesLigadas } from "@/lib/rastro";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Rastro" };

/** Buscar em cima, tudo o que já foi achado embaixo. Quem serve vai para a esteira daqui mesmo. */
export default async function Rastro({ searchParams }: { searchParams: Promise<{ termo?: string; busca?: string; semSite?: string }> }) {
  await exigirUsuario();
  const { termo, busca, semSite } = await searchParams;
  const [fontes, produto, oferta, { pistas, buscas, total, cortado }] = await Promise.all([fontesLigadas(), produtoEmFoco(), configOferta(), carregarOportunidades()]);
  return (
    <>
      <Cabecalho
        titulo={tr("O que vamos garimpar hoje?")}
        acoes={
          <Link href="/produtos" className="btn btn-linha">
            <Icone nome="caixa" className="h-4 w-4" /> {produto ? tr("Para vender {0}", produto.nome) : tr("Cadastrar o que você vende")}
          </Link>
        }
      />
      <BuscaRastro key={produto?.id} ramos={ramosDe(produto)} semSiteInicial={!!produto?.semSite} termoInicial={termo?.slice(0, 80) ?? ""} cidadeInicial={buscas.find((b) => b.modo !== "raio")?.cidade ?? ""} />
      <div className="mb-12 mt-7">
        <FileiraFontes ligadas={fontes.map((f) => f.id)} />
      </div>
      <PainelOportunidades key={busca ?? "todas"} pistas={pistas} buscas={buscas} total={total} cortado={cortado} pesoSite={pesoDoSite(oferta.tipo)} buscaInicial={busca} semSiteInicial={semSite === "1"} />
    </>
  );
}
