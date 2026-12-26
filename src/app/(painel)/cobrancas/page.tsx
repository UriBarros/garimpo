import { dinheiro, dinheiroNoCampo, somaPorMoeda, tr } from "@/lib/i18n";
import Link from "next/link";

import { cancelarCobranca, marcarDevolvida, marcarPaga, novaCobranca } from "@/acoes/operacao";
import { marcarEntregue } from "@/acoes/produtos";
import { CamposCobranca } from "@/components/produto";
import { listarProdutos } from "@/lib/produtos";
import { Confirmar, Copiar, Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Avatar, Cabecalho, Campo, Faixa, quando, Vazio } from "@/components/ui";
import { ativo, enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Cobranças"); } };

const NOME_PROVEDOR: Record<string, string> = { get mercadopago() { return tr("Mercado Pago"); }, stripe: "Stripe", asaas: "Asaas", get pix_manual() { return tr("Pix direto"); } };
const STATUS: Record<string, { nome: string; cor: string }> = {
  ABERTA: { get nome() { return tr("Aguardando"); }, cor: "selo-alerta" },
  PENDENTE: { get nome() { return tr("Processando"); }, cor: "selo-info" },
  PAGA: { get nome() { return tr("Paga"); }, cor: "selo-ok" },
  CANCELADA: { get nome() { return tr("Cancelada"); }, cor: "selo-erro" },
  DEVOLVIDA: { get nome() { return tr("Devolvida"); }, cor: "selo-erro" },
  EXPIRADA: { get nome() { return tr("Vencida"); }, cor: "selo-erro" },
};

export default async function Cobrancas() {
  await exigirUsuario();
  const [produtos, lista, checkout, base, pagas, abertas, total] = await Promise.all([
    listarProdutos(true),
    db.cobranca.findMany({ orderBy: { criadoEm: "desc" }, take: 100, include: { negocio: { select: { id: true, nome: true } } } }),
    ativo("checkout"),
    enderecoPublico(),
    db.cobranca.groupBy({ by: ["moeda"], where: { status: "PAGA" }, _sum: { valor: true }, _count: { _all: true } }),
    db.cobranca.groupBy({ by: ["moeda"], where: { status: { in: ["ABERTA", "PENDENTE"] }, expiraEm: { gt: new Date() } }, _sum: { valor: true }, _count: { _all: true } }),
    db.cobranca.count(),
  ]);
  const quantas = (xs: { _count: { _all: number } }[]) => xs.reduce((s, x) => s + x._count._all, 0);
  const soma = (xs: { moeda: string; _sum: { valor: number | null } }[]) => somaPorMoeda(xs.map((x) => ({ moeda: x.moeda, valor: x._sum.valor ?? 0 })));
  const conversao = total ? Math.round((quantas(pagas) / total) * 100) : 0;
  return (
    <>
      <Cabecalho
        titulo={quantas(abertas) ? tr("{0} a receber", soma(abertas)) : tr("Nada a receber")}
        acoes={
          checkout ? (
            <Gaveta rotulo={tr("Novo link")} titulo={tr("Novo link de pagamento")}>
              <Form acao={novaCobranca} fecharAoSalvar className="flex flex-col gap-4">
                <CamposCobranca produtos={produtos.map((p) => ({ id: p.id, nome: p.nome, preco: p.preco ? dinheiroNoCampo(p.preco) : "", moeda: p.moeda }))} />
                <Campo rotulo={tr("Nome do cliente")}>
                  <input name="nomeCliente" className="campo" />
                </Campo>
                <Campo rotulo={tr("E-mail do cliente")} dica={tr("O Pix do Mercado Pago pede e-mail; sem ele, a página pergunta.")}>
                  <input name="email" type="email" className="campo" />
                </Campo>
                <Campo rotulo={tr("Descrição")}>
                  <textarea name="descricao" rows={3} className="campo" />
                </Campo>
                <Enviar className="btn btn-acao btn-lg">{tr("Gerar link")}</Enviar>
              </Form>
            </Gaveta>
          ) : (
            <Link href="/conexoes?g=checkout" className="btn btn-acao">
              <Icone nome="conexoes" />{" "}{tr("Ligar checkout")}
            </Link>
          )
        }
      />

      {lista.length > 0 && (
        <Faixa
          itens={[
            { nome: tr("Recebido"), valor: soma(pagas) },
            { nome: quantas(pagas) === 1 ? tr("Pagamento") : tr("Pagamentos"), valor: quantas(pagas) },
            { nome: quantas(abertas) === 1 ? tr("Link no ar") : tr("Links no ar"), valor: quantas(abertas) },
            { nome: tr("Viram pagamento"), valor: `${conversao}%` },
          ]}
        />
      )}

      {lista.length ? (
        <ul className="caixa escalonado divide-y divide-linha">
          {lista.map((c) => {
            const vencida = (c.status === "ABERTA" || c.status === "PENDENTE") && c.expiraEm < new Date();
            const st = STATUS[vencida ? "EXPIRADA" : c.status] ?? { nome: c.status, cor: "" };
            const aberta = c.status === "ABERTA" || c.status === "PENDENTE";
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 folga-x py-4">
                <Avatar nome={c.nomeCliente ?? c.negocio?.nome ?? c.titulo} tamanho={40} />
                <div className="min-w-0 flex-1 basis-[calc(100%-60px)] sm:basis-0">
                  <p className="truncate text-[15px] font-semibold">{c.negocio ? <Link href={`/negocios/${c.negocio.id}`} className="hover:underline">{c.titulo}</Link> : c.titulo}</p>
                  <p className="truncate text-[14px] text-tinta-2">
                    {[c.nomeCliente, c.negocio?.nome, NOME_PROVEDOR[c.provedor], c.agenteNome && `por ${c.agenteNome}`, quando(c.criadoEm)].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className={`selo ${st.cor}`}>{st.nome}</span>
                <span className="num sm:w-[110px] sm:text-right text-[17px] font-medium">{dinheiro(c.valor, c.moeda)}</span>
                <div className="flex items-center gap-1.5">
                  {vencida && c.negocio ? (
                    <Link href={`/negocios/${c.negocio.id}?cobrar=1`} className="btn btn-linha btn-sm">
                      {tr("Cobrar de novo")}
                    </Link>
                  ) : (
                    <Copiar texto={`${base}/pagar/${c.token}`} rotulo={tr("Copiar link")} />
                  )}
                  {c.status === "PAGA" && c.produtoId && !c.entregueEm && (
                    <form action={marcarEntregue.bind(null, c.id)}>
                      <button className="btn btn-acao btn-sm">{tr("Entreguei")}</button>
                    </form>
                  )}
                  {c.status === "PAGA" && (
                    <form action={marcarDevolvida.bind(null, c.id)}>
                      <Confirmar className="btn btn-fantasma btn-sm text-tinta-2" texto={tr("Devolveu o dinheiro? Clique de novo")}>{tr("Devolvi")}</Confirmar>
                    </form>
                  )}
                  {aberta && (
                    <>
                      <form action={marcarPaga.bind(null, c.id)}>
                        <Confirmar className="btn btn-fantasma btn-sm" texto={tr("Recebeu mesmo? Clique de novo")}>{tr("Marcar paga")}</Confirmar>
                      </form>
                      <form action={cancelarCobranca.bind(null, c.id)}>
                        <Confirmar className="btn btn-fantasma btn-sm text-tinta-2" texto={tr("Cancelar? Clique de novo")}>{tr("Cancelar")}</Confirmar>
                      </form>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vazio icone="cobrancas" titulo={tr("Nenhuma cobrança ainda")} />
      )}
    </>
  );
}
