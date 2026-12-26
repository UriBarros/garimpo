import { dinheiro, tr } from "@/lib/i18n";
import { CampoCidade } from "@/components/campo-cidade";
import Link from "next/link";

import { novoNegocio } from "@/acoes/operacao";
import { Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Quadro, type Cartao } from "@/components/quadro";
import { Cabecalho, Campo, quando, Vazio } from "@/components/ui";
import { contem, db } from "@/lib/db";
import { NOME_MOTIVO, type Motivo } from "@/lib/etapas";
import { interessePorNegocio } from "@/lib/interesse";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Esteira"); } };

export default async function Esteira({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await exigirUsuario();
  const { q } = await searchParams;
  const negocios = await db.negocio.findMany({
    where: q ? { OR: [{ nome: contem(q) }, { cidade: contem(q) }, { categoria: contem(q) }] } : {},
    orderBy: [{ etapaEm: "desc" }],
    take: 600,
    select: {
      id: true,
      nome: true,
      cidade: true,
      etapa: true,
      etapaEm: true,
      criadoEm: true,
      valorFechado: true,
      moedaFechada: true,
      motivoDescarte: true,
      semWhatsapp: true,
      conversaPausada: true,
      whatsapp: true,
      eventos: { orderBy: { criadoEm: "desc" }, take: 1, where: { tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA", "NOTA"] } }, select: { texto: true } },
    },
  });
  const interesses = await interessePorNegocio();
  // Quem mostrou mais interesse sobe na coluna, enquanto ainda há o que vender.
  const calor = (n: (typeof negocios)[number]) => (n.etapa === "FECHADO" || n.etapa === "DESCARTADO" ? 0 : (interesses.get(n.id)?.nivel ?? 0));
  negocios.sort((a, b) => calor(b) - calor(a));
  const cartoes: Cartao[] = negocios.map((n) => ({
    id: n.id,
    nome: n.nome,
    cidade: n.cidade,
    etapa: n.etapa,
    ultimo: n.eventos[0]?.texto ?? null,
    quando: quando(n.etapaEm ?? n.criadoEm),
    interesse: calor(n) ? interesses.get(n.id)! : null,
    valor: n.valorFechado ? dinheiro(n.valorFechado, n.moedaFechada ?? "BRL") : null,
    alerta: n.etapa === "DESCARTADO" ? (NOME_MOTIVO[n.motivoDescarte as Motivo] ?? null) : !n.whatsapp ? tr("Sem WhatsApp cadastrado") : n.semWhatsapp ? tr("Número sem WhatsApp") : n.conversaPausada ? tr("Conversa parada") : null,
  }));
  const andando = negocios.filter((n) => n.etapa !== "FECHADO" && n.etapa !== "DESCARTADO").length;
  return (
    <>
      <Cabecalho
        titulo={q ? `${cartoes.length} ${cartoes.length === 1 ? tr("achado") : tr("achados")}` : andando ? `${andando} ${andando === 1 ? tr("negócio andando") : tr("negócios andando")}` : tr("Bora encher a esteira")}
        acoes={
          <>
            <form className="relative flex">
              <Icone nome="busca" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tinta-3" />
              <input name="q" aria-label={tr("Buscar na esteira")} defaultValue={q} placeholder={tr("Buscar nome ou cidade")} className="campo h-[38px] w-[220px] pl-9" />
            </form>
            <Gaveta rotulo={tr("Cadastrar")} botao="btn btn-linha" titulo={tr("Cadastrar negócio")}>
              <Form acao={novoNegocio} className="flex flex-col gap-4">
                <Campo rotulo={tr("Nome do negócio")}>
                  <input name="nome" className="campo" required />
                </Campo>
                <Campo rotulo="WhatsApp" dica={tr("DDD + número. De outro país, com + e o código do país.")}>
                  <input name="whatsapp" className="campo num" inputMode="tel" />
                </Campo>
                <div className="grid grid-cols-2 gap-3">
                  <Campo rotulo={tr("Cidade")}>
                    <CampoCidade />
                  </Campo>
                  <Campo rotulo={tr("Categoria")}>
                    <input name="categoria" className="campo" />
                  </Campo>
                </div>
                <Campo rotulo={tr("Site")}>
                  <input name="site" className="campo" placeholder="https://" />
                </Campo>
                <Campo rotulo="Instagram">
                  <input name="instagram" className="campo" placeholder="@" />
                </Campo>
                <Campo rotulo={tr("Endereço")}>
                  <input name="endereco" className="campo" />
                </Campo>
                <Campo rotulo={tr("Observações")}>
                  <textarea name="observacoes" rows={3} className="campo" />
                </Campo>
                <Enviar className="btn btn-acao btn-lg">{tr("Cadastrar")}</Enviar>
              </Form>
            </Gaveta>
            <Link href="/rastro" className="btn btn-acao">
              <Icone nome="rastro" />{" "}{tr("Buscar no Maps")}
            </Link>
          </>
        }
      />
      {cartoes.length ? <Quadro cartoes={cartoes} /> : <Vazio icone="esteira" titulo={q ? tr("Nada com esse nome.") : tr("A esteira está vazia.")} acao={<Link href="/rastro" className="btn btn-acao btn-sm">{tr("Abrir o Rastro")}</Link>} />}
    </>
  );
}
