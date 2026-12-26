import { Check } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";

import { salvarProduto } from "@/acoes/produtos";
import { Atualizar, Enviar, Form } from "@/components/cliente";
import { EscolherPais, MolduraComeco, Ouro, Titulo, Trilha } from "@/components/comeco";
import { ConectarWhatsapp } from "@/components/conectar-whatsapp";
import { FundoGarimpo } from "@/components/fundo-garimpo";
import { Integracao } from "@/components/integracao";
import { CampoMoeda } from "@/components/regiao";
import { Campo } from "@/components/ui";
import { grupo as pegarGrupo, type GrupoId } from "@/lib/catalogo";
import { resumoIntegracoes } from "@/lib/config";
import { regiao, tr } from "@/lib/i18n";
import { TIPOS_OFERTA } from "@/lib/oferta";
import { passosDoComeco } from "@/lib/passos";
import { periodoDoDia } from "@/lib/periodo";
import { produtoEmFoco, ramosDe } from "@/lib/produtos";
import { exigirUsuario } from "@/lib/sessao";
import { enderecosWebhook } from "@/lib/webhooks";
import { situacaoWhatsapp } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
export const metadata = { get title() { return tr("Começar"); } };

/** Os passos com a conta criada. Tudo aqui pode ficar para depois; o que falta aparece em Hoje. */
export default async function Passo({ params, searchParams }: { params: Promise<{ passo: string }>; searchParams: Promise<{ p?: string }> }) {
  await exigirUsuario();
  const [{ passo }, { p }] = await Promise.all([params, searchParams]);
  const passos = passosDoComeco();
  const i = passos.findIndex((x) => x.id === passo);
  if (i < 3) notFound();
  const proximo = passos[i + 1] ? `/instalar/${passos[i + 1].id}` : "/";
  const [resumo, webhooks] = await Promise.all([resumoIntegracoes(), enderecosWebhook()]);
  const ligado = !!resumo[passo]?.ativo;
  const grupo = ["whatsapp", "rastro", "ia", "checkout"].includes(passo) ? (passo as GrupoId) : null;
  // O serviço que veio no setup já está ligado: a tela vai direto para o QR, sem falar de endereço nem de token.
  const zap = passo === "whatsapp" && ligado && !p ? await situacaoWhatsapp() : null;
  const conectado = zap?.estado === "conectado";

  return (
    <div className={`painel is-${periodoDoDia()} min-h-[100svh]`}>
      <FundoGarimpo />
      <MolduraComeco
        trilha={<Trilha passos={passos.map((x) => x.nome)} atual={i} />}
        sair={
          passo !== "pronto" && (
            <Link href="/" className="text-[15px] font-medium text-tinta-2 hover:text-tinta hover:underline">
              {tr("Terminar depois")}
            </Link>
          )
        }
      >
        {passo === "pais" && <EscolherPais primeira={!(await produtoEmFoco())} />}

        {passo === "venda" && (
          <div className="co-passo">
            <Titulo>{tr("O que você vende?")}</Titulo>
            <Form acao={salvarProduto.bind(null, null)} className="co-caixa flex flex-col gap-4">
              <input type="hidden" name="primeira" value="1" />
              <fieldset className="pd-tipos">
                <legend className="sr-only">{tr("Tipo")}</legend>
                {TIPOS_OFERTA.map((x, n) => (
                  <label key={x.id}>
                    <input type="radio" name="tipo" value={x.id} defaultChecked={!n} />
                    {x.nome}
                  </label>
                ))}
              </fieldset>
              <Campo rotulo={tr("Nome")}>
                <input name="nome" required maxLength={120} className="campo" />
              </Campo>
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo={tr("Preço")}>
                  <input name="preco" inputMode="decimal" className="campo num" placeholder={tr("A combinar")} />
                </Campo>
                <Campo rotulo={tr("Moeda")}>
                  <CampoMoeda />
                </Campo>
              </div>
              <Campo rotulo={tr("Quem compra: ramos, um por linha")}>
                <textarea name="ramos" rows={3} maxLength={800} className="campo" placeholder={tr("restaurante\npadaria")} />
              </Campo>
              <Enviar className="btn btn-acao btn-lg mt-2">{tr("Salvar e continuar")}</Enviar>
            </Form>
            <Pular href={proximo} />
          </div>
        )}

        {zap && (
          <div className="co-passo">
            {(zap.estado === "aguardando_qr" || zap.estado === "reconectando") && <Atualizar segundos={2} />}
            <Titulo>{conectado ? tr("WhatsApp conectado") : tr("Conecte seu WhatsApp")}</Titulo>
            <div className="co-caixa">
              <ConectarWhatsapp s={zap} primeira />
            </div>
            {conectado ? <Continuar href={proximo} /> : <Pular href={proximo} />}
            {!conectado && (
              <Link href={`/instalar/whatsapp?p=${resumo.whatsapp.ativo}`} className="link text-[15px]">
                {tr("Usar outro provedor")}
              </Link>
            )}
          </div>
        )}

        {grupo && !zap && (
          <div className="co-passo is-largo">
            <Titulo>{pegarGrupo(grupo).pergunta.replace(/\?.*/, "?")}</Titulo>
            <div className="w-full text-left">
              <Integracao grupoId={grupo} resumo={resumo[grupo]} escolhido={p ?? (grupo === "checkout" && !ligado && regiao().moeda !== "BRL" ? "stripe" : undefined)} hrefDe={(id) => `/instalar/${grupo}?p=${id}`} proximo={grupo === "whatsapp" ? "/instalar/whatsapp" : proximo} webhooks={webhooks} aberto simples />
            </div>
            {ligado ? <Continuar href={grupo === "whatsapp" ? "/instalar/whatsapp" : proximo} /> : <Pular href={proximo} />}
          </div>
        )}

        {passo === "pronto" && <Pronto resumo={resumo} />}
      </MolduraComeco>
    </div>
  );
}

