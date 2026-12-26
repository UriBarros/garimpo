import { relogio, somaPorMoeda, tr } from "@/lib/i18n";
import Link from "next/link";

import { decidirRascunho } from "@/acoes/conversas";
import { viDevolucao } from "@/acoes/operacao";
import { marcarEntregue } from "@/acoes/produtos";
import { Enviar, Form } from "@/components/cliente";
import { Foguinho } from "@/components/foguinho";
import { Mascote } from "@/components/mascote";
import { rotuloMidia } from "@/components/whatsapp";
import { Avatar, Cabecalho, Faixa, quando } from "@/components/ui";
import { resumoIntegracoes } from "@/lib/config";
import { db } from "@/lib/db";
import { AGENTES, ETAPAS } from "@/lib/etapas";
import { oQueFazerHoje, type GrupoHoje } from "@/lib/hoje";
import { numerosDaSemana } from "@/lib/negocios";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Hoje"); } };

const GRUPOS: Record<GrupoHoje["id"], { nome: string; botao: string }> = {
  responder: { get nome() { return tr("Esperam sua resposta"); }, get botao() { return tr("Responder"); } },
  perdidas: { get nome() { return tr("Ligaram e você não atendeu"); }, get botao() { return tr("Retornar"); } },
  devolvidas: { get nome() { return tr("Dinheiro devolvido"); }, get botao() { return tr("Já vi"); } },
  entregar: { get nome() { return tr("Pagaram, falta entregar"); }, get botao() { return tr("Entreguei"); } },
  quentes: { get nome() { return tr("Olharam a página"); }, get botao() { return tr("Chamar"); } },
  aprovar: { get nome() { return tr("Prontas para enviar"); }, get botao() { return tr("Enviar"); } },
  retomar: { get nome() { return tr("Sumiram"); }, get botao() { return tr("Retomar"); } },
};
const LIGAR = { get checkout() { return tr("Checkout"); }, whatsapp: "WhatsApp", rastro: "Rastro", email: "E-mail" } as const;
const FUNIL = ETAPAS.filter((e) => e.id !== "DESCARTADO");
const SEMANA = 7 * 86_400_000;

function saudacao() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: relogio() }).format(new Date()));
  return h < 12 ? tr("Bom dia") : h < 18 ? tr("Boa tarde") : tr("Boa noite");
}

