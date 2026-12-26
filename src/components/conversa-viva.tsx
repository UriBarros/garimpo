"use client";

import { local, relogio, tr } from "@/lib/i18n";
import { ArrowLeft, ArrowRight, Check, CheckCheck, ChevronDown, CircleAlert, Copy, Download, Eye, FileText, Forward, ListChecks, Mic, NotebookPen, Pencil, Phone, PhoneMissed, Pin, PinOff, Reply, Search, Star, StarOff, Trash2, Video, X, ZoomIn, ZoomOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { apagarDaqui, apagarMensagens, destinosParaEncaminhar, encaminharMensagens, guardarNaFicha, marcarMensagem, reagirMensagem, responderBotao } from "@/acoes/mensagens";
import { BotoesCartao, CorpoCartao, TopoCartao } from "@/components/cartao";
import { copiar, tentar } from "@/components/cliente";
import { MenuSolto } from "@/components/menu-solto";
import { BalaoPresenca } from "@/components/presenca";
import { Avatar } from "@/components/ui";
import { EtiquetaAutomatica, EtiquetaIa, hora, mesmoDia, rotuloDia, rotuloMidia, Selo, TextoWhatsapp, type ItemConversa, type MsgTela } from "@/components/whatsapp";
import { BotaoTranscrever, PlayerAudio } from "@/components/whatsapp-cliente";
import type { Alvo } from "@/lib/conversa";
import type { Recurso } from "@/lib/whatsapp/contrato";

/**
 * A conversa em si, igual para qualquer provedor: `sabe` diz o que o WhatsApp ligado faz e só
 * isso aparece no menu. <ConversaViva> guarda o que a lista e a caixa de escrever dividem
 * (mensagem citada, seleção, arquivos soltos na tela).
 */

type Viva = {
  sabe: readonly Recurso[];
  alvo: Alvo;
  nome: string;
  citando: MsgTela | null;
  citar: (m: MsgTela | null) => void;
  editando: MsgTela | null;
  editar: (m: MsgTela | null) => void;
  selecao: ReadonlySet<string> | null;
  marcar: (id: string) => void;
  selecionar: (ids: string[] | null) => void;
  arquivos: File[];
  porArquivos: (f: File[]) => void;
  encaminhar: (ids: string[]) => void;
  apagar: (ms: MsgTela[]) => void;
  avisar: (a: { ok: boolean; texto: string } | null) => void;
};
const Contexto = createContext<Viva | null>(null);
export const useViva = () => useContext(Contexto)!;

const MAX_ARQUIVOS = 10;
const MAX_MB = 20;

export function ConversaViva({ sabe, alvo, nome, children }: { sabe: readonly Recurso[]; alvo: Alvo; nome: string; children: ReactNode }) {
  const [citando, citar] = useState<MsgTela | null>(null);
  const [editando, editar] = useState<MsgTela | null>(null);
  const [selecao, setSelecao] = useState<ReadonlySet<string> | null>(null);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [levando, encaminhar] = useState<string[] | null>(null);
  const [apagando, apagar] = useState<MsgTela[] | null>(null);
  const [aviso, avisar] = useState<{ ok: boolean; texto: string } | null>(null);
  const [soltar, setSoltar] = useState(false);
  const podeArquivo = sabe.includes("midia");
  const porArquivos = useCallback((fs: File[]) => {
    const bons = fs.filter((f) => f.size && f.size <= MAX_MB * 1_000_000);
    setArquivos(bons.slice(0, MAX_ARQUIVOS));
    if (bons.length < fs.length) avisar({ ok: false, texto: tr("Cada arquivo pode ter até {0} MB.", MAX_MB) });
    else if (fs.length > MAX_ARQUIVOS) avisar({ ok: false, texto: tr("Vão os {0} primeiros. Mande o resto depois.", MAX_ARQUIVOS) });
  }, []);
  const marcar = useCallback((id: string) => setSelecao((s) => {
    const n = new Set(s ?? []);
    if (!n.delete(id)) n.add(id);
    return n.size ? n : null;
  }), []);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => avisar(null), aviso.ok ? 3000 : 8000);
    return () => clearTimeout(t);
  }, [aviso]);
  const valor = useMemo<Viva>(() => ({ sabe, alvo, nome, citando, citar: (m) => { editar(null); citar(m); }, editando, editar: (m) => { citar(null); editar(m); }, selecao, marcar, selecionar: (ids) => setSelecao(ids?.length ? new Set(ids) : null), arquivos, porArquivos, encaminhar, apagar, avisar }), [sabe, alvo, nome, citando, editando, selecao, marcar, arquivos, porArquivos]);
  const temArquivo = (e: React.DragEvent) => podeArquivo && e.dataTransfer.types.includes("Files");
  return (
    <Contexto.Provider value={valor}>
      <div
        className="relative flex min-h-0 flex-1 flex-col"
        onDragOver={(e) => { if (temArquivo(e)) { e.preventDefault(); setSoltar(true); } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSoltar(false); }}
        onDrop={(e) => { if (!temArquivo(e)) return; e.preventDefault(); setSoltar(false); porArquivos([...e.dataTransfer.files]); }}
      >
        {children}
        {soltar && <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-[var(--wa-verde)] bg-superficie/90 text-[20px] font-medium">{tr("Solte para mandar")}</div>}
        {aviso && (
          <p role={aviso.ok ? "status" : "alert"} className={`entra absolute inset-x-4 top-3 z-20 mx-auto w-fit max-w-[90%] rounded-xl bg-superficie px-4 py-2.5 text-[14px] font-semibold shadow-lg ${aviso.ok ? "text-ok" : "text-erro"}`}>{aviso.texto}</p>
        )}
      </div>
      {levando && <Encaminhar ids={levando} fechar={() => encaminhar(null)} />}
      {apagando && <Apagar ms={apagando} fechar={() => apagar(null)} />}
    </Contexto.Provider>
  );
}