const Continuar = ({ href }: { href: string }) => (
  <Link href={href} className="btn btn-acao btn-lg co-segue">
    {tr("Continuar")}
  </Link>
);
const Pular = ({ href }: { href: string }) => (
  <Link href={href} className="btn btn-linha btn-lg">
    {tr("Deixar para depois")}
  </Link>
);

async function Pronto({ resumo }: { resumo: Awaited<ReturnType<typeof resumoIntegracoes>> }) {
  const produto = await produtoEmFoco();
  const ramo = ramosDe(produto)[0];
  const itens = [
    { id: "venda", nome: tr("O que você vende"), ok: !!produto },
    { id: "whatsapp", nome: "WhatsApp", ok: !!resumo.whatsapp?.ativo && (await situacaoWhatsapp()).estado === "conectado" },
    { id: "rastro", nome: "Rastro", ok: !!resumo.rastro?.ativo },
    { id: "ia", nome: tr("Sua IA"), ok: !!resumo.ia?.ativo },
    { id: "checkout", nome: tr("Pagamento"), ok: !!resumo.checkout?.ativo },
  ];
  return (
    <div className="co-passo">
      <Ouro chuva />
      <Titulo>{tr("Pronto para garimpar")}</Titulo>
      <ul className="co-ligadas">
        {itens.map((x, i) => (
          <li key={x.id} style={{ "--i": i } as CSSProperties}>
            {x.nome}
            {x.ok ? (
              <Check size={22} className="text-ok" aria-label={tr("ligado")} />
            ) : (
              <Link href={`/instalar/${x.id}`} className="link text-[15px]">
                {tr("Ligar agora")}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <Link href={`/rastro${ramo ? `?termo=${encodeURIComponent(ramo)}` : ""}`} className="btn btn-acao btn-lg co-segue">
        {tr("Achar meus primeiros clientes")}
      </Link>
    </div>
  );
}
