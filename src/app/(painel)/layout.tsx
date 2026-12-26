import { tr } from "@/lib/i18n";
import { redirect } from "next/navigation";

import { periodoDoDia } from "@/lib/periodo";
import { AoVivo } from "@/components/ao-vivo";
import { AvisoAtualizacao } from "@/components/aviso-atualizacao";
import { BarraTopo } from "@/components/barra-topo";
import { QuadroVersao } from "@/components/comeco";
import { FundoGarimpo } from "@/components/fundo-garimpo";
import { Menu, type ItemMenu, type ModuloMenu } from "@/components/menu";
import { configGeral, resumoIntegracoes } from "@/lib/config";
import { esperandoResposta } from "@/lib/esperando";
import { faltaVerNovidade, lerComeco } from "@/lib/comeco";
import { NOVIDADES } from "@/lib/novidades";
import { listarProdutos, precoDe, produtoEmFoco } from "@/lib/produtos";
import { exigirUsuario, fecharSessao } from "@/lib/sessao";

export const dynamic = "force-dynamic";

async function sair() {
  "use server";
  await fecharSessao();
  redirect("/entrar");
}

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();
  if (await faltaVerNovidade()) {
    const [{ seguiuEm }, p] = await Promise.all([lerComeco(), listarProdutos(true).then(produtoEmFoco)]);
    const { versao, titulo, destaques = [] } = NOVIDADES[0];
    return (
      <div className={`painel is-${periodoDoDia()} min-h-[100svh]`}>
        <FundoGarimpo />
        <QuadroVersao versao={versao} titulo={tr(titulo)} destaques={destaques.map((d) => ({ ...d, texto: tr(d.texto) }))} jaSeguiu={!!seguiuEm} produto={p && { nome: p.nome, preco: precoDe(p) }} />
      </div>
    );
  }
  const [geral, resumo, naoLidas, foco] = await Promise.all([
    configGeral(),
    resumoIntegracoes(),
    esperandoResposta(),
    produtoEmFoco(),
  ]);
  // De cima para baixo é o caminho da venda: achar, mostrar, vender. Embaixo, o que sustenta.
  const inicio: ItemMenu[] = [{ href: "/", nome: tr("Hoje"), icone: "sol" }];
  const modulos: ModuloMenu[] = [
    { nome: tr("Achar"), icone: "rastro", itens: [
      { href: "/rastro", nome: "Rastro", icone: "busca" },
      { href: "/piloto", nome: tr("Piloto"), icone: "bussola" },
    ] },
    { nome: tr("Mostrar"), icone: "previas", itens: [
      { href: "/produtos", nome: tr("Produtos"), icone: "caixa" },
      { href: "/previas", nome: tr("Páginas"), icone: "previas" },
    ] },
    { nome: tr("Vender"), icone: "aperto", itens: [
      { href: "/esteira", nome: tr("Esteira"), icone: "esteira", tambem: ["/negocios"] },
      { href: "/conversas", nome: tr("Conversas"), conta: naoLidas, icone: "conversas" },
      { href: "/cobrancas", nome: tr("Cobranças"), icone: "cobrancas" },
    ] },
    { nome: tr("Proteger"), icone: "escudo", itens: [
      { href: "/aquecedor", nome: tr("Aquecedor"), icone: "chama" },
      { href: "/travas", nome: tr("Travas"), icone: "cadeado", tambem: ["/lista-negra"] },
    ] },
    { nome: tr("IA"), icone: "robo", itens: [
      { href: "/ia", nome: tr("Sua IA"), icone: "brilho" },
      { href: "/skills", nome: tr("Agentes externos"), icone: "skills", tambem: ["/chaves"] },
      { href: "/custos", nome: tr("Custos"), icone: "dinheiro" },
    ] },
  ];
  // Itens soltos na última camada: sempre à vista, sem abrir módulo.
  const fim: ItemMenu[] = [
    { href: "/ranking", nome: tr("Ranking"), icone: "trofeu" },
    { href: "/atualizacoes", nome: tr("Atualizações"), icone: "estrela" },
    { href: "/conta", nome: tr("Conta"), icone: "usuario" },
  ];
  return (
    <div className={`painel is-${periodoDoDia()} min-h-[100svh]`}>
      <FundoGarimpo />
      <AoVivo />
      <Menu nomeSistema={geral.nomeSistema} usuario={usuario.nome} email={usuario.email} inicio={inicio} foco={foco?.nome ?? null} modulos={modulos} fim={fim} sair={sair} conexoes={{ checkout: !!resumo.checkout?.ativo, whatsapp: !!resumo.whatsapp?.ativo, rastro: !!resumo.rastro?.ativo, email: !!resumo.email?.ativo }} />
      <div className="conteudo-painel">
        <main className="mx-auto w-full max-w-[1240px] px-4 pt-5 sm:px-10 sm:pt-6">
          <BarraTopo naoLidas={naoLidas} telas={[...inicio, ...modulos.flatMap((m) => m.itens), ...fim].flatMap((i) => [i.href, ...(i.tambem ?? [])].map((href) => ({ href, nome: i.nome })))} />
          <AvisoAtualizacao />
          {children}
        </main>
      </div>
    </div>
  );
}