// ------------------------------------------------------------------ a lista

const REACOES = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const QUINZE_MIN = 15 * 60_000;
const DOIS_DIAS = 48 * 3_600_000;

type Menu = { m: MsgTela; x: number; y: number };

export function Mensagens({ itens, jid, extra }: { itens: ItemConversa[]; jid: string | null; extra?: ReactNode }) {
  const v = useViva();
  const { selecao, selecionar } = v;
  const [menu, setMenu] = useState<Menu | null>(null);
  const [vendo, setVendo] = useState<string | null>(null);
  const msgs = itens.filter((x): x is MsgTela => "nossa" in x);
  const fotos = msgs.filter((m) => m.midiaUrl && (m.midia === "imagem" || m.midia === "video"));
  useEffect(() => {
    if (!selecao) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=dialog]") && selecionar(null);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [selecao, selecionar]);
  const irPara = (externo: string) => {
    if (!irParaMensagem(externo)) v.avisar({ ok: false, texto: tr("Essa mensagem é mais antiga que o que está aqui.") });
  };
  return (
    <div className="flex flex-col">
      {itens.map((x, i) => {
        const ant = itens[i - 1];
        const novoDia = !ant || !mesmoDia(ant.em, x.em);
        const primeira = novoDia || !ant || !("nossa" in ant) || ("nossa" in x && ant.nossa !== x.nossa);
        return (
          <Fragment key={x.id}>
            {novoDia && <Selo forte>{rotuloDia(x.em)}</Selo>}
            {"nota" in x ? <Selo>{x.nota}</Selo> : "ligacao" in x ? <Chamada l={x} /> : <Balao m={x} primeiraDoGrupo={primeira} abrirMenu={(px, py) => setMenu({ m: x, x: px, y: py })} ver={() => setVendo(x.id)} irPara={irPara} />}
          </Fragment>
        );
      })}
      <Vista m={itens.at(-1)} />
      <BalaoPresenca alvo={v.alvo} jid={jid} />
      {extra}
      {menu && <MenuMensagem {...menu} fechar={() => setMenu(null)} />}
      {vendo && <Visor fotos={fotos} id={vendo} trocar={setVendo} fechar={() => setVendo(null)} />}
    </div>
  );
}

/** Embaixo da última que você mandou: se a pessoa viu, e quando. Quem desliga a confirmação de leitura fica em "Entregue". */
function Vista({ m }: { m?: ItemConversa }) {
  if (!m || !("nossa" in m) || !m.nossa || m.apagada) return null;
  const quando = m.vista ? tr(" {0}às {1}", mesmoDia(m.vista, new Date()) ? "" : `${rotuloDia(m.vista).toLowerCase()} `, hora(m.vista)) : "";
  const texto = ({ LIDA: tr("Visto{0}", quando), ENTREGUE: tr("Entregue"), ENVIADA: tr("Enviada"), FALHOU: tr("Não foi entregue") } as Record<string, string>)[m.entrega ?? ""];
  if (!texto) return null;
  return (
    <p className={`flex items-center justify-end gap-1.5 pr-1 text-[13px] font-semibold ${m.reacoes?.eu || m.reacoes?.eles ? "mt-5" : "mt-1.5"} ${m.entrega === "LIDA" ? "text-[var(--wa-check)]" : m.entrega === "FALHOU" ? "text-erro" : "text-[var(--wa-meta)]"}`}>
      {m.entrega === "LIDA" && <Eye className="h-4 w-4" />} {texto}
    </p>
  );
}

const NOME_LIGACAO: Record<string, string> = { PERDIDA: "perdida", RECUSADA: "recusada", get ATENDIDA() { return tr("atendida no celular"); }, TOCANDO: "chamando" };
function Chamada({ l }: { l: Extract<ItemConversa, { ligacao: string }> }) {
  const perdida = l.ligacao === "PERDIDA";
  const Icone = l.video ? Video : perdida ? PhoneMissed : Phone;
  return (
    <div className="mt-2.5 flex justify-start">
      <p className="flex items-center gap-2.5 rounded-[10px] bg-[var(--wa-recebida)] px-3 py-2 text-[14.5px] text-[var(--wa-recebida-texto)] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
        <Icone className={`h-[18px] w-[18px] ${perdida ? "text-erro" : "text-[var(--wa-ok)]"}`} />
        {l.video ? tr("Ligação de vídeo") : tr("Ligação")} {NOME_LIGACAO[l.ligacao]}
        <span className="text-[13px] text-[var(--wa-meta)]">{hora(l.em)}</span>
      </p>
    </div>
  );
}

/** Tique do WhatsApp. Sem notícia do provedor, não inventa. */
export function Tique({ entrega }: { entrega?: string | null }) {
  if (entrega === "FALHOU") return <CircleAlert className="h-3.5 w-3.5 text-erro" aria-label={tr("Não foi entregue")} />;
  if (entrega === "ENVIADA") return <Check className="h-3.5 w-3.5" aria-label={tr("Enviada")} />;
  if (entrega === "ENTREGUE") return <CheckCheck className="h-3.5 w-3.5" aria-label={tr("Entregue")} />;
  if (entrega === "LIDA") return <CheckCheck className="h-3.5 w-3.5 text-[var(--wa-check)]" aria-label={tr("Lida")} />;
  return null;
}

function Citacao({ texto, nossa, nome, aoClicar }: { texto: string; nossa: boolean; nome: string; aoClicar?: () => void }) {
  const r = rotuloMidia(texto);
  const Caixa = aoClicar ? "button" : "div";
  return (
    <Caixa {...(aoClicar ? { type: "button" as const, onClick: aoClicar } : {})} className="mb-1 block w-full rounded-[7px] border-l-4 border-[var(--wa-ok)] bg-black/[0.06] px-2.5 py-1.5 text-left text-[13.5px] leading-snug">
      <span className="block font-semibold text-[var(--wa-ok)]">{nossa ? tr("Você") : nome}</span>
      <span className="line-clamp-2 break-words opacity-85">{r ? <><r.Icone className="mr-1 inline h-3.5 w-3.5" />{r.nome}</> : texto || tr("Mensagem")}</span>
    </Caixa>
  );
}

function Midia({ m, ver }: { m: MsgTela; ver: () => void }) {
  const r = rotuloMidia(m.texto);
  const url = m.midiaUrl!;
  if (m.midia === "imagem")
    return (
      <button type="button" onClick={ver} className="block cursor-zoom-in" aria-label={tr("Abrir foto")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={r ? tr("Foto") : m.texto} loading="lazy" className="block max-h-[min(380px,60svh)] max-w-full rounded-[7px] object-contain" />
      </button>
    );
  // eslint-disable-next-line @next/next/no-img-element
  if (m.midia === "figurinha") return <img src={url} alt={tr("Figurinha")} loading="lazy" className="block h-[150px] w-[150px] object-contain" />;
  if (m.midia === "video") return <video src={`${url}#t=0.1`} controls playsInline preload="metadata" className="block max-h-[380px] w-full min-w-[220px] rounded-[7px] bg-black" />;
  // PDF abre no navegador; o resto baixa com o nome que a pessoa deu.
  return (
    <a href={url} target="_blank" rel="noreferrer" download={url.endsWith(".pdf") ? undefined : (r?.nome ?? "")} className="flex items-center gap-2.5 rounded-[7px] bg-black/5 px-3 py-3 font-semibold">
      <FileText className="h-5 w-5 shrink-0" />
      <span className="min-w-0 truncate">{r?.nome ?? tr("Documento")}</span>
    </a>
  );
}

function Balao({ m, primeiraDoGrupo, abrirMenu, ver, irPara }: { m: MsgTela; primeiraDoGrupo: boolean; abrirMenu: (x: number, y: number) => void; ver: () => void; irPara: (externo: string) => void }) {
  const { selecao, marcar, nome } = useViva();
  const segura = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const audio = m.midia === "audio";
  const arquivo = !audio && !!m.midiaUrl;
  const rotulo = rotuloMidia(m.texto);
  const marcada = !!selecao?.has(m.id);
  const rabo = primeiraDoGrupo ? (m.nossa ? "rounded-tr-none" : "rounded-tl-none") : "";
  const cor = m.nossa ? "bg-[var(--wa-enviada)] text-[var(--wa-enviada-texto)]" : "bg-[var(--wa-recebida)] text-[var(--wa-recebida-texto)]";
  const reacoes = [m.reacoes?.eles, m.reacoes?.eu].filter((x) => !!x);
  const responder = useBotaoResposta(m);
  const c = m.apagada ? null : m.cartao;
  const soltar = () => clearTimeout(segura.current);
  return (
    <div
      data-id={m.id}
      data-externo={m.externo ?? undefined}
      className={`group relative -mx-3 flex items-center px-3 sm:-mx-8 sm:px-8 ${m.nossa ? "justify-end" : "justify-start"} ${primeiraDoGrupo ? "pt-2.5" : "pt-0.5"} ${reacoes.length ? "pb-5" : ""} ${marcada ? "bg-[var(--wa-verde)]/20" : ""}`}
    >
      {selecao && (
        <label className="absolute inset-0 z-10 flex cursor-pointer items-center pl-1 sm:pl-2">
          <input type="checkbox" checked={marcada} onChange={() => marcar(m.id)} disabled={m.apagada} className="h-[18px] w-[18px] accent-[var(--wa-verde)]" aria-label={tr("Selecionar: {0}", rotulo?.nome ?? m.texto.slice(0, 60))} />
        </label>
      )}
      <div
        className={`relative max-w-[min(480px,86%)] rounded-[10px] ${rabo} ${cor} p-1.5 text-[14.5px] leading-snug shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] toque-segura ${selecao && !m.nossa ? "ml-6 sm:ml-2" : ""}`}
        onPointerDown={(e) => {
          if (e.pointerType !== "touch" || m.apagada) return;
          const { clientX, clientY } = e;
          segura.current = setTimeout(() => abrirMenu(clientX, clientY), 450);
        }}
        onPointerUp={soltar}
        onPointerMove={soltar}
        onPointerCancel={soltar}
        onContextMenu={(e) => { if (m.apagada || (e.target as HTMLElement).closest("a,img,video")) return; e.preventDefault(); abrirMenu(e.clientX, e.clientY); }}
      >
        {!m.apagada && (
          <button type="button" aria-label={tr("Opções da mensagem")} aria-haspopup="menu" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); abrirMenu(r.left, r.bottom + 4); }} className={`wa-opcoes absolute top-1 z-[1] grid h-7 w-7 place-items-center rounded-full ${m.nossa ? "-left-9" : "-right-9"} bg-[var(--wa-recebida)] text-[var(--wa-recebida-texto)] opacity-0 shadow-sm transition-opacity focus-visible:opacity-100 group-hover:opacity-100`}>
            <ChevronDown className="h-4 w-4" />
          </button>
        )}
        {(m.automatica || m.porIa || (m.nossa && m.autor && primeiraDoGrupo)) && (
          <p className="flex flex-wrap items-center gap-1.5 px-1.5 pb-1 pt-0.5 text-[13px] font-semibold text-[var(--wa-meta)]">
            {m.automatica && <EtiquetaAutomatica />}
            {m.porIa && <EtiquetaIa titulo={m.tokens ? tr("{0} tokens", m.tokens.toLocaleString(local())) : undefined} />}
            {m.nossa && m.autor && <span className="truncate">{m.autor}</span>}
          </p>
        )}
        {m.encaminhada && !m.apagada && <p className="flex items-center gap-1 px-1.5 pb-0.5 text-[13px] italic text-[var(--wa-meta)]"><Forward className="h-3.5 w-3.5" />{tr("Encaminhada")}</p>}
        {m.cita && !m.apagada && <Citacao texto={m.cita.texto} nossa={m.cita.nossa} nome={nome} aoClicar={() => irPara(m.cita!.externo)} />}
        {audio ? (
          <>
            {m.midiaUrl ? (
              <PlayerAudio src={m.midiaUrl} nossa={m.nossa} />
            ) : (
              <p className="flex items-center gap-1.5 px-1.5 py-1 text-[var(--wa-meta)]">
                <Mic className="h-4 w-4" />{" "}{tr("áudio")}
              </p>
            )}
            {m.transcricao ? (
              <p className="mx-1 mb-0.5 mt-1 border-l-2 border-[var(--wa-borda)] pl-2 text-[13.5px] italic leading-snug opacity-90">
                <TextoWhatsapp texto={m.transcricao} />
              </p>
            ) : m.podeTranscrever && m.midiaUrl ? (
              <BotaoTranscrever eventoId={m.id} />
            ) : (
              <p className="px-1.5 text-[13px] text-[var(--wa-meta)]">{tr("Sem transcrição. Ligue em Conexões → Transcrição.")}</p>
            )}
          </>
        ) : (
          <>
            {arquivo && <Midia m={m} ver={ver} />}
            {c && <TopoCartao c={c} />}
            {rotulo ? (
              !arquivo && !c && (
                <p className="flex items-center gap-1.5 px-1.5 py-1 text-[var(--wa-meta)]">
                  <rotulo.Icone className="h-4 w-4 shrink-0" /> {rotulo.nome}
                  {m.vistaUnica && !m.nossa && <span>{tr("· abra no celular")}</span>}
                </p>
              )
            ) : (
              <div className={`whitespace-pre-wrap break-words px-1.5 ${arquivo ? "pt-1.5" : "pt-0.5"}`}>
                <TextoLongo texto={m.texto} />
              </div>
            )}
            {c && <CorpoCartao c={c} responder={responder} />}
          </>
        )}
        <p className="mt-0.5 flex items-center justify-end gap-1 px-1.5 text-[13px] text-[var(--wa-meta)]">
          {m.fixada && <Pin className="h-3.5 w-3.5" aria-label={tr("Fixada")} />}
          {m.favorita && <Star className="h-3.5 w-3.5 fill-current" aria-label={tr("Favorita")} />}
          {m.editada && !m.apagada && <span>{tr("editada")}</span>}
          {hora(m.em)}
          {m.nossa && !m.apagada && <Tique entrega={m.entrega} />}
        </p>
        {c && <div className="-mx-1.5 -mb-1.5 mt-1 overflow-hidden rounded-b-[10px]"><BotoesCartao c={c} responder={responder} /></div>}
        {reacoes.length > 0 && !m.apagada && (
          <button type="button" onClick={(e) => abrirMenu(e.clientX, e.clientY)} aria-label={tr("Reações: {0}", reacoes.join(" "))} className={`absolute -bottom-4 ${m.nossa ? "right-2" : "left-2"} rounded-full border border-linha bg-superficie px-1.5 py-0.5 text-[15px] leading-none shadow-sm`}>
            {reacoes.join(" ")}
          </button>
        )}
      </div>
    </div>
  );
}

