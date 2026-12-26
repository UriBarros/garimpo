"use client";

import { tr } from "@/lib/i18n";
import { Headphones, Mic, Paperclip, SendHorizontal, Sparkles, Square, Trash2, Volume2 } from "lucide-react";
import { useActionState, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { enviarGravacao, iaEscreveEManda, ouvirPrevia, sugerirComIa } from "@/acoes/conversas";
import { editarMensagem, mandarArquivo } from "@/acoes/mensagens";
import { tentar, type Resultado } from "@/components/cliente";
import { BarraSelecao, Junto, useViva } from "@/components/conversa-viva";
import { useDigitando } from "@/components/presenca";
import type { MsgTela } from "@/components/whatsapp";
import { mmss, Ondas, useGravador } from "@/components/gravador";

/** Rola a conversa até a última mensagem. */
export function RolarFim({ chave }: { chave: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ref.current?.scrollIntoView({ block: "end" });
  }, [chave]);
  return <div ref={ref} />;
}

type Modo = "escrever" | "ia";

/**
 * Caixa de mensagem com três jeitos de mandar:
 *  - Escrever: texto (ou, com "como voz" ligado, a Voz ligada fala o texto).
 *  - Microfone: grava a sua voz e manda como nota de voz.
 *  - Pedir para a IA: você diz o que quer ("confirma o preço e pede um horário"),
 *    a IA escreve no tom da conversa e já manda, em texto ou em voz.
 */
