"use client";

import { tr } from "@/lib/i18n";
import { ArrowUp, Check, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";

import { decidirAcao, limparConversaIa, perguntarIa, treinar } from "@/acoes/ia";
import { Confirmar, Enviar, Form, type Resultado } from "@/components/cliente";
import { Mascote } from "@/components/mascote";

type Ensinar = (antes: Resultado, f: FormData) => Promise<Resultado>;
export type Fala = { id: string; minha: boolean; texto: string; acao: { titulo: string; texto: string | null; negocioId: string | null; estado: string; resultado: string | null } | null };

const comecosDaConversa = () => [tr("Quem eu chamo primeiro hoje?"), tr("Quem respondeu e está esperando?"), tr("Escreve um rascunho para o lead mais quente"), tr("O que está travando minhas vendas?")];

/** Caixa de escrever: Enter manda, Shift+Enter quebra a linha. */
function Caixa({ mandar, ocupado, dica, inicial = "" }: { mandar: (t: string) => void; ocupado: boolean; dica: string; inicial?: string }) {
  const [t, setT] = useState(inicial);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setT(inicial), [inicial]);
  useLayoutEffect(() => {
    const a = area.current;
    if (!a) return;
    a.style.height = "0px";
    a.style.height = `${Math.min(180, a.scrollHeight)}px`;
  }, [t]);
  const ir = () => {
    if (!t.trim() || ocupado) return;
    mandar(t.trim());
    setT("");
  };
  return (
    <form
      className="ia-caixa"
      onSubmit={(e) => {
        e.preventDefault();
        ir();
      }}
    >
      <textarea
        ref={area}
        rows={1}
        value={t}
        maxLength={2000}
        aria-label={dica}
        placeholder={dica}
        onChange={(e) => setT(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            ir();
          }
        }}
      />
      <button type="submit" disabled={!t.trim() || ocupado} aria-label={tr("Enviar")}>
        <ArrowUp size={19} aria-hidden />
      </button>
    </form>
  );
}

const Pensando = ({ texto }: { texto: string }) => (
  <div className="ia-fala" role="status">
    <Mascote tamanho={44} estado="thinking" vivo />
    <p className="ia-pensa">{texto}</p>
  </div>
);