const LONGO = 900;
/** Mensagem comprida abre com "Ler mais", como no celular. */
function TextoLongo({ texto }: { texto: string }) {
  const [tudo, setTudo] = useState(texto.length <= LONGO + 200);
  return (
    <>
      <TextoWhatsapp texto={tudo ? texto : `${texto.slice(0, LONGO).trimEnd()}…`} />
      {!tudo && <button type="button" onClick={() => setTudo(true)} className="ml-1 font-semibold text-[var(--wa-link)]">{tr("Ler mais")}</button>}
    </>
  );
}

/** Tocar no botão de uma mensagem recebida responde com o texto dele. */
function useBotaoResposta(m: MsgTela) {
  const v = useViva();
  const router = useRouter();
  const [, iniciar] = useTransition();
  if (m.nossa || !m.externo) return undefined;
  return (texto: string) => iniciar(async () => {
    const r = await tentar(responderBotao(v.alvo, m.id, texto));
    if (r && !r.ok) v.avisar({ ok: false, texto: r.mensagem ?? tr("Não deu para responder.") });
    router.refresh();
  });
}

// ------------------------------------------------------------------ menu da mensagem

function MenuMensagem({ m, x, y, fechar }: Menu & { fechar: () => void }) {
  const v = useViva();
  const router = useRouter();
  const [, iniciar] = useTransition();
  const rodar = (fn: () => ReturnType<typeof reagirMensagem>, feito?: string) => iniciar(async () => {
    const r = await tentar(fn());
    if (r && !r.ok) return v.avisar({ ok: false, texto: r.mensagem ?? tr("Não deu.") });
    if (feito) v.avisar({ ok: true, texto: feito });
    router.refresh();
  });
  const tem = (r: Recurso) => v.sabe.includes(r) && !!m.externo;
  const idade = Date.now() - m.em.getTime();
  const texto = m.transcricao || (rotuloMidia(m.texto) ? "" : m.texto);
  return (
    <MenuSolto
      rotulo={tr("Opções da mensagem")}
      x={x}
      y={y}
      fechar={fechar}
      topo={tem("reagir") && (
        <div className="mb-1 flex justify-between border-b border-linha px-1 pb-1.5" role="group" aria-label={tr("Reagir")}>
          {REACOES.map((e) => (
            <button key={e} type="button" role="menuitem" aria-label={m.reacoes?.eu === e ? tr("Tirar {0}", e) : tr("Reagir com {0}", e)} onClick={() => { fechar(); rodar(() => reagirMensagem(m.id, m.reacoes?.eu === e ? "" : e)); }} className={`grid h-10 w-10 place-items-center rounded-full text-[21px] transition-transform hover:scale-115 ${m.reacoes?.eu === e ? "bg-[var(--wa-verde)]/25" : "hover:bg-rebaixo"}`}>
              {e}
            </button>
          ))}
        </div>
      )}
      itens={[
        tem("responder") && { nome: tr("Responder"), Icone: Reply, fazer: () => v.citar(m) },
        !!texto && { nome: tr("Copiar"), Icone: Copy, fazer: () => void copiar(texto).then((ok) => v.avisar(ok ? { ok, texto: tr("Copiada.") } : { ok, texto: tr("O navegador não deixou copiar.") })) },
        !!m.midiaUrl && { nome: tr("Baixar"), Icone: Download, href: m.midiaUrl },
        !m.vistaUnica && { nome: tr("Encaminhar"), Icone: Forward, fazer: () => v.encaminhar([m.id]) },
        { nome: m.fixada ? tr("Desafixar") : tr("Fixar"), Icone: m.fixada ? PinOff : Pin, fazer: () => rodar(() => marcarMensagem(m.id, { fixada: !m.fixada })) },
        { nome: m.favorita ? tr("Tirar dos favoritos") : tr("Favoritar"), Icone: m.favorita ? StarOff : Star, fazer: () => rodar(() => marcarMensagem(m.id, { favorita: !m.favorita })) },
        "negocioId" in v.alvo && { nome: tr("Guardar na ficha"), Icone: NotebookPen, fazer: () => rodar(() => guardarNaFicha((v.alvo as { negocioId: string }).negocioId, [m.id]), tr("Guardada na ficha.")) },
        { nome: tr("Selecionar"), Icone: ListChecks, fazer: () => v.selecionar([m.id]) },
        m.nossa && !m.midia && tem("editar") && idade < QUINZE_MIN && { nome: tr("Editar"), Icone: Pencil, fazer: () => v.editar(m) },
        { nome: tr("Apagar"), Icone: Trash2, perigo: true, fazer: () => v.apagar([m]) },
      ]}
    />
  );
}