export function Escrever({
  acao,
  negocioId,
  conversaId,
  atalhos = [],
  inicial = "",
  cobrar,
  bloqueio,
  mensagens,
  temVoz = false,
  temIa = false,
}: {
  mensagens: MsgTela[];
  acao: (antes: Resultado, f: FormData) => Promise<Resultado>;
  negocioId?: string;
  conversaId?: string;
  /** Mensagens prontas com o que o sistema já sabe (link da página, link de pagamento). Só preenchem: quem manda é você. */
  atalhos?: { id: string; nome: string; texto: string }[];
  inicial?: string;
  /** Onde criar a cobrança, quando ainda não tem uma. */
  cobrar?: string;
  bloqueio?: string | null;
  temVoz?: boolean;
  temIa?: boolean;
}) {
  const podeIa = temIa && !!negocioId;
  const [modo, setModo] = useState<Modo>("escrever");
  const [rEscrever, enviar] = useActionState((a: Resultado, f: FormData) => tentar(acao(a, f)), null);
  const [rIa, pedirIa] = useActionState(async (a: Resultado, f: FormData) => (negocioId ? tentar(iaEscreveEManda(negocioId, a, f)) : null), null);
  const [texto, setTexto] = useState(inicial);
  const [forcar, setForcar] = useState(false);
  /** O que a IA sugeriu: se você mudar antes de mandar, ela aprende com a diferença. */
  const [sugerido, setSugerido] = useState("");
  const [comoVoz, setComoVoz] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ouvir, setOuvir] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  const g = useGravador();
  const r = modo === "ia" ? rIa : rEscrever;
  const v = useViva();
  const { citando, editando, arquivos, citar, editar, porArquivos } = v;
  const { digitou, enviou } = useDigitando(v.alvo, v.sabe.includes("digitar"), g.gravando);
  const escolher = useRef<HTMLInputElement>(null);
  const temArquivo = arquivos.length > 0;

  useEffect(() => {
    if (r?.ok) {
      enviou();
      setTexto("");
      setSugerido("");
      setForcar(false);
      setOuvir(null);
      citar(null);
      if (modo === "ia" && r.mensagem) setAviso({ ok: true, texto: r.mensagem });
      router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, router, modo]);
  // Editar traz o texto para a caixa; cancelar devolve ela vazia.
  const antes = useRef<string | null>(null);
  useEffect(() => {
    if (editando) {
      setModo("escrever");
      setTexto(editando.texto);
      antes.current = editando.id;
    } else if (antes.current) {
      antes.current = null;
      setTexto("");
    }
    if (editando || citando || temArquivo) area.current?.focus();
  }, [editando, citando, temArquivo]);
  useLayoutEffect(() => {
    const a = area.current;
    if (!a) return;
    a.style.height = "0px";
    a.style.height = `${Math.min(160, a.scrollHeight)}px`;
  }, [texto]);

  /** Edição e arquivos não passam pelo formulário: um troca a mensagem, o outro manda um por um, com a legenda no primeiro. */
  function mandarEspecial() {
    iniciar(async () => {
      setAviso(null);
      if (editando) {
        const res = await tentar(editarMensagem(editando.id, texto));
        if (!res?.ok) return setAviso({ ok: false, texto: res?.mensagem ?? tr("Não deu para editar.") });
        editar(null);
        return router.refresh();
      }
      for (const [i, arq] of arquivos.entries()) {
        const f = new FormData();
        f.append("arquivo", arq);
        if (i === 0) f.append("legenda", texto);
        if (i === 0 && citando) f.append("citar", citando.id);
        if (forcar) f.append("forcar", "1");
        const res = await tentar(mandarArquivo(negocioId ? { negocioId } : { conversaId: conversaId! }, f));
        if (!res?.ok) {
          // O que já saiu sai da fila; o resto espera você.
          porArquivos(arquivos.slice(i));
          if (i) setTexto("");
          router.refresh();
          return setAviso({ ok: false, texto: `${arq.name}: ${res?.mensagem ?? tr("não saiu.")}` });
        }
      }
      porArquivos([]);
      citar(null);
      setTexto("");
      setForcar(false);
      router.refresh();
    });
  }

  async function mandarGravacao() {
    const b = await g.parar();
    if (!b) return;
    const f = new FormData();
    f.append("gravacao", new File([b], `voz.${b.type.includes("ogg") ? "ogg" : b.type.includes("mp4") ? "m4a" : "webm"}`, { type: b.type }));
    if (citando) f.append("citar", citando.id);
    iniciar(async () => {
      setAviso(null);
      const res = await tentar(enviarGravacao({ negocioId, conversaId }, null, f));
      if (res?.ok) {
        citar(null);
        router.refresh();
      }
      else setAviso({ ok: false, texto: res?.mensagem ?? tr("O áudio não saiu.") });
    });
  }

  const erro = r && !r.ok ? r.mensagem : null;
  const vazio = !texto.trim() && !temArquivo;
  const especial = modo === "escrever" && (temArquivo || !!editando);

  if (v.selecao) return <BarraSelecao itens={mensagens} />;

  return (
    <div className="border-t border-linha bg-[var(--wa-selecionado)] px-3 py-3 sm:px-4">
      {podeIa && !temArquivo && !editando && (
        <div className="mb-2 flex gap-1" role="tablist" aria-label={tr("Como mandar")}>
          {(
            [
              { id: "escrever", nome: tr("Escrever") },
              { id: "ia", nome: tr("Pedir para a IA") },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={modo === m.id}
              onClick={() => {
                setModo(m.id);
                setAviso(null);
                area.current?.focus();
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold ${modo === m.id ? (m.id === "ia" ? "bg-[var(--wa-ia-fundo)] text-[var(--wa-ia)]" : "bg-superficie text-tinta shadow-sm") : "text-tinta-3 hover:bg-black/5"}`}
            >
              {m.id === "ia" && <Sparkles className="h-3.5 w-3.5" />}
              {m.nome}
            </button>
          ))}
        </div>
      )}

      {erro || bloqueio || aviso || g.erro ? (
        <p className={`mb-2 rounded-lg px-3 py-2 text-[13px] ${erro || g.erro || (aviso && !aviso.ok) ? "bg-erro-suave text-erro" : aviso?.ok ? "bg-ok-suave text-ok" : "bg-alerta-suave text-alerta"}`}>{erro ?? g.erro ?? aviso?.texto ?? bloqueio}</p>
      ) : null}
      {ouvir && (
        <div className="mb-2 flex items-center gap-2 rounded-lg bg-superficie px-3 py-2">
          <Headphones className="h-4 w-4 text-tinta-3" />
          <audio src={ouvir} controls autoPlay className="h-8 min-w-0 flex-1" />
        </div>
      )}

      {g.gravando ? (
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={g.cancelar} aria-label={tr("Descartar gravação")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-erro hover:bg-erro-suave">
            <Trash2 className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-3 rounded-[22px] bg-superficie px-4 py-2.5">
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-erro" />
            <span className="num w-10 shrink-0 text-[14px] tabular-nums">{mmss(g.segundos)}</span>
            <Ondas nivel={g.nivel} />
          </div>
          <button type="button" onClick={mandarGravacao} aria-label={tr("Enviar áudio")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--wa-verde)] text-[var(--wa-verde-texto)] active:scale-95">
            <SendHorizontal className="h-[18px] w-[18px]" />
          </button>
        </div>
      ) : (
        <form ref={form} action={modo === "ia" ? pedirIa : enviar} onSubmit={(e) => { enviou(); if (especial) { e.preventDefault(); if (!ocupado) mandarEspecial(); } }}>
          <Junto />
          <input type="hidden" name="citar" value={citando?.id ?? ""} />
          <input type="hidden" name="audio" value={comoVoz ? "1" : ""} />
          <input type="hidden" name="sugerido" value={sugerido} />
          <div className="flex items-end gap-2">
            {v.sabe.includes("midia") && modo === "escrever" && !editando && (
              <>
                <input ref={escolher} type="file" multiple hidden onChange={(e) => { porArquivos([...arquivos, ...(e.target.files ?? [])]); e.target.value = ""; }} />
                <button type="button" onClick={() => escolher.current?.click()} disabled={ocupado} aria-label={tr("Anexar arquivo")} title={tr("Foto, vídeo ou arquivo")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-tinta-2 hover:bg-black/5 disabled:opacity-50">
                  <Paperclip className="h-5 w-5" />
                </button>
              </>
            )}
            {modo === "escrever" && podeIa && !temArquivo && !editando && (
              <button
                type="button"
                disabled={ocupado}
                title={tr("Sugerir resposta com IA (não envia)")}
                aria-label={tr("Sugerir resposta com IA")}
                onClick={() =>
                  iniciar(async () => {
                    setAviso(null);
                    const s = await tentar(sugerirComIa(negocioId!));
                    if (s?.ok && typeof s.dados?.texto === "string") {
                      setTexto(s.dados.texto);
                      setSugerido(s.dados.texto);
                    }
                    else setAviso({ ok: false, texto: s?.mensagem ?? tr("A IA não respondeu.") });
                    area.current?.focus();
                  })
                }
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[var(--wa-ia)] hover:bg-[var(--wa-ia-fundo)] disabled:opacity-60"
              >
                <Sparkles className={`h-5 w-5 ${ocupado ? "animate-pulse" : ""}`} />
              </button>
            )}
            <div className={`flex min-w-0 flex-1 items-end rounded-[22px] bg-superficie px-4 py-2.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.1)] ${modo === "ia" ? "focus-within:shadow-[0_0_0_2px_var(--wa-ia)]" : "focus-within:shadow-[0_0_0_2px_var(--wa-verde)]"}`}>
              <textarea
                ref={area}
                name={modo === "ia" ? "instrucao" : "texto"}
                rows={1}
                value={texto}
                onChange={(e) => { setTexto(e.target.value); if (modo === "escrever" && !comoVoz) digitou(e.target.value); }}
                onPaste={(e) => {
                  const fs = [...e.clipboardData.files];
                  if (!fs.length || !v.sabe.includes("midia") || modo !== "escrever" || editando) return;
                  e.preventDefault();
                  porArquivos([...arquivos, ...fs]);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (!vazio) form.current?.requestSubmit();
                  }
                }}
                placeholder={modo === "ia" ? tr("Diga o que falar. Ex.: confirma o valor e pergunta se dá pra ligar amanhã{0}", comoVoz ? tr(" (vai em áudio)") : "") : temArquivo ? tr("Legenda") : comoVoz ? tr("Escreva o que a voz vai falar") : tr("Mensagem")}
                className="max-h-40 min-h-[24px] w-full resize-none bg-transparent text-[15px] leading-6 outline-none placeholder:text-tinta-3"
              />
            </div>
            {temVoz && !temArquivo && !editando && (
              <button
                type="button"
                onClick={() => setComoVoz((v) => !v)}
                title={comoVoz ? tr("Vai como áudio (voz da Conexão). Toque para voltar a texto.") : tr("Mandar como áudio, na voz da Conexão")}
                aria-pressed={comoVoz}
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${comoVoz ? "bg-[var(--wa-ok)]/15 text-[var(--wa-ok)]" : "text-tinta-3 hover:bg-black/5"}`}
              >
                <Volume2 className="h-5 w-5" />
              </button>
            )}
            {vazio && modo === "escrever" ? (
              <button type="button" onClick={() => void g.iniciar()} disabled={ocupado} aria-label={tr("Gravar áudio")} title={tr("Gravar áudio")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--wa-verde)] text-[var(--wa-verde-texto)] active:scale-95 disabled:opacity-50">
                {ocupado ? <Square className="h-4 w-4 animate-pulse" /> : <Mic className="h-[19px] w-[19px]" />}
              </button>
            ) : (
              <BotaoEnviar ia={modo === "ia"} ocupado={especial && ocupado} />
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 pl-2 text-[13px] text-tinta-3">
            {modo === "escrever" &&
              atalhos.map((x) => (
                <button key={x.id} type="button" className="font-semibold text-[var(--wa-link)]" onClick={() => { setTexto((t) => (t.trim() ? `${t.trimEnd()}\n${x.texto}` : x.texto)); area.current?.focus(); }}>
                  {x.nome}
                </button>
              ))}
            {modo === "escrever" && cobrar && (
              <Link href={cobrar} className="font-semibold text-[var(--wa-link)]">
                {tr("Cobrar")}
              </Link>
            )}
            {modo === "escrever" ? (
              <label className="flex items-center gap-2">
                <input type="checkbox" name="forcar" value="1" checked={forcar} onChange={(e) => setForcar(e.target.checked)} className="accent-[var(--wa-verde)]" />
                {tr("enviar mesmo com termo da lista negra")}
              </label>
            ) : (
              <span>{tr("A IA escreve no tom da conversa, passa pela lista negra e já manda{0}.", comoVoz ? tr(" em áudio") : "")}</span>
            )}
            {comoVoz && modo === "escrever" && (
              <button
                type="button"
                disabled={vazio || ocupado}
                onClick={() =>
                  iniciar(async () => {
                    const o = await tentar(ouvirPrevia(texto));
                    if (o?.ok && typeof o.dados?.url === "string") setOuvir(o.dados.url);
                    else setAviso({ ok: false, texto: o?.mensagem ?? tr("Não deu para gerar a voz.") });
                  })
                }
                className="inline-flex items-center gap-1 font-semibold text-[var(--wa-link)] disabled:opacity-50"
              >
                <Headphones className="h-3.5 w-3.5" />{" "}{tr("ouvir antes de mandar")}
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

function BotaoEnviar({ ia, ocupado }: { ia: boolean; ocupado: boolean }) {
  return (
    <BotaoFormStatus>
      {(p) => { const pendente = p || ocupado; return (
        <button type="submit" disabled={pendente} aria-label={ia ? tr("A IA escreve e manda") : tr("Enviar")} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-transform active:scale-95 disabled:opacity-50 ${ia ? "bg-[var(--wa-ia)] text-white" : "bg-[var(--wa-verde)] text-[var(--wa-verde-texto)]"}`}>
          {ia ? <Sparkles className={`h-[18px] w-[18px] ${pendente ? "animate-spin" : ""}`} /> : <SendHorizontal className={`h-[18px] w-[18px] ${pendente ? "animate-pulse" : ""}`} />}
        </button>
      ); }}
    </BotaoFormStatus>
  );
}

function BotaoFormStatus({ children }: { children: (pendente: boolean) => React.ReactNode }) {
  const { pending } = useFormStatus();
  return <>{children(pending)}</>;
}
