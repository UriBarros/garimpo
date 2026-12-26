"use client";

import { local, relogio, tr } from "@/lib/i18n";
import { Ban, ExternalLink, FileText, Link2, Pause, Play, Star, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { abrirFicha, marcarConversa } from "@/acoes/mensagens";
import { Copiar, Fechavel } from "@/components/cliente";
import { irParaMensagem } from "@/components/conversa-viva";
import { Avatar } from "@/components/ui";
import { hora, rotuloDia, rotuloMidia, Verificado } from "@/components/whatsapp";
import type { Ficha } from "@/lib/contato";
import type { Alvo } from "@/lib/conversa";

const STATUS: Record<string, string> = { get ABERTA() { return tr("aberta"); }, get PENDENTE() { return tr("aberta"); }, get PAGA() { return tr("paga"); }, get CANCELADA() { return tr("cancelada"); }, get EXPIRADA() { return tr("vencida"); }, get DEVOLVIDA() { return tr("devolvida"); } };

function tempo(ms: number) {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h`;
  return `${Math.round(h / 24)} dias`;
}
const quando = (d: Date) => `${rotuloDia(d)}, ${hora(d)}`;
const dia = (d: Date) => d.toLocaleDateString(local(), { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: relogio() });

/** Clicar na foto ou no nome abre quem é a pessoa, em que pé está a conversa e tudo que já aconteceu. */
export function FichaContato({ alvo, nome, foto, children, acoes }: { alvo: Alvo; nome: string; foto: string | null; children: ReactNode; acoes?: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  const gatilho = useRef<HTMLButtonElement>(null);
  const fechar = useCallback(() => { setAberta(false); gatilho.current?.focus(); }, []);
  return (
    <>
      <button ref={gatilho} type="button" onClick={() => setAberta(true)} aria-haspopup="dialog" aria-label={tr("Ver dados de {0}", nome)} className="-my-1 flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 pr-2 text-left hover:bg-black/5">
        <Avatar nome={nome} tamanho={40} foto={foto} />
        <span className="min-w-0 flex-1">{children}</span>
      </button>
      {aberta && <Painel alvo={alvo} acoes={acoes} fechar={fechar} />}
    </>
  );
}

const ABAS = ["Trajetória", "Mídia", "Favoritas"] as const;
const NOME_ABA: Record<(typeof ABAS)[number], string> = { get Trajetória() { return tr("Trajetória"); }, get Mídia() { return tr("Mídia"); }, get Favoritas() { return tr("Favoritas"); } };

function Painel({ alvo, acoes, fechar }: { alvo: Alvo; acoes?: ReactNode; fechar: () => void }) {
  const [f, setF] = useState<Ficha | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<(typeof ABAS)[number]>("Trajetória");
  const [certeza, setCerteza] = useState(false);
  const [ocupado, iniciar] = useTransition();
  const [grande, setGrande] = useState(false);
  const router = useRouter();
  const caixa = useRef<HTMLDivElement>(null);
  const chave = JSON.stringify(alvo);
  const carregar = useCallback(async () => {
    const r = await abrirFicha(JSON.parse(chave) as Alvo).catch(() => ({ erro: tr("O Garimpo não respondeu. Tente de novo.") }));
    if ("erro" in r) setErro(r.erro);
    else setF(r);
  }, [chave]);
  // `acoes` muda a cada vez que a página se atualiza: a ficha aberta acompanha.
  useEffect(() => { void carregar(); }, [carregar, acoes]);
  useEffect(() => {
    caixa.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[aria-modal=true]:not([data-ficha])") && fechar();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [fechar]);
  const bloquear = () => iniciar(async () => {
    const r = await marcarConversa(f!.jid!, { bloqueada: !f!.bloqueada }).catch(() => null);
    setCerteza(false);
    if (!r?.ok) return setErro(r?.mensagem ?? tr("Não deu para bloquear."));
    setErro(null);
    await carregar();
    router.refresh();
  });
  const ir = (id: string) => { if (irParaMensagem(id)) fechar(); else setErro(tr("Essa mensagem é mais antiga que o que está na tela.")); };
  const n = f?.negocio;
  return createPortal(
    <div className="fixed inset-0 z-40">
      <button type="button" className="fundo-entra absolute inset-0 bg-[#0b0e0c]/45" aria-label={tr("Fechar")} tabIndex={-1} onClick={fechar} />
      <div ref={caixa} tabIndex={-1} role="dialog" aria-modal="true" data-ficha aria-label={tr("Dados do contato")} className="gaveta-entra absolute inset-x-0 bottom-0 flex max-h-[94svh] flex-col overflow-hidden rounded-t-[20px] bg-superficie shadow-[var(--sombra-gaveta)] outline-none sm:inset-y-3 sm:left-auto sm:right-3 sm:max-h-none sm:w-[420px] sm:rounded-[20px]">
        <button type="button" onClick={fechar} className="btn btn-fantasma btn-sm absolute right-3 top-3 z-10 h-9 w-9 p-0" aria-label={tr("Fechar")}><X className="h-[18px] w-[18px]" /></button>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-8 pt-9">
          {erro && <p role="alert" className="mb-4 rounded-lg bg-erro-suave px-3 py-2 text-[14px] text-erro">{erro}</p>}
          {!f ? (
            !erro && <p className="py-24 text-center text-[15px] text-tinta-2">{tr("Abrindo…")}</p>
          ) : (
            <>
              <div className="flex flex-col items-center text-center">
                <button type="button" disabled={!f.foto} onClick={() => setGrande((g) => !g)} aria-label={grande ? tr("Diminuir foto") : tr("Aumentar foto")} className="rounded-3xl enabled:cursor-zoom-in">
                  <Avatar nome={f.nome} tamanho={grande ? 260 : 112} foto={f.foto} />
                </button>
                <h2 className="mt-4 flex max-w-full items-center gap-2 text-[24px]"><span className="min-w-0 break-words">{f.nome}</span>{f.verificado && <Verificado />}</h2>
                {f.numero && <p className="num mt-1 flex items-center gap-2 text-[15px] text-tinta-2">{f.numero}<Copiar texto={f.numero} className="btn btn-fantasma btn-sm" /></p>}
                {f.comercial && <p className="text-[14px] text-tinta-2">{tr("Conta comercial{0}", f.comercial !== "Conta comercial" && f.comercial !== f.nome ? `: ${f.comercial}` : "")}</p>}
                {f.recado && <p className="mt-2 max-w-[320px] break-words text-[15px] italic">{f.recado}</p>}
              </div>

              <section aria-label={tr("Situação")} className="mt-6 rounded-2xl bg-rebaixo p-4">
                <p className="flex items-baseline justify-between gap-3">
                  <b className="font-semibold">{n ? n.nomeEtapa : tr("Fora da esteira")}</b>
                  {n?.parada && <span className="text-[14px] text-alerta">{tr("conversa parada")}</span>}
                  {f.bloqueada && <span className="text-[14px] text-erro">{tr("bloqueado")}</span>}
                </p>
                {f.espera && <p className={`mt-1 text-[15px] ${f.espera.voce ? "text-alerta" : "text-tinta-2"}`}>{tr("{0} há {1}", f.espera.voce ? tr("Esperando a sua resposta") : tr("Esperando a pessoa responder"), tempo(Date.now() - +f.espera.desde))}</p>}
                {n && (
                  <ol className="-mx-3 mt-4 flex sm:-mx-2" aria-label={tr("Etapas")}>
                    {n.trilho.map((e, i) => (
                      <li key={e.id} aria-current={e.id === n.etapa ? "step" : undefined} className="relative flex min-w-0 flex-1 flex-col items-center text-center text-[12px]">
                        {i > 0 && <span className={`absolute right-1/2 top-[7px] h-0.5 w-full ${e.passou ? "bg-[var(--wa-ok)]" : "bg-linha"}`} />}
                        {/* Cheia: passou por ela. Vazada: pulou, sem registro. */}
                        <span className={`relative z-[1] h-4 w-4 rounded-full border-2 ${e.passou ? "border-[var(--wa-ok)]" : "border-linha"} ${e.passou && (e.em || e.id === n.etapa) ? "bg-[var(--wa-ok)]" : "bg-superficie"}`} />
                        <span className={`mt-1.5 leading-tight ${e.id === n.etapa ? "font-semibold" : "text-tinta-2"}`}>{e.nome}</span>
                        {e.passou && e.em && <span className="num text-tinta-2">{dia(e.em)}</span>}
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                {([[tr("Suas"), f.numeros.enviadas], [tr("Da pessoa"), f.numeros.recebidas], [tr("Ligações"), f.numeros.ligacoes]] as const).map(([t, v]) => (
                  <div key={t} className="flex flex-col-reverse rounded-2xl bg-rebaixo px-2 py-3"><dt className="text-[13px] text-tinta-2">{t}</dt><dd className="num display text-[24px]">{v}</dd></div>
                ))}
              </dl>
              {(f.numeros.desde || f.numeros.costumaResponder) && (
                <p className="mt-3 text-center text-[14px] text-tinta-2">{[f.numeros.desde && tr("Conversa desde {0}", dia(f.numeros.desde)), f.numeros.costumaResponder && tr("costuma responder em {0}", tempo(f.numeros.costumaResponder))].filter(Boolean).join(" · ")}</p>
              )}

              {n && (n.dados.length > 0 || n.cobrancas.length > 0) && (
                <dl className="mt-5 text-[15px]">
                  {n.dados.map(([t, v]) => <div key={t} className="flex justify-between gap-4 border-b border-linha py-2"><dt className="text-tinta-2">{t}</dt><dd className="min-w-0 break-words text-right">{v}</dd></div>)}
                  {n.cobrancas.map((c) => <div key={c.id} className="flex justify-between gap-4 border-b border-linha py-2"><dt className="min-w-0 truncate text-tinta-2">{c.titulo}</dt><dd className="num shrink-0">{c.valor} <span className="text-tinta-2">{STATUS[c.status] ?? c.status.toLowerCase()}</span></dd></div>)}
                </dl>
              )}

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {n && <Link href={`/negocios/${n.id}`} className="btn btn-linha btn-sm"><ExternalLink className="h-3.5 w-3.5" />{tr("Ficha completa")}</Link>}
                <Fechavel.Provider value={fechar}>{acoes}</Fechavel.Provider>
              </div>

              <div role="tablist" aria-label={tr("Histórico")} className="mt-7 flex gap-1 rounded-full bg-rebaixo p-1">
                {ABAS.map((a) => <button key={a} type="button" role="tab" aria-selected={aba === a} onClick={() => setAba(a)} className={`flex-1 rounded-full px-2 py-1.5 text-[14px] font-semibold ${aba === a ? "bg-superficie shadow-sm" : "text-tinta-2"}`}>{NOME_ABA[a]}</button>)}
              </div>
              <div role="tabpanel" aria-label={aba} className="mt-4">
                {aba === "Trajetória" && (
                  <ol className="ml-1.5 border-l-2 border-linha">
                    {f.trajetoria.map((x) => (
                      <li key={x.id} className="relative pb-4 pl-5">
                        <span className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 border-superficie bg-[var(--wa-ok)]" />
                        <p className="whitespace-pre-wrap break-words text-[15px]">{x.texto}</p>
                        <p className="text-[13px] text-tinta-2">{[quando(x.em), x.quem].filter(Boolean).join(" · ")}</p>
                      </li>
                    ))}
                    {!f.trajetoria.length && <li className="pl-5 text-[15px] text-tinta-2">{tr("Nada aconteceu ainda.")}</li>}
                  </ol>
                )}
                {aba === "Mídia" && (
                  <>
                    {f.fotos.length > 0 && (
                      <ul className="grid grid-cols-3 gap-1.5">
                        {f.fotos.map((m) => (
                          <li key={m.id}>
                            <button type="button" onClick={() => ir(m.id)} aria-label={m.video ? tr("Ir para o vídeo") : tr("Ir para a foto")} className="relative block aspect-square w-full overflow-hidden rounded-lg bg-rebaixo">
                              {m.video ? <video src={`${m.url}#t=0.1`} preload="metadata" muted playsInline className="h-full w-full object-cover" /> : (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={m.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                              )}
                              {m.video && <Play className="absolute bottom-1.5 left-1.5 h-4 w-4 fill-white text-white drop-shadow" />}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <ul className="mt-2 flex flex-col">
                      {f.arquivos.map((a) => <li key={a.id}><a href={a.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-2 py-2.5 text-[15px] hover:bg-rebaixo"><FileText className="h-4 w-4 shrink-0" /><span className="truncate">{a.nome}</span></a></li>)}
                      {f.links.map((l, i) => <li key={i}><a href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-2 py-2.5 text-[15px] text-[var(--wa-link)] hover:bg-rebaixo"><Link2 className="h-4 w-4 shrink-0" /><span className="truncate">{l.url}</span></a></li>)}
                    </ul>
                    {!f.fotos.length && !f.arquivos.length && !f.links.length && <p className="text-center text-[15px] text-tinta-2">{tr("Nenhuma foto, arquivo ou link.")}</p>}
                  </>
                )}
                {aba === "Favoritas" && (
                  <ul className="flex flex-col gap-1.5">
                    {f.favoritas.map((m) => <li key={m.id}><button type="button" onClick={() => ir(m.id)} className="flex w-full items-start gap-3 rounded-xl bg-rebaixo px-3 py-2.5 text-left"><Star className="mt-1 h-4 w-4 shrink-0 fill-current text-alerta" /><span className="min-w-0"><span className="line-clamp-3 break-words text-[15px]">{rotuloMidia(m.texto)?.nome ?? m.texto}</span><span className="text-[13px] text-tinta-2">{m.minha ? tr("Você") : f.nome} · {quando(m.em)}</span></span></button></li>)}
                    {!f.favoritas.length && <li className="text-center text-[15px] text-tinta-2">{tr("Nenhuma favorita.")}</li>}
                  </ul>
                )}
              </div>

              {f.podeBloquear && (
                <button type="button" disabled={ocupado} onClick={() => (f.bloqueada || certeza ? bloquear() : setCerteza(true))} onBlur={() => setCerteza(false)} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-3 text-[15px] font-semibold text-erro hover:bg-erro-suave">
                  <Ban className="h-4 w-4" />{ocupado ? tr("Aguarde…") : f.bloqueada ? tr("Desbloquear") : certeza ? tr("Bloquear no WhatsApp? Clique de novo") : tr("Bloquear")}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function BotaoParar({ parada, acao }: { parada: boolean; acao: () => Promise<void> }) {
  return (
    <form action={acao}>
      <button className="btn btn-linha btn-sm">{parada ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}{parada ? tr("Liberar conversa") : tr("Parar conversa")}</button>
    </form>
  );
}
