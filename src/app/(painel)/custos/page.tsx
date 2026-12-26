import { local, tr } from "@/lib/i18n";
import Link from "next/link";

import { restaurarPrecos, salvarPrecosAcao } from "@/acoes/travas";
import { Copiar, Enviar, Form } from "@/components/cliente";
import { Expansivel } from "@/components/gaveta";
import { LogoMarca } from "@/components/marcas";
import { Abas, Cabecalho, Faixa, quando } from "@/components/ui";
import { enderecoPublico } from "@/lib/config";
import { lerPrecos, resumoCustos, type Periodo, moedaDoCusto } from "@/lib/custos";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Custos"); } };

const PERIODOS: { id: Periodo; nome: string }[] = [
  { id: "hoje", get nome() { return tr("Hoje"); } },
  { id: "7d", get nome() { return tr("7 dias"); } },
  { id: "30d", get nome() { return tr("30 dias"); } },
  { id: "mes", get nome() { return tr("Este mês"); } },
];

const brl = (n: number) => n.toLocaleString(local(), { style: "currency", currency: moedaDoCusto(), minimumFractionDigits: n > 0 && n < 0.1 ? 3 : 2, maximumFractionDigits: n > 0 && n < 0.1 ? 4 : 2 });
const inteiro = (n: number) => Math.round(n).toLocaleString(local());
const compacto = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString(local(), { maximumFractionDigits: 1 })} mi` : n >= 10_000 ? `${(n / 1000).toLocaleString(local(), { maximumFractionDigits: 1 })} mil` : inteiro(n));
const NOME_GRUPO: Record<string, string> = { ia: "IA", get transcricao() { return tr("Transcrição"); }, get voz() { return tr("Voz"); }, get externo() { return tr("Agente externo"); } };

export default async function Custos({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await exigirUsuario();
  const { p } = await searchParams;
  const periodo = (PERIODOS.some((x) => x.id === p) ? p : "30d") as Periodo;
  const [r, precos, base] = await Promise.all([resumoCustos(periodo), lerPrecos(), enderecoPublico()]);
  const reais = (usd: number) => usd * r.dolar;
  const maxDia = Math.max(0.000001, ...r.dias.map((d) => d.total));
  const maxTipo = Math.max(0.000001, ...r.porTipo.map((x) => x.usd));
  const linhasIa = Object.entries(precos.ia);

  return (
    <>
      <Cabecalho
        titulo={tr("{0} de gasto", brl(r.total.reais))}
        abas={
          <Abas itens={PERIODOS.map((x) => ({ href: `/custos?p=${x.id}`, nome: x.nome }))} atual={`/custos?p=${periodo}`} rotulo={tr("Período")} />
        }
      />

      {r.semPreco > 0 && (
        <p className="mb-5 rounded-xl bg-alerta-suave px-4 py-3 text-[14px] text-alerta">
          {tr("{0} {1} sem preço na tabela e {2} como R$ 0. Cadastre o preço em", r.semPreco, r.semPreco === 1 ? tr("chamada usou um modelo") : tr("chamadas usaram modelos"), r.semPreco === 1 ? "entrou" : "entraram")}{" "}<a href="#precos" className="font-semibold underline">{tr("Preços")}</a>{" "}{tr("abaixo.")}
        </p>
      )}

      <Faixa
        itens={[
          { nome: tr("Tokens"), valor: compacto(r.total.tokensEntrada + r.total.tokensSaida) },
          { nome: tr("Por lead que respondeu"), valor: r.porResposta === null ? "—" : brl(r.porResposta) },
          { nome: tr("Por negócio fechado"), valor: r.porFechado === null ? "—" : brl(r.porFechado) },
          { nome: tr("Áudio transcrito"), valor: `${inteiro(r.total.minutosAudio)} min` },
        ]}
      />

      {/* por dia */}
      <section className="caixa mb-5 folga">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[20px]">{tr("Por dia")}</h2>
          <p className="flex flex-wrap gap-4 text-[14px] text-tinta-2">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--wa-ia)]" />{" "}{tr("IA")}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--wa-ok)]" />{" "}{tr("Transcrição e voz")}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--wa-auto)]" />{" "}{tr("Agentes externos")}</span>
          </p>
        </div>
        <div className="flex h-40 items-end gap-[3px]" role="img" aria-label={tr("Gasto por dia")}>
          {r.dias.map((d) => (
            <div key={d.dia} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${d.dia.split("-").reverse().slice(0, 2).join("/")}: ${brl(reais(d.total))}`}>
              <div className="flex w-full flex-col-reverse overflow-hidden rounded-t-[3px]" style={{ height: `${Math.max(d.total > 0 ? 3 : 0, (d.total / maxDia) * 100)}%` }}>
                <span className="bg-[var(--wa-ia)]" style={{ flexGrow: d.ia }} />
                <span className="bg-[var(--wa-ok)]" style={{ flexGrow: d.audio }} />
                <span className="bg-[var(--wa-auto)]" style={{ flexGrow: d.externo }} />
              </div>
              {d.total === 0 && <span className="h-[2px] w-full rounded bg-linha" />}
            </div>
          ))}
        </div>
        <p className="mt-2 flex justify-between text-[14px] text-tinta-2">
          <span>{r.dias[0]?.dia.split("-").reverse().slice(0, 2).join("/")}</span>
          <span>{tr("hoje")}</span>
        </p>
      </section>

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        {/* por função */}
        <section className="caixa folga">
          <h2 className="mb-4 text-[20px]">{tr("Por função")}</h2>
          {r.porTipo.length === 0 ? (
            <p className="text-[14px] text-tinta-2">{tr("Nenhum gasto no período.")}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {r.porTipo.map((x) => (
                <li key={x.tipo}>
                  <p className="flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="font-medium">{x.nome}</span>
                    <span className="num">{brl(reais(x.usd))}</span>
                  </p>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-rebaixo">
                    <div className="h-full rounded-full bg-acao" style={{ width: `${(x.usd / maxTipo) * 100}%` }} />
                  </div>
                  <p className="mt-1 text-[14px] text-tinta-2">
                    {inteiro(x.chamadas)} {x.chamadas === 1 ? "chamada" : "chamadas"}
                    {x.tokens ? ` · ${compacto(x.tokens)} tokens` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* por conversa */}
        <section className="caixa folga">
          <h2 className="mb-4 text-[20px]">{tr("Conversas que mais gastaram")}</h2>
          {r.porNegocio.length === 0 ? (
            <p className="text-[14px] text-tinta-2">{tr("Nenhuma conversa com gasto no período.")}</p>
          ) : (
            <ol className="flex flex-col divide-y divide-linha">
              {r.porNegocio.map((x, i) => (
                <li key={x.id} className="flex items-center gap-3 py-2.5">
                  <span className="num w-5 text-[14px] text-tinta-2">{i + 1}</span>
                  <Link href={`/conversas?n=${x.id}`} className="min-w-0 flex-1 truncate text-[14px] font-medium hover:underline">
                    {x.nome}
                  </Link>
                  <span className="text-[14px] text-tinta-2">{tr("{0} tokens", compacto(x.tokens))}</span>
                  <span className="num w-24 text-right text-[14px]">{brl(reais(x.usd))}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* por modelo */}
      <section className="caixa mb-5 overflow-hidden">
        <h2 className="border-b border-linha folga-x py-4 text-[20px]">{tr("Por IA e modelo")}</h2>
        {r.porModelo.length === 0 ? (
          <p className="folga-x py-6 text-[14px] text-tinta-2">{tr("Nenhuma chamada no período.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-[14px]">
              <thead className="bg-rebaixo/60 text-left text-[14px] text-tinta-2">
                <tr>
                  <th className="folga-x py-2.5 font-semibold">{tr("Provedor")}</th>
                  <th className="px-3 py-2.5 font-semibold">{tr("Modelo")}</th>
                  <th className="px-3 py-2.5 text-right font-semibold">{tr("Chamadas")}</th>
                  <th className="px-3 py-2.5 text-right font-semibold">{tr("Entrada")}</th>
                  <th className="px-3 py-2.5 text-right font-semibold">{tr("Saída")}</th>
                  <th className="px-3 py-2.5 text-right font-semibold">{tr("Áudio / voz")}</th>
                  <th className="folga-x py-2.5 text-right font-semibold">{tr("Custo")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {r.porModelo.map((x) => (
                  <tr key={`${x.grupo}-${x.provedor}-${x.modelo}`}>
                    <td className="folga-x py-3">
                      <span className="flex items-center gap-2.5">
                        <LogoMarca id={x.provedor} tamanho={26} />
                        <span>
                          <span className="block font-medium">{x.provedor}</span>
                          <span className="block text-[14px] text-tinta-2">{NOME_GRUPO[x.grupo] ?? x.grupo}</span>
                        </span>
                      </span>
                    </td>
                    <td className="num px-3 py-3 text-[14px]">{x.modelo ?? "—"}</td>
                    <td className="num px-3 py-3 text-right">{inteiro(x.chamadas)}</td>
                    <td className="num px-3 py-3 text-right">{x.tokensEntrada ? compacto(x.tokensEntrada) : "—"}</td>
                    <td className="num px-3 py-3 text-right">{x.tokensSaida ? compacto(x.tokensSaida) : "—"}</td>
                    <td className="num px-3 py-3 text-right">{x.segundos ? `${(x.segundos / 60).toLocaleString(local(), { maximumFractionDigits: 1 })} min` : x.caracteres ? `${compacto(x.caracteres)} car.` : "—"}</td>
                    <td className="num folga-x py-3 text-right font-semibold">{x.usd === 0 && x.provedor === "local" ? tr("grátis") : brl(reais(x.usd))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* agentes externos */}
      <section className="caixa mb-5 folga">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-[20px]">{tr("Agentes externos")}</h2>
          <Link href="/chaves" className="btn btn-linha btn-sm">
            {tr("Chaves de API")}
          </Link>
        </div>
        {r.agentes.length === 0 ? (
          <p className="text-[14px] text-tinta-2">{tr("Nenhuma chave criada ainda.")}</p>
        ) : (
          <ul className="mb-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {r.agentes.map((a) => (
              <li key={a.id} className="rounded-xl border border-linha p-4">
                <p className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">{a.nome}</span>
                  <span className={`selo ${a.ativa ? "selo-ok" : ""}`}>{a.ativa ? tr("ativa") : tr("revogada")}</span>
                </p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-[14px]">
                  <div>
                    <dt className="text-tinta-2">{tr("Chamadas")}</dt>
                    <dd className="num text-[15px] font-semibold">{compacto(a.chamadasApi)}</dd>
                  </div>
                  <div>
                    <dt className="text-tinta-2">{tr("Tokens")}</dt>
                    <dd className="num text-[15px] font-semibold">{a.reportes ? compacto(a.tokens) : "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-tinta-2">{tr("Custo")}</dt>
                    <dd className="num text-[15px] font-semibold">{a.reportes ? brl(reais(a.usd)) : "—"}</dd>
                  </div>
                </dl>
                <p className="mt-2 text-[14px] text-tinta-2">{a.ultimoUsoEm ? tr("Último uso {0}", quando(a.ultimoUsoEm)) : tr("Nunca usada")}{a.reportes ? ` · ${a.reportes} ${a.reportes === 1 ? "reporte" : "reportes"}` : tr(" · ainda não reportou tokens")}</p>
              </li>
            ))}
          </ul>
        )}
        <Expansivel icone="codigo" titulo={tr("Fazer o agente reportar o que gasta")} acao={tr("Ver")}>
          <div className="flex flex-col gap-3 text-[14px]">
            <pre className="font-mono overflow-x-auto rounded-xl bg-rebaixo p-4 text-[14px] leading-relaxed">{`${tr("Ao terminar cada rodada, reporte o seu gasto:")}
POST ${base}/api/v1/custos
Authorization: Bearer <${tr("SUA CHAVE")} gar_>
{ "modelo": "claude-sonnet-5-5", "tokensEntrada": 12000, "tokensSaida": 900,
  "custoUsd": null, "negocioId": "${tr("opcional")}", "descricao": "${tr("respondi 3 leads")}" }`}</pre>
            <Copiar texto={tr("Ao terminar cada rodada, reporte o seu gasto com POST {0}/api/v1/custos (Authorization: Bearer <SUA CHAVE gar_>), corpo JSON: { \"modelo\": \"<modelo que você usou>\", \"tokensEntrada\": <n>, \"tokensSaida\": <n>, \"custoUsd\": <se souber>, \"negocioId\": \"<se a rodada foi de um negócio>\", \"descricao\": \"<o que fez>\" }.", base)} />
          </div>
        </Expansivel>
      </section>

      {/* preços */}
      <section id="precos" className="scroll-mt-6">
        <Expansivel icone="dinheiro" titulo={tr("Preços")} acao={tr("Editar")}>
          <Form acao={salvarPrecosAcao} className="flex flex-col gap-5">
            <p className="text-[14px] text-tinta-2">{tr("Em US$, com a referência de 30/11/2026. Confira no site de cada provedor.")}</p>
            {/* O custo só vira real para quem cobra em real; nas outras moedas ele fica em dólar. */}
            {moedaDoCusto() === "BRL" ? (
              <label className="flex max-w-[220px] flex-col gap-1.5 text-[14px] font-semibold text-tinta-2">
                {tr("Dólar (R$)")}
                <input name="dolar" defaultValue={precos.dolar} inputMode="decimal" className="campo num" />
              </label>
            ) : (
              <input type="hidden" name="dolar" value={precos.dolar} />
            )}
            <div>
              <p className="mb-2 text-[14px] font-semibold text-tinta-2">{tr("IA · US$ por 1 milhão de tokens")}</p>
              <div className="grid gap-2">
                <div className="grid grid-cols-[minmax(0,1fr)_110px_110px] gap-2 text-[14px] text-tinta-2">
                  <span>{tr("Modelo")}</span>
                  <span>{tr("Entrada")}</span>
                  <span>{tr("Saída")}</span>
                </div>
                {[...linhasIa, ["", { entrada: "", saida: "" }], ["", { entrada: "", saida: "" }]].map(([m, pr], i) => (
                  <div key={`${m}-${i}`} className="grid grid-cols-[minmax(0,1fr)_110px_110px] gap-2">
                    <input name="ia_modelo" defaultValue={m as string} placeholder={tr("novo modelo")} className="campo num text-[14px]" />
                    <input name="ia_entrada" defaultValue={(pr as { entrada: number | string }).entrada} inputMode="decimal" className="campo num text-[14px]" />
                    <input name="ia_saida" defaultValue={(pr as { saida: number | string }).saida} inputMode="decimal" className="campo num text-[14px]" />
                  </div>
                ))}
              </div>
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <p className="mb-2 text-[14px] font-semibold text-tinta-2">{tr("Transcrição · US$ por hora de áudio")}</p>
                <div className="grid gap-2">
                  {Object.entries(precos.transcricao).map(([k, v]) => (
                    <label key={k} className="grid grid-cols-[minmax(0,1fr)_110px] items-center gap-2 text-[14px]">
                      <span className="num">{k}</span>
                      <input name={`tr_${k}`} defaultValue={v} inputMode="decimal" className="campo num text-[14px]" />
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-[14px] font-semibold text-tinta-2">{tr("Voz · US$ por 1.000 caracteres")}</p>
                <div className="grid gap-2">
                  {Object.entries(precos.voz).map(([k, v]) => (
                    <label key={k} className="grid grid-cols-[minmax(0,1fr)_110px] items-center gap-2 text-[14px]">
                      <span className="num truncate">{k}</span>
                      <input name={`vz_${k}`} defaultValue={v} inputMode="decimal" className="campo num text-[14px]" />
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Enviar>{tr("Salvar preços")}</Enviar>
            </div>
          </Form>
          <form action={restaurarPrecos} className="mt-4 border-t border-linha pt-4">
            <button className="btn btn-fantasma btn-sm">{tr("Voltar aos preços de referência")}</button>
          </form>
        </Expansivel>
      </section>
    </>
  );
}