/** A tela de abertura: o funil inteiro, o que pede você agora e a semana. */
export default async function Hoje() {
  const eu = await exigirUsuario();
  const desde = new Date(Date.now() - SEMANA);
  const [h, semana, conexoes, porEtapa, rostos, aReceber, abriram, feed] = await Promise.all([
    oQueFazerHoje(),
    numerosDaSemana(),
    resumoIntegracoes(),
    db.negocio.groupBy({ by: ["etapa"], _count: { _all: true } }),
    Promise.all(FUNIL.map((e) => db.negocio.findMany({ where: { etapa: e.id }, orderBy: { etapaEm: "desc" }, take: 4, select: { id: true, nome: true } }))),
    db.cobranca.groupBy({ by: ["moeda"], where: { status: { in: ["ABERTA", "PENDENTE"] }, expiraEm: { gt: new Date() } }, _sum: { valor: true } }),
    db.eventoPrevia.count({ where: { tipo: "ABRIU", criadoEm: { gte: desde } } }),
    db.evento.findMany({ orderBy: { criadoEm: "desc" }, take: 6, include: { negocio: { select: { id: true, nome: true } } } }),
  ]);
  const conta = new Map(porEtapa.map((e) => [e.etapa, e._count._all]));
  const nome = eu.nome.split(" ")[0].toLowerCase().replace(/^./, (c) => c.toUpperCase());
  const falta = (Object.keys(LIGAR) as (keyof typeof LIGAR)[]).find((g) => !conexoes[g]?.ativo);
  const avisos = [
    falta && { href: `/conexoes?g=${falta}`, texto: tr("Ligar {0}", LIGAR[falta]) },
    h.pilotoParado && { href: "/piloto", texto: tr("O piloto se desligou sozinho") },
    h.cobrancas > 0 && { href: "/cobrancas", texto: tr("{0} {1} em até 2 dias", h.cobrancas, h.cobrancas === 1 ? tr("cobrança vence") : tr("cobranças vencem")) },
    h.sugeridas > 0 && { href: "/ia?aba=memoria", texto: tr("Sua IA quer aprender {0} {1}", h.sugeridas, h.sugeridas === 1 ? tr("correção") : tr("correções")) },
  ].filter((x) => !!x);
  const numeros = [
    { nome: tr("Abriram a página na semana"), valor: abriram, href: "/previas" },
    { nome: tr("Responderam na semana"), valor: semana.atual.responderam, href: "/conversas" },
    { nome: tr("A receber"), valor: somaPorMoeda(aReceber.map((c) => ({ moeda: c.moeda, valor: c._sum.valor ?? 0 }))), href: "/cobrancas" },
    { nome: tr("Fechado na semana"), valor: somaPorMoeda(semana.atual.receitas), href: "/cobrancas" },
  ];
  return (
    <div className="hj">
      <Cabecalho
        titulo={`${saudacao()}, ${nome}`}
        acoes={
          avisos.length > 0 &&
          avisos.map((a) => (
            <Link key={a.href} href={a.href} className="btn btn-linha">
              {a.texto}
            </Link>
          ))
        }
      />

      <ol className="pl-veio is-funil" aria-label={tr("Funil")}>
        {FUNIL.map((e, i) => (
          <li key={e.id}>
            <Link href="/esteira">
              <strong>{conta.get(e.id) ?? 0}</strong>
              <span>{e.nome}</span>
            </Link>
            <div className="hj-rostos">
              {rostos[i].map((r) => (
                <Link key={r.id} href={`/negocios/${r.id}`} title={r.nome} aria-label={r.nome}>
                  <Avatar nome={r.nome} tamanho={30} />
                </Link>
              ))}
            </div>
          </li>
        ))}
      </ol>

      {!h.total && (
        <div className="hj-vazio">
          <Mascote tamanho={120} humor="happy" />
          <span>
            <Link href="/rastro" className="btn btn-acao btn-lg">
              {tr("Buscar negócios")}
            </Link>
            <Link href="/piloto" className="btn btn-linha btn-lg">
              {tr("Ligar o piloto")}
            </Link>
          </span>
        </div>
      )}
      {h.grupos.map((g) => (
        <section key={g.id} className={`hj-grupo hachura is-${g.id}`}>
          <header>
            <strong>{g.total}</strong>
            <h3>{GRUPOS[g.id].nome}</h3>
          </header>
          <ul>
            {g.itens.map((i) => (
              <li key={i.cobrancaId ?? i.href ?? i.id}>
                <Avatar nome={i.nome} tamanho={40} />
                <div className="hj-quem">
                  <p>
                    {i.id ? <Link href={`/negocios/${i.id}`}>{i.nome}</Link> : <b>{i.nome}</b>}
                    <small>{[i.cidade, g.id === "quentes" ? null : quando(i.em)].filter(Boolean).join(" · ")}</small>
                  </p>
                  {i.rascunhoId ? (
                    <Form acao={decidirRascunho.bind(null, i.rascunhoId, "enviar")} className="hj-rascunho">
                      <textarea name="texto" defaultValue={i.texto} rows={3} maxLength={4000} className="campo" aria-label={tr("Mensagem para {0}", i.nome)} />
                      <Enviar className="btn btn-acao btn-sm" pendente={tr("Enviando…")}>
                        {tr("Enviar")}
                      </Enviar>
                    </Form>
                  ) : i.nivel ? (
                    <Foguinho interesse={{ nivel: i.nivel, rotulo: i.texto }} />
                  ) : (
                    <p className="hj-fala">{g.id === "retomar" ? tr("Você: ") : ""}{rotuloMidia(i.texto)?.nome ?? i.texto}</p>
                  )}
                </div>
                {i.cobrancaId ? (
                  <form action={(g.id === "devolvidas" ? viDevolucao : marcarEntregue).bind(null, i.cobrancaId)}>
                    <button className="btn btn-acao btn-sm">{GRUPOS[g.id].botao}</button>
                  </form>
                ) : i.rascunhoId ? (
                  <Form acao={decidirRascunho.bind(null, i.rascunhoId, "descartar")}>
                    <Enviar className="btn btn-fantasma btn-sm">{tr("Descartar")}</Enviar>
                  </Form>
                ) : (
                  <Link href={i.href ?? `/conversas?n=${i.id}`} className={`btn btn-sm ${g.id === "responder" ? "btn-acao" : "btn-linha"}`}>
                    {GRUPOS[g.id].botao}
                  </Link>
                )}
              </li>
            ))}
          </ul>
          {g.total > g.itens.length && <p className="hj-mais">{tr("e mais {0}", g.total - g.itens.length)}</p>}
        </section>
      ))}

      <Faixa itens={numeros} />

      {feed.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-4 text-center text-[28px] font-medium tracking-[-0.035em]">{tr("Acontecendo")}</h2>
          <ol className="caixa divide-y divide-linha">
            {feed.map((e) => (
              <li key={e.id}>
                <Link href={`/negocios/${e.negocio.id}`} className="flex items-center gap-4 folga-x py-3.5 hover:bg-rebaixo/50">
                  <Avatar nome={e.negocio.nome} tamanho={36} />
                  <span className="min-w-0 flex-1 truncate text-[15px]">
                    <b className="font-semibold">{e.negocio.nome}</b> <span className="text-tinta-2">{e.texto}</span>
                  </span>
                  <span className="max-w-[45%] shrink-0 truncate text-right text-[14px] text-tinta-2">
                    {e.agenteNome ?? AGENTES[e.agente] ?? e.agente} · {quando(e.criadoEm)}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