/** Para todos ou só daqui, como no WhatsApp. Diz por que não dá quando não dá. */
function Apagar({ ms, fechar }: { ms: MsgTela[]; fechar: () => void }) {
  const v = useViva();
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    caixa.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [fechar]);
  const porQue = ms.length > 20 ? tr("Para todos, apague até 20 por vez.") : !v.sabe.includes("apagar") ? tr("O provedor ligado não apaga para todos.") : ms.some((m) => !m.nossa) ? tr("Para todos, só dá com as que você mandou.") : ms.some((m) => !m.externo) ? tr("Esta mensagem não está no WhatsApp.") : ms.some((m) => Date.now() - m.em.getTime() >= DOIS_DIAS) ? tr("Passou de 2 dias: o WhatsApp não apaga mais para todos.") : null;
  const rodar = (fn: () => ReturnType<typeof reagirMensagem>) => iniciar(async () => {
    const r = await tentar(fn());
    v.avisar(r?.ok ? { ok: true, texto: ms.length > 1 ? tr("Apagadas.") : tr("Apagada.") } : { ok: false, texto: r?.mensagem ?? tr("Não deu para apagar.") });
    if (r?.ok) v.selecionar(null);
    router.refresh();
    fechar();
  });
  const ids = ms.map((m) => m.id);
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <button type="button" className="fundo-entra absolute inset-0 bg-[#0b0e0c]/45" aria-label={tr("Fechar")} tabIndex={-1} onClick={fechar} />
      <div ref={caixa} tabIndex={-1} role="alertdialog" aria-modal="true" aria-label={tr("Apagar")} className="entra relative flex w-full max-w-[360px] flex-col gap-2.5 rounded-[20px] bg-superficie p-6 text-center shadow-[var(--sombra-gaveta)] outline-none">
        <h2 className="mb-2 text-[20px]">{ms.length > 1 ? tr("Apagar {0} mensagens?", ms.length) : tr("Apagar a mensagem?")}</h2>
        {!porQue && <button type="button" disabled={ocupado} onClick={() => rodar(() => apagarMensagens(ids))} className="btn btn-acao btn-lg justify-center">{ocupado ? tr("Apagando…") : tr("Apagar para todos")}</button>}
        <button type="button" disabled={ocupado} onClick={() => rodar(() => apagarDaqui(ids))} className="btn btn-linha btn-lg justify-center">{tr("Apagar só do Garimpo")}</button>
        <button type="button" disabled={ocupado} onClick={fechar} className="btn btn-fantasma justify-center">{tr("Cancelar")}</button>
        {porQue && <p className="text-[14px] text-tinta-2">{porQue}</p>}
      </div>
    </div>,
    document.body,
  );
}

