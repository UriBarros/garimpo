import { dinheiro, dinheiroNoCampo, local, tr } from "@/lib/i18n";
import { CampoCidade } from "@/components/campo-cidade";
import { AtSign, Cloud, ExternalLink, Shuffle, Globe, MapPin, Phone, Star } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { anotar, apagarNegocio, criarPrevia, editarNegocio, gerarOutraMistura, mudarEtapa, novaCobranca, publicarPreviaNoPages, statusPrevia } from "@/acoes/operacao";
import { Confirmar, Copiar, Enviar, Form } from "@/components/cliente";
import { marcarEntregue, venderPara } from "@/acoes/produtos";
import { CamposCobranca } from "@/components/produto";
import { listarProdutos, modeloDoProduto, produtoEmFoco } from "@/lib/produtos";
import { proximoPasso } from "@/lib/proximo";
import { Expansivel, Gaveta } from "@/components/gaveta";
import { CamposPrevia } from "@/components/gerar-previa";
import { Icone } from "@/components/icones";
import { Avatar, Campo, dataHora, quando, SeloEtapa } from "@/components/ui";
import { enderecoPublico } from "@/lib/config";
import { configPages } from "@/lib/cloudflare-pages";
import { db } from "@/lib/db";
import { AGENTES, ETAPAS, MOTIVOS, NOME_ETAPA, NOME_MOTIVO, ordemEtapa, type Etapa, type Motivo } from "@/lib/etapas";
import { marcacoes, VARIAVEIS } from "@/lib/modelos";
import { exigirUsuario } from "@/lib/sessao";
import { numeroLegivel } from "@/lib/telefone";

export const metadata = { get title() { return tr("Negócio"); } };

