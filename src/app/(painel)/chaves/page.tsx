import { tr } from "@/lib/i18n";
import { mudarNivel, revogarChave } from "@/acoes/material";
import { ChaveNova } from "@/components/chave-nova";
import { Confirmar, Copiar } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Abas, Cabecalho, quando, Vazio } from "@/components/ui";
import { ABAS_AGENTES } from "@/lib/abas";
import { ROTAS } from "@/lib/catalogo-api";
import { enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

const NOME_AREA: Record<string, string> = { get cobrancas() { return tr("Cobranças"); }, get conexoes() { return tr("Conexões"); }, get conversas() { return tr("Conversas"); }, get custos() { return tr("Custos"); }, ia: "IA", get "lista-negra"() { return tr("Lista negra"); }, get negocios() { return tr("Negócios"); }, get previas() { return tr("Páginas"); }, get produtos() { return tr("Produtos"); }, rastro: "Rastro", get sistema() { return tr("Sistema"); }, get skills() { return tr("Skills"); }, get travas() { return tr("Travas"); } };

export const metadata = { get title() { return tr("API e chaves"); } };

export default async function Chaves() {
  await exigirUsuario();
  const [chaves, base] = await Promise.all([db.chaveApi.findMany({ orderBy: { criadoEm: "desc" } }), enderecoPublico()]);
  const prompt = tr("Você opera a prospecção pelo sistema em {0}.\n1. Leia GET {0}/api/v1 (o mapa da API) e GET {0}/api/v1/skills?conteudo=1.\n2. Siga a skill 00-operador-garimpo e as de prospecção.\n3. Use sempre o header Authorization: Bearer <CHAVE>.", base);
  const mcp = `claude mcp add --transport http garimpo ${base}/api/mcp --header "Authorization: Bearer <${tr("CHAVE")}>"`;
  const ativas = chaves.filter((c) => c.ativa).length;
  const areas = [...new Set(ROTAS.map((r) => r.area))];
  return (
    <>
      <Cabecalho
        titulo={ativas ? `${ativas} ${ativas === 1 ? tr("agente conectado") : tr("agentes conectados")}` : tr("Conecte um agente")}
        abas={<Abas itens={ABAS_AGENTES} atual="/chaves" rotulo={tr("Agentes externos")} />}
        acoes={
          <Gaveta rotulo={tr("Nova chave")} icone="chaves" titulo={tr("Nova chave de API")}>
            <ChaveNova />
          </Gaveta>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section>
          <h2 className="mb-4 text-[19px]">{tr("Chaves")}</h2>
          {chaves.length ? (
            <ul className="escalonado flex flex-col gap-3">
              {chaves.map((c) => (
                <li key={c.id} className={`caixa hachura flex items-center gap-4 folga-p ${c.ativa ? "" : "bg-[var(--vidro-2)]"}`}>
                  <span className="icone-chip">
                    <Icone nome="robo" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="display text-[16px]">{c.nome}</p>
                    <p className="text-[14px] text-tinta-2">
                      {c.prefixo}•••• · {c.ultimoUsoEm ? `usada ${quando(c.ultimoUsoEm)}` : tr("nunca usada")}
                    </p>
                  </div>
                  {c.ativa && (
                    <form action={mudarNivel.bind(null, c.id, c.nivel === "TUDO" ? "TRABALHO" : "TUDO")}>
                      <Confirmar className="btn btn-linha btn-sm" texto={c.nivel === "TUDO" ? tr("Deixar só trabalhar?") : tr("Deixar mandar em tudo?")}>
                        {c.nivel === "TUDO" ? tr("Manda em tudo") : tr("Só trabalha")}
                      </Confirmar>
                    </form>
                  )}
                  {c.ativa ? (
                    <form action={revogarChave.bind(null, c.id)}>
                      <Confirmar texto={tr("Confirmar")}>{tr("Revogar")}</Confirmar>
                    </form>
                  ) : (
                    <span className="selo">{tr("revogada")}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Vazio icone="chaves" titulo={tr("Nenhuma chave ainda")} />
          )}

          <h2 className="mb-4 mt-10 text-[19px]">{tr("O que a API alcança")}</h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {areas.map((a) => (
              <li key={a} className="rounded-xl border border-linha bg-superficie px-3.5 py-3">
                <p className="text-[14px] font-semibold">{NOME_AREA[a] ?? a}</p>
                <p className="text-[14px] text-tinta-2">{tr("{0} rotas", ROTAS.filter((r) => r.area === a).length)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-5">
          <div className="overflow-hidden rounded-[16px] bg-[#0f1411] text-[#dfe7e1] shadow-[var(--sombra-alta)]">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
              <span className="flex gap-1.5" aria-hidden>
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
              </span>
              <span className="text-[13px] text-white/80">{tr("cole no seu agente")}</span>
              <Copiar texto={prompt} className="rounded-md border border-white/15 px-2.5 py-1 text-[13px] font-semibold text-white/80 hover:bg-white/10" />
            </div>
            <pre className="font-mono overflow-x-auto whitespace-pre-wrap px-5 py-5 text-[13px] leading-relaxed">{prompt}</pre>
          </div>
          <div className="overflow-hidden rounded-[16px] bg-[#0f1411] text-[#dfe7e1]">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3 text-[13px] text-white/80">
              {tr("MCP no Claude Code")}
              <Copiar texto={mcp} className="rounded-md border border-white/15 px-2.5 py-1 text-[13px] font-semibold text-white/80 hover:bg-white/10" />
            </div>
            <pre className="font-mono whitespace-pre-wrap break-words px-5 py-5 text-[13px] leading-relaxed">{mcp}</pre>
          </div>
          <div className="overflow-hidden rounded-[16px] bg-[#0f1411] text-[#dfe7e1]">
            <div className="border-b border-white/10 px-5 py-3 text-[13px] text-white/80">{tr("primeira chamada")}</div>
            <pre className="font-mono overflow-x-auto px-5 py-5 text-[13px] leading-relaxed">
              <span className="text-[#8fd3b1]">curl</span> {base}/api/v1 \{"\n"}  -H <span className="text-[#e0c27a]">{`"Authorization: Bearer gar_..."`}</span>
            </pre>
          </div>
          <p className="text-[14px] text-tinta-2">
            {tr("OpenAPI:")}
            {" "}<a href="/api/v1/openapi.json" className="link font-mono">
              {tr("/api/v1/openapi.json")}
            </a>
          </p>
        </section>
      </div>
    </>
  );
}