/** Rola até uma mensagem (pelo id daqui ou do WhatsApp) e pisca. false = não está na tela. */
export function irParaMensagem(chave: string) {
  const k = CSS.escape(chave);
  const alvo = document.querySelector<HTMLElement>(`[data-id="${k}"],[data-externo="${k}"]`);
  if (!alvo) return false;
  alvo.scrollIntoView({ block: "center", behavior: "smooth" });
  alvo.classList.remove("wa-pisca");
  void alvo.offsetWidth;
  alvo.classList.add("wa-pisca");
  return true;
}

/** A última fixada fica no topo; tocar leva até ela e passa para a anterior. */
export function Fixadas({ itens }: { itens: ItemConversa[] }) {
  const v = useViva();
  const fixas = itens.filter((x): x is MsgTela => "nossa" in x && !!x.fixada).reverse();
  const [qual, setQual] = useState(0);
  const m = fixas[qual % (fixas.length || 1)];
  if (!m) return null;
  return (
    <button type="button" onClick={() => { if (!irParaMensagem(m.id)) v.avisar({ ok: false, texto: tr("Essa mensagem é mais antiga que o que está aqui.") }); setQual((q) => q + 1); }} className="flex w-full items-center gap-2.5 border-b border-linha bg-superficie px-4 py-2 text-left text-[14px]">
      <Pin className="h-4 w-4 shrink-0 text-[var(--wa-ok)]" aria-label={tr("Fixada")} />
      <span className="min-w-0 flex-1 truncate">{rotuloMidia(m.texto)?.nome ?? m.texto}</span>
      {fixas.length > 1 && <span className="num shrink-0 text-[13px] text-tinta-2">{tr("{0} de {1}", (qual % fixas.length) + 1, fixas.length)}</span>}
    </button>
  );
}

