import { tr } from "@/lib/i18n";
import Link from "next/link";

import { apagarMemoria, editarMemoria, ensinar, estadoMemoria } from "@/acoes/ia";
import { ConversaIa, FormMemoria, Treino, type Fala } from "@/components/sua-ia";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Interruptor } from "@/components/interruptor";
import { Abas, Cabecalho } from "@/components/ui";
import { db } from "@/lib/db";
import { NOME_ETAPA } from "@/lib/etapas";
import { lerAcao, type Acao } from "@/lib/ia/conselheiro";
import { memoriaQueCabe, TETO_MEMORIA } from "@/lib/ia/memoria";
import { iaLigada } from "@/lib/ia/modelo";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Sua IA"); } };

const ABAS = [
  { id: "conversar", get nome() { return tr("Conversar"); }, get titulo() { return tr("O que a gente faz agora?"); } },
  { id: "treinar", get nome() { return tr("Treinar"); }, get titulo() { return tr("Faça papel de cliente"); } },
  { id: "memoria", get nome() { return tr("Memória"); }, get titulo() { return tr("O que ela sabe"); } },
] as const;

const GRUPOS = [
  { tipo: "REGRA", get nome() { return tr("Regras"); }, icone: "escudo", get vazio() { return tr("Ex.: nunca dar desconto na primeira conversa."); } },
  { tipo: "FATO", get nome() { return tr("Fatos"); }, icone: "livro", get vazio() { return tr("Ex.: entrego em 7 dias e aceito Pix ou cartão."); } },
  { tipo: "EXEMPLO", get nome() { return tr("Respostas suas"); }, icone: "mensagem", get vazio() { return tr("Ex.: quando dizem que está caro, você responde assim."); } },
] as const;

function resumo(a: Acao, nomes: Map<string, string>) {
  if (a.tipo === "lembrar") return { titulo: tr("Guardar na memória"), texto: a.texto, negocioId: null };
  const nome = nomes.get(a.negocioId) ?? tr("negócio apagado");
  const base = { negocioId: a.negocioId };
  if (a.tipo === "mover") return { ...base, titulo: tr("Mover {0} para {1}", nome, NOME_ETAPA[a.etapa]), texto: null };
  if (a.tipo === "rascunho") return { ...base, titulo: tr("Deixar rascunho para {0}", nome), texto: a.texto };
  if (a.tipo === "nota") return { ...base, titulo: tr("Anotar em {0}", nome), texto: a.texto };
  return { ...base, titulo: tr("{0} a conversa de {1}", a.tipo === "parar" ? tr("Parar") : tr("Liberar"), nome), texto: null };
}