export default async function Negocio({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cobrar?: string; fechar?: string }> }) {
  await exigirUsuario();
  const { id } = await params;
  const { cobrar, fechar } = await searchParams;
  const n = await db.negocio.findUnique({
    where: { id },
    include: {
      eventos: { orderBy: { criadoEm: "desc" } },
      previas: { orderBy: { criadoEm: "desc" }, include: { modelo: { select: { nome: true } } } },
      cobrancas: { orderBy: { criadoEm: "desc" } },
    },
  });
  if (!n) notFound();
  const [modelos, base, pages] = await Promise.all([db.modelo.findMany({ where: { ativo: true }, orderBy: { atualizadoEm: "desc" }, select: { id: true, nome: true, html: true } }), enderecoPublico(), configPages()]);
  const [produtos, foco] = await Promise.all([listarProdutos(true), produtoEmFoco()]);
  const vendendo = produtos.find((p) => p.id === n.produtoId) ?? null;
  const paginaPadrao = await modeloDoProduto(vendendo ?? foco);
  const paraCobrar = produtos.map((p) => ({ id: p.id, nome: p.nome, preco: p.preco ? dinheiroNoCampo(p.preco) : "", moeda: p.moeda }));
  // Vai fechar à mão: sugere o preço do produto. Só vale se a pessoa salvar como fechado.
  const valorVenda = n.valorFechado ?? vendendo?.preco ?? null;
  const pagesLigado = !!pages;
  const padrao = new Set<string>(VARIAVEIS.map((v) => v.id));
  const listaModelos = modelos.map((m) => ({ id: m.id, nome: tr(m.nome), extras: marcacoes(m.html).filter((v) => !padrao.has(v)) })).sort((a, b) => Number(b.id === paginaPadrao) - Number(a.id === paginaPadrao));
  const mensagens = n.eventos.filter((e) => e.tipo === "MENSAGEM_ENVIADA" || e.tipo === "RESPOSTA_RECEBIDA");
  const ultimas = mensagens.slice(0, 3).reverse();
  const etapaIdx = ordemEtapa(n.etapa);
  const proximo = proximoPasso({ ...n, mensagens }, produtos.length > 0);

  const formCobrar = (
    <Form acao={novaCobranca} fecharAoSalvar className="flex flex-col gap-4">
      <input type="hidden" name="negocioId" value={n.id} />
      <input type="hidden" name="nomeCliente" value={n.nome} />
      <CamposCobranca produtos={paraCobrar} inicial={n.produtoId ?? ""} />
      <Campo rotulo={tr("E-mail do cliente")} dica={tr("Opcional.")}>
        <input name="email" type="email" className="campo" />
      </Campo>
      <Enviar className="btn btn-acao btn-lg">{tr("Gerar link")}</Enviar>
    </Form>
  );

  return (
    <>
      <Link href="/esteira" className="mb-5 inline-flex items-center gap-1 text-[14px] font-medium text-tinta-2 hover:text-tinta">
        {tr("← Esteira")}
      </Link>

      {/* topo */}
      <section className="caixa mb-6 overflow-hidden">
        <div className="flex flex-wrap items-start gap-5 folga">
          <Avatar nome={n.nome} tamanho={68} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[28px] leading-tight sm:text-[32px]">{n.nome}</h1>
              <SeloEtapa etapa={n.etapa} nome={NOME_ETAPA[n.etapa as Etapa] ?? n.etapa} />
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-tinta-2">
              {n.categoria && <span>{n.categoria}</span>}
              {n.cidade && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {n.cidade}
                </span>
              )}
              {n.nota !== null && (
                <span className="num inline-flex items-center gap-1 text-tinta-2">
                  <Star className="h-3.5 w-3.5 fill-current text-alerta" />
                  {n.nota.toLocaleString(local())}
                  {n.avaliacoes ? <span className="text-tinta-2">({n.avaliacoes})</span> : null}
                </span>
              )}
              {n.etapa === "DESCARTADO" && n.motivoDescarte && <span className="text-erro">{NOME_MOTIVO[n.motivoDescarte as Motivo]}</span>}
              {n.valorFechado ? <span className="num font-semibold text-ok">{dinheiro(n.valorFechado, n.moedaFechada ?? "BRL")}</span> : null}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/conversas?n=${n.id}`} className="btn btn-acao">
              <Icone nome="conversas" />{" "}{tr("Conversar")}
            </Link>
            <Gaveta rotulo={tr("Montar página")} icone="previas" botao="btn btn-linha" titulo={tr("Montar página")}>
              <Form acao={criarPrevia.bind(null, n.id)} fecharAoSalvar>
                <CamposPrevia modelos={listaModelos} />
              </Form>
            </Gaveta>
            <Gaveta rotulo={tr("Cobrar")} icone="cobrar" botao="btn btn-linha" titulo={tr("Cobrar {0}", n.nome)} iniciaAberta={!!cobrar}>
              {formCobrar}
            </Gaveta>
            <Gaveta rotulo={tr("Mover")} icone="esteira" botao="btn btn-linha" titulo={tr("Mover de etapa")} iniciaAberta={!!fechar}>
              <Form acao={mudarEtapa.bind(null, n.id)} fecharAoSalvar className="flex flex-col gap-4">
                <fieldset className="grid gap-2">
                  {ETAPAS.map((e) => (
                    <label key={e.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-linha px-4 py-3 has-[:checked]:border-acao has-[:checked]:bg-acao-suave">
                      <input type="radio" name="etapa" value={e.id} defaultChecked={e.id === (fechar ? "FECHADO" : n.etapa)} className="accent-[var(--acao)]" />
                      <span className="text-[15px] font-semibold">{e.nome}</span>
                    </label>
                  ))}
                </fieldset>
                <div className="grid grid-cols-2 gap-3">
                  <Campo rotulo={tr("Motivo (se descartar)")}>
                    <select key={n.motivoDescarte} name="motivo" defaultValue={n.motivoDescarte ?? ""} className="campo">
                      <option value="">—</option>
                      {MOTIVOS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nome}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo rotulo={tr("Valor (se fechado)")}>
                    <input name="valor" className="campo num" placeholder="R$" inputMode="decimal" defaultValue={valorVenda ? (valorVenda / 100).toFixed(2).replace(".", ",") : ""} />
                  </Campo>
                </div>
                <Enviar className="btn btn-acao btn-lg">{tr("Mover")}</Enviar>
              </Form>
            </Gaveta>
          </div>
        </div>
        <div className="ng-passo hachura h-ouro">
          <p>{proximo?.titulo ?? tr("Saiu da prospecção.")}</p>
          {proximo?.tipo === "link" && (
            <Link href={proximo.href!} className="btn btn-acao btn-sm">
              {proximo.botao}
            </Link>
          )}
          {proximo?.tipo === "previa" && (
            <Form acao={criarPrevia.bind(null, n.id)} className="contents">
              <Enviar className="btn btn-acao btn-sm" pendente={tr("Montando…")}>
                {proximo.botao}
              </Enviar>
            </Form>
          )}
          {proximo?.tipo === "cobrar" && (
            <Gaveta rotulo={proximo.botao} icone="cobrar" botao="btn btn-acao btn-sm" titulo={tr("Cobrar")}>
              {formCobrar}
            </Gaveta>
          )}
          {proximo?.tipo === "entregar" && (
            <form action={marcarEntregue.bind(null, proximo.cobrancaId!)}>
              <button className="btn btn-acao btn-sm">{proximo.botao}</button>
            </form>
          )}
          {produtos.length > 0 && (
            <Form acao={venderPara.bind(null, n.id)} className="ng-vende">
              <label htmlFor="ng-produto">{tr("Vendendo")}</label>
              <select key={n.produtoId} id="ng-produto" name="produtoId" defaultValue={n.produtoId ?? ""} className="campo">
                <option value="">{tr("Ainda não sei")}</option>
                {produtos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
              <Enviar className="btn btn-linha btn-sm">{tr("Trocar")}</Enviar>
            </Form>
          )}
        </div>
        {/* trilho das etapas */}
        <ol className="grid grid-cols-5 border-t border-linha" aria-label={tr("Etapas")}>
          {ETAPAS.filter((e) => e.id !== "DESCARTADO").map((e, i) => {
            const feita = n.etapa !== "DESCARTADO" && i <= etapaIdx;
            return (
              <li key={e.id} className={`relative px-3 py-3 text-center text-[14px] font-semibold ${feita ? "text-acao" : "text-tinta-2"}`}>
                <span className={`absolute inset-x-0 top-0 h-[3px] ${feita ? "bg-acao" : "bg-transparent"}`} />
                <span className="hidden sm:inline">{e.nome}</span>
                <span className="sm:hidden">{i + 1}</span>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          {/* conversa resumida */}
          <section className="caixa overflow-hidden">
            <header className="flex items-center justify-between gap-3 border-b border-linha folga-x py-3.5">
              <h2 className="text-[20px]">{tr("Conversa")}</h2>
              <Link href={`/conversas?n=${n.id}`} className="link text-[14px] font-semibold">
                {mensagens.length ? tr("Abrir ({0})", mensagens.length) : tr("Começar")}
              </Link>
            </header>
            <div className="flex flex-col gap-1.5 bg-rebaixo/40 folga-x py-4">
              {ultimas.length ? (
                ultimas.map((m) => (
                  <p key={m.id} className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[14px] ${m.tipo === "MENSAGEM_ENVIADA" ? "self-end rounded-br-md bg-acao text-acao-texto" : "self-start rounded-bl-md border border-linha bg-superficie"}`}>
                    {m.midia === "audio" ? `${m.transcricao ?? tr("Mensagem de voz")}` : m.texto}
                    {m.porIa && <span className="ml-1.5 text-[14px] font-medium">{tr("· IA")}</span>}
                  </p>
                ))
              ) : (
                <p className="py-4 text-center text-[14px] text-tinta-2">{tr("Nenhuma mensagem ainda.")}</p>
              )}
            </div>
          </section>

          {/* prévias */}
          <section>
            <h2 className="mb-3 text-[20px]">{tr("Páginas")}</h2>
            {n.previas.length ? (
              <ul className="escalonado grid gap-4 sm:grid-cols-2">
                {n.previas.map((p) => {
                  const link = p.linkPublico || `${base}/p/${p.slug}`;
                  const vencida = p.expiraEm < new Date();
                  return (
                    <li key={p.id} className="caixa overflow-hidden">
                      <div className="relative h-[150px] overflow-hidden border-b border-linha bg-white">
                        <iframe key={p.html ? `${p.id}${p.html.length}${p.html.slice(400, 1400)}` : p.id} src={`/p/${p.slug}`} title={tr("Prévia {0}", p.modelo.nome)} sandbox="" loading="lazy" tabIndex={-1} className="pointer-events-none absolute left-0 top-0 h-[600px] w-[1440px] origin-top-left scale-[0.25] border-0" />
                      </div>
                      <div className="p-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[14px] font-semibold">{tr(p.modelo.nome)}</p>
                          <span className={`selo ${p.status === "APROVADA" ? "selo-ok" : p.status === "ENVIADA" ? "selo-info" : p.status === "DESCARTADA" || vencida ? "selo-erro" : ""}`}>{vencida ? "vencida" : p.status.toLowerCase()}</span>
                        </div>
                        {p.linkPublico && (
                          <a href={p.linkPublico} target="_blank" rel="noreferrer" className="link mt-1 block truncate text-[14px]">
                            {p.linkPublico.replace(/^https:\/\//, "")} ↗
                          </a>
                        )}
                        <p className="mt-1 text-[14px] text-tinta-2">
                          {p.visitas} {p.visitas === 1 ? "visita" : "visitas"}
                          {p.vistaEm && tr(" · última {0}", quando(p.vistaEm))}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <a href={`/p/${p.slug}`} target="_blank" rel="noreferrer" className="btn btn-linha btn-sm">
                            <ExternalLink className="h-3.5 w-3.5" />{" "}{tr("Abrir")}
                          </a>
                          <Copiar texto={link} rotulo={tr("Copiar link")} />
                          {p.html && p.status === "RASCUNHO" && !p.visitas && !p.publicadaEm && (
                            <Form acao={gerarOutraMistura.bind(null, p.id)} className="contents">
                              <Enviar className="btn btn-linha btn-sm" pendente={tr("Misturando…")}>
                                <Shuffle className="h-3.5 w-3.5" />{" "}{tr("Gerar outra")}
                              </Enviar>
                            </Form>
                          )}
                          {pagesLigado && p.status !== "DESCARTADA" && !vencida && (
                            <Form acao={publicarPreviaNoPages.bind(null, p.id)} className="contents">
                              <Enviar className="btn btn-linha btn-sm" pendente={tr("Publicando…")}>
                                <Cloud className="h-3.5 w-3.5" /> {p.linkPublico ? tr("Atualizar no Cloudflare") : tr("Publicar no Cloudflare")}
                              </Enviar>
                            </Form>
                          )}
                          {p.status === "RASCUNHO" && (
                            <form action={statusPrevia.bind(null, p.id, "ENVIADA")}>
                              <button className="btn btn-fantasma btn-sm">{tr("Enviada")}</button>
                            </form>
                          )}
                          {p.status !== "DESCARTADA" && (
                            <form action={statusPrevia.bind(null, p.id, "DESCARTADA")}>
                              <button className="btn btn-fantasma btn-sm text-tinta-2">{tr("Descartar")}</button>
                            </form>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="caixa folga-x py-6 text-[14px] text-tinta-2">{tr("Nenhuma página ainda.")}</p>
            )}
          </section>

          {/* linha do tempo */}
          <section>
            <h2 className="mb-3 text-[20px]">{tr("Linha do tempo")}</h2>
            <div className="caixa folga">
              <Form acao={anotar.bind(null, n.id)} limparAoSalvar className="mb-5 flex gap-2">
                <input name="texto" className="campo" placeholder={tr("Anotar algo sobre este negócio")} />
                <Enviar className="btn btn-linha">{tr("Anotar")}</Enviar>
              </Form>
              <ol className="relative ml-1.5 border-l border-linha">
                {n.eventos.map((e) => (
                  <li key={e.id} className="relative pb-4 pl-6 last:pb-0">
                    <span className={`absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-superficie ${e.tipo === "PAGAMENTO" ? "bg-ok" : e.tipo === "RESPOSTA_RECEBIDA" ? "bg-acao" : "bg-linha-forte"}`} />
                    <p className="text-[14px] leading-snug">{e.texto}</p>
                    <p className="mt-0.5 text-[14px] text-tinta-2">
                      {e.agenteNome ?? AGENTES[e.agente] ?? e.agente} · {dataHora(e.criadoEm)}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <section className="caixa folga">
            <h2 className="mb-4 text-[20px]">{tr("Contato")}</h2>
            <ul className="flex flex-col gap-3.5 text-[14px]">
              <li className="flex items-start gap-3">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-tinta-2" />
                <span>
                  <span className="num block">{n.whatsapp ? numeroLegivel(n.whatsapp) : tr("Sem WhatsApp")}</span>
                  {n.semWhatsapp && <span className="text-[14px] text-erro">{tr("número sem WhatsApp")}</span>}
                  {n.telefone && n.telefone !== n.whatsapp && <span className="block text-[14px] text-tinta-2">{tr("Maps: {0}", n.telefone)}</span>}
                </span>
              </li>
              {n.endereco && (
                <li className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-tinta-2" />
                  {n.linkMaps ? (
                    <a href={n.linkMaps} target="_blank" rel="noreferrer" className="hover:underline">
                      {n.endereco}
                    </a>
                  ) : (
                    <span>{n.endereco}</span>
                  )}
                </li>
              )}
              <li className="flex items-start gap-3">
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-tinta-2" />
                {n.site ? (
                  <a href={n.site} target="_blank" rel="noreferrer" className="truncate hover:underline">
                    {n.site.replace(/^https?:\/\//, "")}
                  </a>
                ) : (
                  <span className="font-semibold text-ok">{vendendo?.tipo === "site" ? tr("Sem site: oportunidade") : tr("Sem site")}</span>
                )}
              </li>
              {n.instagram && (
                <li className="flex items-start gap-3">
                  <AtSign className="mt-0.5 h-4 w-4 shrink-0 text-tinta-2" />
                  <span>{n.instagram}</span>
                </li>
              )}
            </ul>
            {n.observacoes && <p className="mt-4 rounded-xl bg-rebaixo/60 px-3.5 py-3 text-[14px] text-tinta-2">{n.observacoes}</p>}
          </section>

          {n.cobrancas.length > 0 && (
            <section className="caixa overflow-hidden">
              <h2 className="border-b border-linha folga-x py-3.5 text-[20px]">{tr("Cobranças")}</h2>
              <ul className="divide-y divide-linha">
                {n.cobrancas.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 folga-x py-3 text-[14px]">
                    <span className="min-w-0 flex-1 truncate">{c.titulo}</span>
                    <span className="num">{dinheiro(c.valor, c.moeda)}</span>
                    <span className={`selo ${c.status === "PAGA" ? "selo-ok" : c.status === "CANCELADA" || c.status === "DEVOLVIDA" ? "selo-erro" : "selo-alerta"}`}>{c.status.toLowerCase()}</span>
                    <Copiar texto={`${base}/pagar/${c.token}`} rotulo={tr("Link")} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <Expansivel icone="usuario" titulo={tr("Editar dados")}>
            <Form acao={editarNegocio.bind(null, n.id)} fecharAoSalvar className="grid gap-3">
              <Campo rotulo={tr("Nome")}>
                <input name="nome" defaultValue={n.nome} className="campo" required />
              </Campo>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="WhatsApp">
                  <input name="whatsapp" defaultValue={n.whatsapp ?? ""} className="campo num" />
                </Campo>
                <Campo rotulo={tr("Cidade")}>
                  <CampoCidade valor={n.cidade ?? ""} />
                </Campo>
                <Campo rotulo={tr("Categoria")}>
                  <input name="categoria" defaultValue={n.categoria ?? ""} className="campo" />
                </Campo>
                <Campo rotulo="Instagram">
                  <input name="instagram" defaultValue={n.instagram ?? ""} className="campo" />
                </Campo>
              </div>
              <Campo rotulo={tr("Endereço")}>
                <input name="endereco" defaultValue={n.endereco ?? ""} className="campo" />
              </Campo>
              <Campo rotulo={tr("Site")}>
                <input name="site" defaultValue={n.site ?? ""} className="campo" />
              </Campo>
              <Campo rotulo={tr("Observações")}>
                <textarea name="observacoes" defaultValue={n.observacoes ?? ""} rows={3} className="campo" />
              </Campo>
              <div>
                <Enviar>{tr("Salvar")}</Enviar>
              </div>
            </Form>
          </Expansivel>

          <Expansivel icone="escudo" titulo={tr("Zona de perigo")} acao={tr("Abrir")}>
            <form action={apagarNegocio.bind(null, n.id)}>
              <Confirmar texto={tr("Apagar de vez? Clique de novo")}>{tr("Apagar negócio")}</Confirmar>
            </form>
          </Expansivel>
          <p className="text-[14px] text-tinta-2">
            {tr("Origem: {0} · criado {1}", n.origem, dataHora(n.criadoEm))}
          </p>
        </div>
      </div>
    </>
  );
}