/** No lugar da caixa de escrever enquanto há mensagens selecionadas. */
export function BarraSelecao({ itens }: { itens: MsgTela[] }) {
  const v = useViva();
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  const ms = itens.filter((m) => v.selecao!.has(m.id));
  const botao = "grid h-11 w-11 place-items-center rounded-full hover:bg-black/5 disabled:opacity-40";
  const rodar = (fn: () => ReturnType<typeof guardarNaFicha>) => iniciar(async () => {
    const r = await tentar(fn());
    v.avisar({ ok: !!r?.ok, texto: r?.mensagem ?? (r?.ok ? tr("Pronto.") : tr("Não deu.")) });
    if (r?.ok) v.selecionar(null);
    router.refresh();
  });
  return (
    <div className="flex items-center gap-1 border-t border-linha bg-[var(--wa-selecionado)] px-3 py-3 sm:px-4" role="toolbar" aria-label={tr("Mensagens selecionadas")}>
      <button type="button" className={botao} onClick={() => v.selecionar(null)} aria-label={tr("Cancelar seleção")}><X className="h-5 w-5" /></button>
      <p className="min-w-0 flex-1 truncate px-1 text-[15px] font-semibold">{ms.length} {ms.length === 1 ? tr("selecionada") : tr("selecionadas")}</p>
      <button type="button" className={botao} title={tr("Copiar")} aria-label={tr("Copiar")} onClick={() => void copiar(ms.map((m) => `[${m.em.toLocaleDateString(local(), { day: "2-digit", month: "2-digit", timeZone: relogio() })} ${hora(m.em)}] ${m.nossa ? tr("Você") : v.nome}: ${m.transcricao || (rotuloMidia(m.texto)?.nome ?? m.texto)}`).join("\n")).then((ok) => { v.avisar({ ok, texto: ok ? tr("Copiadas.") : tr("O navegador não deixou copiar.") }); if (ok) v.selecionar(null); })}><Copy className="h-5 w-5" /></button>
      {"negocioId" in v.alvo && <button type="button" className={botao} disabled={ocupado} title={tr("Guardar na ficha")} aria-label={tr("Guardar na ficha")} onClick={() => rodar(() => guardarNaFicha((v.alvo as { negocioId: string }).negocioId, ms.map((m) => m.id)))}><NotebookPen className="h-5 w-5" /></button>}
      <button type="button" className={botao} disabled={ocupado} title={tr("Favoritar")} aria-label={tr("Favoritar")} onClick={() => rodar(async () => { for (const m of ms) { const r = await marcarMensagem(m.id, { favorita: true }); if (!r?.ok) return r; } return { ok: true, mensagem: tr("Nos favoritos.") }; })}><Star className="h-5 w-5" /></button>
      <button type="button" className={`${botao} text-erro`} disabled={ocupado} title={tr("Apagar")} aria-label={tr("Apagar")} onClick={() => v.apagar(ms)}><Trash2 className="h-5 w-5" /></button>
      <button type="button" disabled={ocupado || !ms.length || ms.length > 20 || ms.some((m) => m.vistaUnica)} onClick={() => v.encaminhar(ms.map((m) => m.id))} className="btn btn-acao"><Forward className="h-4 w-4" /><span className="hidden sm:inline">{tr("Encaminhar")}</span></button>
    </div>
  );
}

// ------------------------------------------------------------------ visor