export default async function SuaIa({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  await exigirUsuario();
  const pedida = (await searchParams).aba;
  const [ligada, sugeridas] = await Promise.all([iaLigada(), db.memoriaIa.count({ where: { estado: "SUGERIDA" } })]);
  const aba = ABAS.find((a) => a.id === pedida) ?? ABAS[ligada ? 0 : 2];

  return (
    <div className="ia-tela">
      <Cabecalho titulo={aba.titulo} abas={<Abas itens={ABAS.map((a) => ({ href: `/ia?aba=${a.id}`, nome: a.nome, conta: a.id === "memoria" ? sugeridas : 0 }))} atual={`/ia?aba=${aba.id}`} rotulo={tr("Partes da sua IA")} />} />
      {aba.id !== "memoria" && !ligada ? (
        <div className="ia-sem">
          <p>{tr("Falta ligar uma IA.")}</p>
          <Link href="/conexoes?g=ia" className="btn btn-acao btn-lg">
            {tr("Ligar uma IA")}
          </Link>
          <Link href="/ia?aba=memoria" className="link text-[14px]">
            {tr("Já dá para ensinar sem ela")}
          </Link>
        </div>
      ) : aba.id === "conversar" ? (
        <Conversar />
      ) : aba.id === "treinar" ? (
        <Treinar />
      ) : (
        <Memoria />
      )}
    </div>
  );
}

async function Conversar() {
  const msgs = (await db.mensagemIa.findMany({ orderBy: { criadoEm: "desc" }, take: 80 })).reverse();
  const acoes = msgs.map((m) => lerAcao(m.acao));
  const ids = [...new Set(acoes.flatMap((a) => (a && "negocioId" in a ? [a.negocioId] : [])))];
  const nomes = new Map((ids.length ? await db.negocio.findMany({ where: { id: { in: ids } }, select: { id: true, nome: true } }) : []).map((n) => [n.id, n.nome]));
  const falas: Fala[] = msgs.map((m, i) => ({ id: m.id, minha: m.papel === "dono", texto: m.texto, acao: acoes[i] ? { ...resumo(acoes[i], nomes), estado: m.acaoEstado ?? tr("PENDENTE"), resultado: m.resultado } : null }));
  return <ConversaIa falas={falas} />;
}

async function Treinar() {
  const negocios = await db.negocio.findMany({ where: { etapa: { notIn: ["FECHADO", "DESCARTADO"] } }, orderBy: { atualizadoEm: "desc" }, take: 30, select: { id: true, nome: true } });
  return <Treino negocios={negocios} ensinar={ensinar} />;
}

async function Memoria() {
  const [todas, cabe] = await Promise.all([db.memoriaIa.findMany({ orderBy: { criadoEm: "desc" }, take: 300 }), memoriaQueCabe()]);
  const sugeridas = todas.filter((m) => m.estado === "SUGERIDA");
  const cheia = Math.min(100, Math.round((cabe.usado / TETO_MEMORIA) * 100));
  const fora = todas.filter((m) => m.estado === "ATIVA" && !cabe.dentro.has(m.id)).length;
  return (
    <div className="ia-memoria">
      <FormMemoria ensinar={ensinar} />

      {sugeridas.length > 0 && (
        <section className="ia-faixa is-nova" aria-label={tr("Para conferir")}>
          <h3>
            <Icone nome="brilho" className="h-[18px] w-[18px]" />{" "}{tr("Você corrigiu, ela quer aprender")}
          </h3>
          <ul>
            {sugeridas.map((m) => (
              <li key={m.id}>
                <div className="ia-par">
                  <p>{m.contexto}</p>
                  <p>{m.texto}</p>
                </div>
                <span className="flex gap-2">
                  <form action={estadoMemoria.bind(null, m.id, true)}>
                    <Enviar className="btn btn-acao btn-sm">{tr("Aprender")}</Enviar>
                  </form>
                  <form action={apagarMemoria.bind(null, m.id)}>
                    <Enviar className="btn btn-linha btn-sm">{tr("Ignorar")}</Enviar>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="ia-grupos">
        {GRUPOS.map((g) => {
          const itens = todas.filter((m) => m.tipo === g.tipo && m.estado !== "SUGERIDA");
          return (
            <section key={g.tipo}>
              <h3>
                <Icone nome={g.icone} className="h-[18px] w-[18px]" /> {g.nome}
                <small>{itens.length}</small>
              </h3>
              {itens.length ? (
                <ul>
                  {itens.map((m) => (
                    <li key={m.id} className={m.estado === "PAUSADA" ? "is-pausada" : ""}>
                      <Gaveta
                        rotulo={
                          <span className="ia-item">
                            {m.contexto && <em>{m.contexto}</em>}
                            {m.texto}
                          </span>
                        }
                        icone={null}
                        botao="ia-abre"
                        titulo={tr("Editar memória")}
                      >
                        <Form acao={editarMemoria.bind(null, m.id)} fecharAoSalvar className="flex flex-col gap-4">
                          <textarea name="texto" rows={5} maxLength={600} defaultValue={m.texto} className="campo" aria-label={tr("Texto da memória")} />
                          <Enviar className="btn btn-acao btn-lg">{tr("Salvar")}</Enviar>
                        </Form>
                        <form action={apagarMemoria.bind(null, m.id)} className="mt-4">
                          <Confirmar>{tr("Apagar")}</Confirmar>
                        </form>
                      </Gaveta>
                      <Interruptor ligado={m.estado === "ATIVA"} acao={estadoMemoria.bind(null, m.id, m.estado !== "ATIVA")} rotulo={tr("Usar: {0}", m.texto.slice(0, 60))} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{g.vazio}</p>
              )}
            </section>
          );
        })}
      </div>

      <div className="ia-cheia">
        <span role="meter" aria-valuenow={cheia} aria-valuemin={0} aria-valuemax={100} aria-label={tr("Memória usada")}>
          <i style={{ width: `${Math.max(cheia ? 3 : 0, cheia)}%` }} />
        </span>
        <p>{fora ? tr("Memória cheia: {0} {1} de fora. Desligue o que não usa mais.", fora, fora === 1 ? tr("item ficou") : tr("itens ficaram")) : tr("{0}% da memória usada em cada resposta", cheia)}</p>
      </div>
    </div>
  );
}