export function ConversaIa({ falas }: { falas: Fala[] }) {
  const [ocupado, iniciar] = useTransition();
  const [indo, setIndo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [volta, setVolta] = useState("");
  const fim = useRef<HTMLDivElement>(null);
  const antes = useRef(falas.length);
  // Reabriu com histórico: começa pelo fim, onde a conversa parou.
  useEffect(() => {
    if (antes.current > 4) fim.current?.scrollIntoView({ block: "end" });
  }, []);
  useEffect(() => {
    if (indo || falas.length !== antes.current) fim.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    antes.current = falas.length;
  }, [falas.length, indo]);

  const mandar = (t: string) => {
    setErro(null);
    setVolta("");
    setIndo(t);
    iniciar(async () => {
      const r = await perguntarIa(t).catch(() => ({ ok: false, mensagem: tr("Sem resposta do sistema. Tente de novo.") }));
      if (!r.ok) {
        setErro(r.mensagem ?? tr("Não deu certo."));
        setVolta(t);
      }
      setIndo(null);
    });
  };
  const vazia = !falas.length && !indo;

  return (
    <div className="ia-conversa">
      {vazia ? (
        <div className="ia-comeco">
          <Mascote tamanho={132} humor="happy" />
          <div>
            {comecosDaConversa().map((c) => (
              <button key={c} type="button" onClick={() => mandar(c)}>
                {c}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="ia-falas">
          {falas.map((f, i) => (
            <div key={f.id} className={`ia-fala ${f.minha ? "is-minha" : ""}`}>
              {!f.minha && (falas[i - 1]?.minha ?? true) && <Mascote tamanho={44} />}
              <p>{f.texto}</p>
              {f.acao && <Proposta id={f.id} acao={f.acao} />}
            </div>
          ))}
          {indo && (
            <>
              <div className="ia-fala is-minha">
                <p>{indo}</p>
              </div>
              <Pensando texto={tr("Olhando a esteira")} />
            </>
          )}
          {falas.length > 0 && !indo && (
            <form action={limparConversaIa} className="ia-limpar">
              <Confirmar className="" texto={tr("Clique de novo para apagar a conversa")}>
                {tr("Começar outra conversa")}
              </Confirmar>
            </form>
          )}
          <div ref={fim} className="ia-fim" />
        </div>
      )}
      <div className="ia-pe">
        {erro && (
          <p role="alert" className="ia-erro">
            {erro}
          </p>
        )}
        <Caixa mandar={mandar} ocupado={ocupado} inicial={volta} dica={tr("Pergunte ou peça")} />
      </div>
    </div>
  );
}

function Proposta({ id, acao }: { id: string; acao: NonNullable<Fala["acao"]> }) {
  const [indo, iniciar] = useTransition();
  const aberta = acao.estado === "PENDENTE";
  const decidir = (sim: boolean) => iniciar(async () => void (await decidirAcao(id, sim)));
  return (
    <div className={`ia-proposta is-${acao.estado.toLowerCase()}`}>
      <strong>{acao.titulo}</strong>
      {acao.texto && <q>{acao.texto}</q>}
      {aberta ? (
        <span>
          <button type="button" className="btn btn-acao btn-sm" disabled={indo} onClick={() => decidir(true)}>
            <Check size={15} aria-hidden /> {indo ? tr("Fazendo…") : tr("Pode fazer")}
          </button>
          <button type="button" className="btn btn-linha btn-sm" disabled={indo} onClick={() => decidir(false)}>
            <X size={15} aria-hidden />{" "}{tr("Não")}
          </button>
        </span>
      ) : (
        <small>
          {acao.estado === "RECUSADA" ? tr("Você disse não.") : acao.estado === "FALHOU" ? tr("Não deu: {0}", acao.resultado) : acao.estado === "RODANDO" ? tr("Parou no meio. Confira antes de repetir.") : acao.resultado}
          {acao.estado === "FEITA" && acao.negocioId && (
            <Link href={`/conversas?n=${acao.negocioId}`} className="link">
              {tr("Abrir conversa")}
            </Link>
          )}
        </small>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ treino

type Troca = { de: "lead" | "nos"; texto: string; acao?: string; aprendida?: boolean };
const provocacoes = () => [tr("Quanto custa?"), tr("Tá caro, hein"), tr("Como você conseguiu meu número?"), tr("Já tenho quem faz isso"), tr("Me manda mais informações"), tr("Vou pensar")];

export function Treino({ negocios, ensinar }: { negocios: { id: string; nome: string }[]; ensinar: Ensinar }) {
  const [trocas, setTrocas] = useState<Troca[]>([]);
  const [quem, setQuem] = useState("");
  const [corrigindo, setCorrigindo] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  /** O texto que está sendo corrigido, para trocar o balão depois de salvar. */
  const corrigida = useRef("");
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (trocas.length) fim.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [trocas.length]);

  const responder = (base: Troca[]) => {
    setErro(null);
    setCorrigindo(null);
    setTrocas(base);
    iniciar(async () => {
      const r = await treinar(base.filter((t) => t.texto && (!t.acao || t.acao === "responder")).map(({ de, texto }) => ({ de, texto })), quem || null).catch(() => ({ ok: false, mensagem: tr("Sem resposta do sistema. Tente de novo."), dados: undefined }));
      if (!r.ok) return setErro(r.mensagem ?? tr("Não deu certo."));
      const d = r.dados as { acao: string; texto: string };
      setTrocas((t) => [...t, { de: "nos", texto: d.texto, acao: d.acao }]);
    });
  };
  /** A última coisa que o "cliente" disse antes da resposta i. */
  const disse = (i: number) => trocas.slice(0, i).findLast((t) => t.de === "lead")?.texto ?? "";

  return (
    <div className="ia-conversa">
      <div className="ia-quem">
        <label>
          {tr("Você é")}
          <select
            value={quem}
            onChange={(e) => {
              setQuem(e.target.value);
              setTrocas([]);
              setErro(null);
            }}
          >
            <option value="">{tr("um cliente qualquer")}</option>
            {negocios.map((n) => (
              <option key={n.id} value={n.id}>
                {n.nome}
              </option>
            ))}
          </select>
        </label>
        {trocas.length > 0 && (
          <button type="button" onClick={() => setTrocas([])} disabled={ocupado}>
            <RotateCcw size={14} aria-hidden />{" "}{tr("Recomeçar")}
          </button>
        )}
      </div>

      <div className="ia-falas">
        {trocas.map((t, i) => (
          <div key={i} className={`ia-fala ${t.de === "lead" ? "is-minha" : ""}`}>
            {t.de === "nos" && <Mascote tamanho={44} />}
            {t.acao && t.acao !== "responder" ? (
              <p className="ia-calada">
                {t.acao === "humano" ? tr("Aqui ela para e chama você.") : tr("Aqui ela não responde.")} {t.texto}
              </p>
            ) : (
              <p>{t.texto}</p>
            )}
            {t.de === "nos" &&
              (t.aprendida ? (
                <small className="ia-aprendeu">
                  <Check size={14} aria-hidden />{" "}{tr("Aprendido, já vale nas conversas de verdade")}
                </small>
              ) : corrigindo === i ? (
                <Form
                  acao={ensinar}
                  className="ia-corrige"
                  depois={(r) => {
                    if (!r?.ok) return;
                    setCorrigindo(null);
                    setTrocas((x) => x.map((y, k) => (k === i ? { ...y, aprendida: true, acao: tr("responder"), texto: corrigida.current } : y)));
                  }}
                >
                  <input type="hidden" name="tipo" value="EXEMPLO" />
                  <input type="hidden" name="origem" value="treino" />
                  <input type="hidden" name="contexto" value={disse(i)} />
                  <textarea name="texto" rows={3} maxLength={600} autoFocus className="campo" defaultValue={t.acao === "responder" ? t.texto : ""} aria-label={tr("Como você responderia")} placeholder={tr("Como você responderia")} onChange={(e) => (corrigida.current = e.target.value)} onFocus={(e) => (corrigida.current = e.target.value)} />
                  <span>
                    <Enviar className="btn btn-acao btn-sm">{tr("Aprender assim")}</Enviar>
                    <button type="button" className="btn btn-linha btn-sm" onClick={() => setCorrigindo(null)}>
                      {tr("Deixar como está")}
                    </button>
                  </span>
                </Form>
              ) : (
                <button type="button" className="ia-eu" onClick={() => setCorrigindo(i)}>
                  {tr("Eu responderia diferente")}
                </button>
              ))}
          </div>
        ))}
        {ocupado && <Pensando texto={tr("Pensando na resposta")} />}
        <div ref={fim} className="ia-fim" />
      </div>

      <div className="ia-pe">
        {erro && (
          <p role="alert" className="ia-erro">
            {erro}{" "}
            <button type="button" className="underline underline-offset-2" onClick={() => responder(trocas)}>
              {tr("Tentar de novo")}
            </button>
          </p>
        )}
        {!ocupado && !erro && (
          <div className="ia-provoca" aria-label={tr("Frases difíceis de cliente")}>
            {provocacoes().filter((p) => !trocas.some((t) => t.texto === p)).map((p) => (
              <button key={p} type="button" onClick={() => responder([...trocas, { de: "lead", texto: p }])}>
                {p}
              </button>
            ))}
          </div>
        )}
        <Caixa mandar={(texto) => responder([...trocas, { de: "lead", texto }])} ocupado={ocupado} dica={tr("Escreva como se fosse o cliente")} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ memória

const TIPOS = [
  { id: "REGRA", get nome() { return tr("Regra"); }, get dica() { return tr("Nunca falo o preço antes de saber o que a pessoa precisa"); } },
  { id: "FATO", get nome() { return tr("Fato"); }, get dica() { return tr("Entrego em 7 dias e aceito Pix ou cartão"); } },
  { id: "EXEMPLO", get nome() { return tr("Resposta minha"); }, get dica() { return tr("O que você responderia"); } },
] as const;

export function FormMemoria({ ensinar }: { ensinar: Ensinar }) {
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]["id"]>("REGRA");
  const t = TIPOS.find((x) => x.id === tipo)!;
  return (
    <Form acao={ensinar} limparAoSalvar className="ia-ensina">
      <fieldset>
        <legend className="sr-only">{tr("O que você vai ensinar")}</legend>
        {TIPOS.map((x) => (
          <label key={x.id}>
            <input type="radio" name="tipo" value={x.id} checked={tipo === x.id} onChange={() => setTipo(x.id)} />
            {x.nome}
          </label>
        ))}
      </fieldset>
      {tipo === "EXEMPLO" && <input name="contexto" maxLength={300} required className="campo" placeholder={tr("O que o cliente diz. Ex.: tá caro")} aria-label={tr("O que o cliente diz")} />}
      <div>
        <input name="texto" maxLength={600} required minLength={3} className="campo" placeholder={t.dica} aria-label={t.nome} />
        <Enviar className="btn btn-acao">{tr("Ensinar")}</Enviar>
      </div>
    </Form>
  );
}