function Visor({ fotos, id, trocar, fechar }: { fotos: MsgTela[]; id: string; trocar: (id: string) => void; fechar: () => void }) {
  const v = useViva();
  const i = fotos.findIndex((f) => f.id === id);
  const m = fotos[i];
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const arrasto = useRef<{ x: number; y: number; px: number; py: number; andou: boolean } | null>(null);
  const palco = useRef<HTMLDivElement>(null);
  const ir = useCallback((d: number) => { const n = fotos[i + d]; if (n) trocar(n.id); }, [fotos, i, trocar]);
  const ajustar = useCallback((z: number) => { const n = Math.min(5, Math.max(1, z)); setZoom(n); if (n === 1) setPos({ x: 0, y: 0 }); }, []);
  useEffect(() => { setZoom(1); setPos({ x: 0, y: 0 }); }, [id]);
  useEffect(() => { if (!m) fechar(); }, [m, fechar]);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    palco.current?.focus();
    return () => { document.body.style.overflow = ""; antes?.focus?.(); };
  }, []);
  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar();
      else if (e.key === "ArrowLeft") ir(-1);
      else if (e.key === "ArrowRight") ir(1);
      else if (e.key === "+" || e.key === "=") ajustar(zoom + 0.5);
      else if (e.key === "-") ajustar(zoom - 0.5);
    };
    document.addEventListener("keydown", t);
    return () => document.removeEventListener("keydown", t);
  }, [fechar, ir, ajustar, zoom]);
  // O React liga "wheel" como passivo: sem isto a página de trás rolaria junto.
  useEffect(() => {
    const el = palco.current!;
    const roda = (e: WheelEvent) => { e.preventDefault(); setZoom((z) => { const n = Math.min(5, Math.max(1, z * (e.deltaY < 0 ? 1.12 : 0.89))); if (n === 1) setPos({ x: 0, y: 0 }); return n; }); };
    el.addEventListener("wheel", roda, { passive: false });
    return () => el.removeEventListener("wheel", roda);
  }, []);
  if (!m) return null;
  const foto = m.midia === "imagem";
  const botao = "grid h-11 w-11 place-items-center rounded-full text-white hover:bg-white/15 disabled:opacity-30";
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tr("Foto da conversa")} className="fundo-entra fixed inset-0 z-50 flex flex-col bg-[#0b0d1a]/95 text-white">
      <header className="flex items-center gap-1 px-3 py-2">
        <p className="min-w-0 flex-1 truncate px-2 text-[15px]"><b className="font-semibold">{m.nossa ? tr("Você") : v.nome}</b> <span className="text-white/75">{rotuloDia(m.em)}, {hora(m.em)}</span></p>
        {foto && <button type="button" className={`${botao} hidden sm:grid`} onClick={() => ajustar(zoom - 0.5)} disabled={zoom === 1} aria-label={tr("Diminuir")}><ZoomOut className="h-5 w-5" /></button>}
        {foto && <button type="button" className={`${botao} hidden sm:grid`} onClick={() => ajustar(zoom + 0.5)} disabled={zoom === 5} aria-label={tr("Aumentar")}><ZoomIn className="h-5 w-5" /></button>}
        {v.sabe.includes("responder") && m.externo && <button type="button" className={botao} onClick={() => { fechar(); v.citar(m); }} aria-label={tr("Responder")}><Reply className="h-5 w-5" /></button>}
        <button type="button" className={botao} onClick={() => { fechar(); v.encaminhar([m.id]); }} aria-label={tr("Encaminhar")}><Forward className="h-5 w-5" /></button>
        <a className={botao} href={m.midiaUrl!} download aria-label={tr("Baixar")}><Download className="h-5 w-5" /></a>
        <button type="button" className={botao} onClick={fechar} aria-label={tr("Fechar")}><X className="h-6 w-6" /></button>
      </header>
      <div
        ref={palco}
        tabIndex={-1}
        className="relative min-h-0 flex-1 touch-none select-none overflow-hidden outline-none"
        onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button,video")) return; arrasto.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y, andou: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          const a = arrasto.current;
          if (!a) return;
          if (Math.hypot(e.clientX - a.x, e.clientY - a.y) > 6) a.andou = true;
          if (zoom > 1) setPos({ x: a.px + e.clientX - a.x, y: a.py + e.clientY - a.y });
        }}
        onPointerCancel={() => { arrasto.current = null; }}
        onPointerUp={(e) => {
          const a = arrasto.current;
          arrasto.current = null;
          if (!a) return;
          const dx = e.clientX - a.x;
          if (zoom === 1 && a.andou) return void (Math.abs(dx) > 60 ? ir(dx < 0 ? 1 : -1) : e.clientY - a.y > 90 && fechar());
          if (a.andou) return;
          const img = palco.current!.querySelector("img")?.getBoundingClientRect();
          const dentro = img && e.clientX >= img.left && e.clientX <= img.right && e.clientY >= img.top && e.clientY <= img.bottom;
          if (!dentro) fechar();
          else if (zoom > 1) ajustar(1);
          else {
            // Aproxima no ponto clicado.
            const r = palco.current!.getBoundingClientRect();
            setZoom(2.5);
            setPos({ x: (r.left + r.width / 2 - e.clientX) * 1.5, y: (r.top + r.height / 2 - e.clientY) * 1.5 });
          }
        }}
      >
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.midiaUrl!} alt={rotuloMidia(m.texto) ? tr("Foto") : m.texto} draggable={false} style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${zoom})` }} className={`absolute inset-0 m-auto max-h-full max-w-full object-contain ${zoom > 1 ? "cursor-grab" : "cursor-zoom-in"}`} />
        ) : (
          <video src={m.midiaUrl!} controls autoPlay playsInline className="absolute inset-0 m-auto max-h-full max-w-full" />
        )}
        {i > 0 && <button type="button" onClick={() => ir(-1)} className={`${botao} absolute left-3 top-1/2 -translate-y-1/2 bg-black/40`} aria-label={tr("Anterior")}><ArrowLeft className="h-5 w-5" /></button>}
        {i < fotos.length - 1 && <button type="button" onClick={() => ir(1)} className={`${botao} absolute right-3 top-1/2 -translate-y-1/2 bg-black/40`} aria-label={tr("Próxima")}><ArrowRight className="h-5 w-5" /></button>}
      </div>
      {(!rotuloMidia(m.texto) || fotos.length > 1) && (
        <footer className="px-6 py-3 text-center text-[15px]">
          {!rotuloMidia(m.texto) && <p className="mx-auto line-clamp-3 max-w-[720px]">{m.texto}</p>}
          {fotos.length > 1 && <p className="num text-[13px] text-white/75">{tr("{0} de {1}", i + 1, fotos.length)}</p>}
        </footer>
      )}
    </div>,
    document.body,
  );
}

// ------------------------------------------------------------------ encaminhar

function Encaminhar({ ids, fechar }: { ids: string[]; fechar: () => void }) {
  const v = useViva();
  const router = useRouter();
  const [lista, setLista] = useState<Awaited<ReturnType<typeof destinosParaEncaminhar>> | null>(null);
  const [busca, setBusca] = useState("");
  const [para, setPara] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void destinosParaEncaminhar().then(setLista, () => setErro(tr("Não deu para abrir a lista.")));
    campo.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [fechar]);
  const limpo = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const numeros = busca.replace(/\D/g, "");
  const achados = (lista ?? []).filter((d) => limpo(d.nome).includes(limpo(busca)) || (numeros.length > 2 && `${d.nome}${d.detalhe}`.replace(/\D/g, "").includes(numeros)));
  const mandar = () => iniciar(async () => {
    setErro(null);
    const r = await tentar(encaminharMensagens(ids, lista!.filter((d) => para.includes(d.chave)).map((d) => d.alvo)));
    router.refresh();
    if (!r?.ok) return setErro(r?.mensagem ?? tr("Não deu para encaminhar."));
    v.selecionar(null);
    v.avisar({ ok: true, texto: r.mensagem ?? tr("Encaminhada.") });
    fechar();
  });
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center">
      <button type="button" className="fundo-entra absolute inset-0 bg-[#0b0e0c]/45" aria-label={tr("Fechar")} tabIndex={-1} onClick={fechar} />
      <div role="dialog" aria-modal="true" aria-label={tr("Encaminhar para")} className="entra relative flex h-[min(620px,88svh)] w-full flex-col rounded-t-[20px] bg-superficie shadow-[var(--sombra-gaveta)] sm:w-[440px] sm:rounded-[20px]">
        <header className="flex items-center gap-2 px-5 pb-2 pt-4">
          <h2 className="flex-1 text-[20px]">{tr("Encaminhar para")}</h2>
          <button type="button" onClick={fechar} className="btn btn-fantasma btn-sm h-9 w-9 p-0" aria-label={tr("Fechar")}><X className="h-[18px] w-[18px]" /></button>
        </header>
        <label className="mx-5 mb-2 flex items-center gap-2 rounded-full bg-rebaixo px-4 py-2.5">
          <Search className="h-4 w-4 text-tinta-2" />
          <input ref={campo} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={tr("Nome ou número")} aria-label={tr("Buscar conversa")} className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
        </label>
        <ul className="rolagem-wa min-h-0 flex-1 overflow-y-auto px-2">
          {!lista && !erro && <li className="p-6 text-center text-[14px] text-tinta-2">{tr("Abrindo…")}</li>}
          {lista && !achados.length && <li className="p-6 text-center text-[14px] text-tinta-2">{tr("Ninguém com esse nome.")}</li>}
          {achados.slice(0, 100).map((d) => {
            const sim = para.includes(d.chave);
            return (
              <li key={d.chave}>
                <label className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 hover:bg-rebaixo ${!sim && para.length >= 5 ? "opacity-45" : ""}`}>
                  <input type="checkbox" checked={sim} disabled={!sim && para.length >= 5} onChange={() => setPara((p) => (sim ? p.filter((c) => c !== d.chave) : [...p, d.chave]))} className="h-[18px] w-[18px] accent-[var(--wa-verde)]" />
                  <Avatar nome={d.nome} tamanho={38} foto={d.foto} />
                  <span className="min-w-0"><span className="block truncate text-[15px] font-medium">{d.nome}</span>{d.detalhe && <span className="num block text-[13px] text-tinta-2">{d.detalhe}</span>}</span>
                </label>
              </li>
            );
          })}
        </ul>
        {erro && <p role="alert" className="mx-5 mt-2 rounded-lg bg-erro-suave px-3 py-2 text-[14px] text-erro">{erro}</p>}
        <footer className="p-5 pt-3">
          <button type="button" disabled={!para.length || ocupado} onClick={mandar} className="btn btn-acao btn-lg w-full justify-center">
            {ocupado ? tr("Enviando…") : para.length > 1 ? tr("Encaminhar para {0}", para.length) : tr("Encaminhar")}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

