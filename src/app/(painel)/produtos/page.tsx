import { dinheiroNoCampo, somaPorMoeda, tr } from "@/lib/i18n";
import Link from "next/link";

import { garimparPara, ligarProduto, salvarProduto, tirarProduto } from "@/acoes/produtos";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { IconeTipo } from "@/components/icone-tipo";
import { CamposProduto } from "@/components/produto";
import { Cabecalho } from "@/components/ui";
import { configGeral } from "@/lib/config";
import { db } from "@/lib/db";
import { nomeDoTipo } from "@/lib/oferta";
import { acabou, listarProdutos, numerosPorProduto, precoDe, produtoEmFoco, produtosEmUso, ramosDe, SLUG_VITRINE } from "@/lib/produtos";
import { garantirModelosProntos } from "@/lib/semente";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Produtos"); } };

export default async function Produtos() {
  await exigirUsuario();
  await garantirModelosProntos();
  const [produtos, foco, numeros, geral, emUso, modelos] = await Promise.all([listarProdutos(), produtoEmFoco(), numerosPorProduto(), configGeral(), produtosEmUso(), db.modelo.findMany({ where: { ativo: true, slug: { not: SLUG_VITRINE } }, orderBy: { nome: "asc" }, select: { id: true, nome: true } })]);
  const campos = { modelos, meuWhatsapp: geral.meuWhatsapp ?? "" };
  return (
    <div className="pd">
      <Cabecalho
        titulo={produtos.length ? tr("O que você vende") : tr("O que você quer vender?")}
        acoes={
        <Gaveta rotulo={tr("Novo produto")} icone="mais" botao="btn btn-acao btn-lg" titulo={tr("Novo produto")}>
          <Form acao={salvarProduto.bind(null, null)} fecharAoSalvar className="flex flex-col gap-4">
            <CamposProduto {...campos} />
            <Enviar className="btn btn-acao btn-lg">{tr("Salvar produto")}</Enviar>
          </Form>
        </Gaveta>
        }
      />
      <ul className="pd-grade">
        {produtos.map((p) => {
          const n = numeros.get(p.id) ?? { garimpo: 0, responderam: 0, vendidos: 0, receitas: [] };
          const emFoco = p.id === foco?.id;
          return (
            <li key={p.id} className={`pd-card hachura ${emFoco ? "is-foco" : ""} ${p.ativo ? "" : "is-off"}`}>
              <div className="pd-cara">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.foto ? <img src={p.foto} alt="" /> : <IconeTipo tipo={p.tipo} />}
                {emFoco && <b>{tr("Em foco")}</b>}
              </div>
              <div className="pd-corpo">
                <h3>{p.nome}</h3>
                <p>
                  {nomeDoTipo(p.tipo)}
                  {p.estoque !== null && <span className={acabou(p) ? "text-erro" : ""}>{acabou(p) ? tr("Acabou") : tr("{0} no estoque", p.estoque)}</span>}
                </p>
                <strong>{precoDe(p) || tr("A combinar")}</strong>
                <dl>
                  <div>
                    <dt>{tr("No garimpo")}</dt>
                    <dd>{n.garimpo}</dd>
                  </div>
                  <div>
                    <dt>{tr("Responderam")}</dt>
                    <dd>{n.responderam}</dd>
                  </div>
                  <div>
                    <dt>{tr("Vendidos")}</dt>
                    <dd>{n.vendidos}</dd>
                  </div>
                </dl>
                {n.receitas.length > 0 && <p className="text-ok">{tr("{0} recebidos", somaPorMoeda(n.receitas))}</p>}
                <div className="pd-acoes">
                  {emFoco ? (
                    <Link href={ramosDe(p)[0] ? `/rastro?termo=${encodeURIComponent(ramosDe(p)[0])}` : "/rastro"} className="btn btn-acao btn-sm">
                      {tr("Achar quem compra")}
                    </Link>
                  ) : (
                    p.ativo && (
                      <form action={garimparPara.bind(null, p.id)}>
                        <button className="btn btn-acao btn-sm">{tr("Pôr em foco")}</button>
                      </form>
                    )
                  )}
                  <Gaveta rotulo={tr("Editar")} icone={null} botao="btn btn-linha btn-sm" titulo={p.nome}>
                    <Form acao={salvarProduto.bind(null, p.id)} fecharAoSalvar className="flex flex-col gap-4">
                      <CamposProduto {...campos} p={{ nome: p.nome, tipo: p.tipo, descricao: p.descricao, publico: p.publico, preco: p.preco ? dinheiroNoCampo(p.preco) : "", moeda: p.moeda, mensal: p.mensal, ramos: p.ramos, semSite: p.semSite, link: p.link ?? "", foto: p.foto ?? "", modeloId: p.modeloId ?? "", estoque: p.estoque === null ? "" : String(p.estoque), posVenda: p.posVenda }} />
                      <Enviar className="btn btn-acao btn-lg">{tr("Salvar")}</Enviar>
                    </Form>
                    <div className="mt-6 flex gap-2 border-t border-linha pt-4">
                      <form action={ligarProduto.bind(null, p.id, !p.ativo)}>
                        <button className="btn btn-linha btn-sm">{p.ativo ? tr("Desligar") : tr("Ligar")}</button>
                      </form>
                      {!emUso.has(p.id) && (
                        <form action={tirarProduto.bind(null, p.id)}>
                          <Confirmar>{tr("Apagar")}</Confirmar>
                        </form>
                      )}
                    </div>
                  </Gaveta>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
