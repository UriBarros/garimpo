import { tr } from "@/lib/i18n";
import Link from "next/link";

import { Icone, type NomeIcone } from "@/components/icones";
import { ClonarVoz } from "@/components/clonar-voz";
import { Integracao } from "@/components/integracao";
import { Cabecalho } from "@/components/ui";
import { GRUPOS, type GrupoId } from "@/lib/catalogo";
import { resumoIntegracoes } from "@/lib/config";
import { exigirUsuario } from "@/lib/sessao";
import { enderecosWebhook } from "@/lib/webhooks";

export const metadata = { get title() { return tr("Conexões"); } };

const ICONE: Record<GrupoId, NomeIcone> = { checkout: "cartao", whatsapp: "mensagem", rastro: "rastro", email: "email", ia: "brilho", transcricao: "conversas", voz: "robo", publicacao: "link" };

export default async function Conexoes({ searchParams }: { searchParams: Promise<{ g?: string; p?: string }> }) {
  await exigirUsuario();
  const { g, p } = await searchParams;
  const grupoId = (GRUPOS.some((x) => x.id === g) ? g : "checkout") as GrupoId;
  const [resumo, webhooks] = await Promise.all([resumoIntegracoes(), enderecosWebhook()]);
  const ligadas = GRUPOS.filter((x) => resumo[x.id]?.ativo).length;
  return (
    <>
      <Cabecalho titulo={tr("{0} de {1} conexões ligadas", ligadas, GRUPOS.length)} />
      <nav className="escalonado mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label={tr("Grupos")}>
        {GRUPOS.map((x) => {
          const sel = x.id === grupoId;
          const emUso = resumo[x.id]?.ativo;
          const nomeEmUso = x.provedores.find((pp) => pp.id === emUso)?.nome;
          return (
            <Link
              key={x.id}
              href={`/conexoes?g=${x.id}`}
              aria-current={sel ? "page" : undefined}
              title={`${x.nome}: ${nomeEmUso ?? tr("não ligado")}`}
              className={`caixa caixa-viva hachura flex min-w-0 flex-col gap-3 folga-p ${sel ? "border-tinta bg-tinta text-fundo hover:border-tinta" : ""}`}
            >
              <span className={`icone-chip h-9 w-9 ${sel ? "bg-white/10 text-fundo" : ""}`}>
                <Icone nome={ICONE[x.id]} className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="display block truncate text-[16px]">{x.nome}</span>
                <span className={`mt-0.5 flex min-w-0 items-center gap-1.5 text-[14px] ${sel ? "" : "text-tinta-2"}`}>
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${emUso ? "bg-ok" : "bg-alerta"}`} />
                  <span className="truncate">{nomeEmUso ?? tr("não ligado")}</span>
                </span>
              </span>
            </Link>
          );
        })}
      </nav>
      <Integracao grupoId={grupoId} resumo={resumo[grupoId]} escolhido={p} hrefDe={(id) => `/conexoes?g=${grupoId}&p=${id}`} webhooks={webhooks} />
      {grupoId === "voz" && (p ?? resumo.voz?.ativo) === "elevenlabs" && (
        <div className="mt-6">
          <ClonarVoz temElevenlabs={!!resumo.voz?.provedores.elevenlabs?.chave?.preenchido} />
        </div>
      )}
    </>
  );
}