// ------------------------------------------------------------------ em cima da caixa de escrever

const imagem = (f: File) => f.type.startsWith("image/");

/** O que vai junto com a próxima mensagem: citação, edição ou arquivos. */
export function Junto() {
  const v = useViva();
  const urls = useMemo(() => v.arquivos.map((f) => (imagem(f) ? URL.createObjectURL(f) : null)), [v.arquivos]);
  useEffect(() => () => urls.forEach((u) => u && URL.revokeObjectURL(u)), [urls]);
  const m = v.citando ?? v.editando;
  if (!m && !v.arquivos.length) return null;
  return (
    <div className="mb-2 flex flex-col gap-2">
      {m && (
        <div className="flex items-start gap-2 rounded-xl bg-superficie p-2">
          {v.editando ? <Pencil className="ml-1 mt-2 h-4 w-4 shrink-0 text-[var(--wa-ok)]" aria-label={tr("Editando")} /> : <Reply className="ml-1 mt-2 h-4 w-4 shrink-0 text-[var(--wa-ok)]" aria-label={tr("Respondendo")} />}
          <div className="min-w-0 flex-1"><Citacao texto={m.transcricao || m.texto} nossa={m.nossa} nome={v.nome} /></div>
          <button type="button" onClick={() => (v.editando ? v.editar(null) : v.citar(null))} aria-label={tr("Cancelar")} className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-black/5"><X className="h-4 w-4" /></button>
        </div>
      )}
      {v.arquivos.length > 0 && (
        <ul className="flex gap-2 overflow-x-auto rounded-xl bg-superficie p-2">
          {v.arquivos.map((f, i) => (
            <li key={`${f.name}-${i}`} className="relative shrink-0">
              {urls[i] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={urls[i]!} alt={f.name} className="h-20 w-20 rounded-lg object-cover" />
              ) : (
                <span className="flex h-20 w-32 flex-col justify-between rounded-lg bg-rebaixo p-2 text-[13px]"><FileText className="h-5 w-5" /><span className="truncate">{f.name}</span></span>
              )}
              <button type="button" onClick={() => v.porArquivos(v.arquivos.filter((_, j) => j !== i))} aria-label={tr("Tirar {0}", f.name)} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"><X className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

