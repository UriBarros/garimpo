"use client";

import { local, relogio, tr } from "@/lib/i18n";
import { CalendarDays, Copy, ExternalLink, List, MapPin, Phone, Reply, Smartphone, UserRound, Users } from "lucide-react";
import { useState } from "react";

import { copiar } from "@/components/cliente";
import { TextoWhatsapp } from "@/components/whatsapp";
import { numeroLegivel } from "@/lib/telefone";
import type { Cartao } from "@/lib/whatsapp/contrato";

/** O que vem além do texto: cobrança, Pix, botões, lista, contato, local, enquete, evento… */

const dinheiro = (c: number, moeda: string) => {
  try {
    return (c / 100).toLocaleString(local(), { style: "currency", currency: moeda });
  } catch {
    return `${moeda} ${(c / 100).toFixed(2)}`;
  }
};
const dataHora = (s: string) => new Date(s).toLocaleString(local(), { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: relogio() });

/** O símbolo do Pix, do Banco Central. */
function IconePix({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" fill="currentColor" className={className} aria-label="Pix">
      <path d="M242.4 292.5c5.4-5.4 14.7-5.4 20.1 0l77 77c14.2 14.2 33.1 22 53.1 22h15.1l-97.1 97.1c-30.3 29.5-79.5 29.5-109.8 0l-97.5-97.4h9.3c20 0 38.900-7.800 53.100-22zM262.500 218.900c-6.400 5.500-14.600 5.500-20.100 0l-76.700-76.700c-14.200-15.100-33.100-22-53.100-22h-9.300l97.400-97.400c30.400-30.400 79.600-30.400 109.900 0l97.200 97.100h-15.200c-20 0-38.900 7.800-53.100 22zM112.600 142.700c13.800 0 26.500 5.600 37.100 15.400l76.700 76.700c7.200 6.300 16.600 10.800 26.100 10.800 9.400 0 18.800-4.500 26-10.800l77-77c9.800-9.700 23.300-15.300 37.100-15.300h37.700l58.300 58.300c30.300 30.300 30.300 79.500 0 109.800l-58.300 58.300h-37.700c-13.800 0-27.300-5.600-37.100-15.400l-77-77c-13.900-13.900-38.200-13.900-52.100.1l-76.700 76.600c-10.600 9.800-23.300 15.400-37.100 15.400H80.800l-58-58c-30.400-30.300-30.400-79.500 0-109.800l58-58.100z" />
    </svg>
  );
}

const linhaBotao = "flex min-h-11 w-full items-center justify-center gap-2 border-t border-[var(--wa-borda)]/50 px-3 py-2 text-center text-[14.5px] font-semibold text-[var(--wa-ok)] hover:bg-black/5 disabled:opacity-45";

function Copiavel({ nome, valor }: { nome: string; valor: string }) {
  const [feito, setFeito] = useState<boolean | null>(null);
  return (
    <button type="button" className={linhaBotao} onClick={() => void copiar(valor).then((ok) => { setFeito(ok); setTimeout(() => setFeito(null), 2500); })}>
      <Copy className="h-4 w-4 shrink-0" />
      <span aria-live="polite">{feito === null ? nome : feito ? tr("Copiado") : tr("O navegador não deixou copiar")}</span>
    </button>
  );
}

export function TopoCartao({ c }: { c: Cartao }) {
  const cob = c.cobranca;
  return (
    <>
      {cob && (
        <div className="mb-1 rounded-[7px] bg-black/[0.06] px-3 py-2 text-[14px]">
          {cob.numero && <p className="num pb-1.5 text-[13px] text-[var(--wa-meta)]">{tr("Nº da cobrança: {0}", cob.numero)}</p>}
          {cob.itens.map((i, k) => (
            <p key={k} className="flex items-baseline justify-between gap-4 border-t border-dashed border-[var(--wa-borda)]/60 py-1.5 first:border-0">
              <span className="min-w-0 break-words"><b className="font-semibold">{i.nome}</b>{i.quantidade ? <span className="block text-[13px] text-[var(--wa-meta)]">{tr("Quantidade: {0}", i.quantidade)}</span> : null}</span>
              {i.valor != null && <span className="num shrink-0">{dinheiro(i.valor, cob.moeda)}</span>}
            </p>
          ))}
          {c.pix && <p className="flex items-center justify-between border-t border-dashed border-[var(--wa-borda)]/60 py-1.5"><b className="font-semibold">{tr("Pagar com")}</b><IconePix className="h-5 w-5 text-[#32bcad]" /></p>}
          {cob.total != null && <p className="flex justify-between gap-4 border-t border-dashed border-[var(--wa-borda)]/60 pt-1.5"><span>{tr("Total")}</span><b className="num font-semibold">{dinheiro(cob.total, cob.moeda)}</b></p>}
          {cob.situacao && <p className="flex justify-between gap-4 pt-1"><span>{tr("Situação")}</span><b className="font-semibold">{cob.situacao}</b></p>}
        </div>
      )}
      {c.topo && <p className="px-1.5 pb-0.5 pt-1 font-semibold">{c.topo}</p>}
    </>
  );
}

/** No fim do balão, depois da hora: copiar o Pix, abrir, ligar, responder com um toque, ver a lista. */
export function BotoesCartao({ c, responder }: { c: Cartao; responder?: (texto: string) => void }) {
  const [aberta, setAberta] = useState(false);
  const [indo, setIndo] = useState(false);
  const mandar = (t: string) => {
    if (!responder || indo) return;
    setIndo(true);
    setTimeout(() => setIndo(false), 4000);
    responder(t);
  };
  const pix = c.pix?.codigo ?? c.pix?.chave;
  const naoPode = !responder || indo;
  return (
    <>
      {pix && <Copiavel nome={c.pix!.codigo ? tr("Copiar código Pix") : tr("Copiar chave Pix")} valor={pix} />}
      {c.botoes?.map((b, i) =>
        b.tipo === "copiar" ? (
          <Copiavel key={i} nome={b.nome} valor={b.valor!} />
        ) : b.tipo === "link" ? (
          <a key={i} href={b.valor} target="_blank" rel="noreferrer" title={b.valor} className={linhaBotao}><ExternalLink className="h-4 w-4 shrink-0" />{b.nome}</a>
        ) : b.tipo === "ligar" ? (
          <a key={i} href={`tel:${b.valor}`} className={linhaBotao}><Phone className="h-4 w-4 shrink-0" />{b.nome}</a>
        ) : b.tipo === "celular" ? (
          <p key={i} className={`${linhaBotao} font-normal text-[var(--wa-meta)]`}><Smartphone className="h-4 w-4 shrink-0" />{tr("{0} (no celular)", b.nome)}</p>
        ) : (
          <button key={i} type="button" disabled={naoPode} onClick={() => mandar(b.nome)} className={linhaBotao}><Reply className="h-4 w-4 shrink-0" />{b.nome}</button>
        ),
      )}
      {c.lista && (
        <>
          <button type="button" aria-expanded={aberta} onClick={() => setAberta((x) => !x)} className={linhaBotao}><List className="h-4 w-4 shrink-0" />{c.lista.nome}</button>
          {aberta && c.lista.linhas.map((l, i) => (
            <div key={i}>
              {l.secao && l.secao !== c.lista!.linhas[i - 1]?.secao && <p className="px-3 pt-2 text-[13px] font-semibold text-[var(--wa-meta)]">{l.secao}</p>}
              <button type="button" disabled={naoPode} onClick={() => mandar(l.titulo)} className="block w-full px-3 py-2 text-left hover:bg-black/5 disabled:opacity-45"><span className="block">{l.titulo}</span>{l.detalhe && <span className="block text-[13px] text-[var(--wa-meta)]">{l.detalhe}</span>}</button>
            </div>
          ))}
        </>
      )}
    </>
  );
}

export function CorpoCartao({ c, responder }: { c: Cartao; responder?: (texto: string) => void }) {
  const l = c.local;
  const bloco = "mt-1 flex items-center gap-3 rounded-[7px] bg-black/[0.06] px-3 py-2.5";
  return (
    <>
      {c.contatos?.map((x, i) => (
        <div key={i} className="mt-1 rounded-[7px] bg-black/[0.06]">
          <p className="flex items-center gap-3 px-3 py-2.5"><UserRound className="h-5 w-5 shrink-0" /><span className="min-w-0"><b className="block truncate font-semibold">{x.nome}</b>{x.telefones.map((t) => <span key={t} className="num block text-[13.5px]">{numeroLegivel(t)}</span>)}</span></p>
          {x.telefones[0] && <Copiavel nome={tr("Copiar número")} valor={x.telefones[0]} />}
        </div>
      ))}
      {l && (
        <a href={`https://www.google.com/maps?q=${l.lat},${l.lng}`} target="_blank" rel="noreferrer" className={bloco}>
          <MapPin className="h-5 w-5 shrink-0" />
          <span className="min-w-0"><b className="block font-semibold">{l.nome ?? (l.aoVivo ? tr("Local em tempo real") : tr("Abrir no mapa"))}</b>{l.endereco && <span className="block text-[13.5px]">{l.endereco}</span>}{l.aoVivo && <span className="block text-[13.5px]">{tr("Posição de quando mandou")}</span>}</span>
        </a>
      )}
      {c.enquete && (
        <ul className="mt-1 flex flex-col gap-1 px-1.5">
          {c.enquete.opcoes.map((o, i) => <li key={i} className="flex justify-between gap-3 rounded-[7px] bg-black/[0.06] px-3 py-2"><span className="min-w-0 break-words">{o.nome}</span>{o.votos != null && <b className="num font-semibold">{o.votos}</b>}</li>)}
          {c.enquete.opcoes.every((o) => o.votos == null) && <li className="text-[13px] text-[var(--wa-meta)]">{tr("Vote no celular")}</li>}
        </ul>
      )}
      {c.evento && (
        <div className={bloco}>
          <CalendarDays className="h-5 w-5 shrink-0" />
          <span className="min-w-0">{c.evento.cancelado && <b className="block font-semibold text-erro">{tr("Cancelado")}</b>}{c.evento.inicio && <b className="block font-semibold">{dataHora(c.evento.inicio)}</b>}{c.evento.local && <span className="block text-[13.5px]">{c.evento.local}</span>}{c.evento.link && <a href={c.evento.link} target="_blank" rel="noreferrer" className="break-all text-[var(--wa-link)] underline">{tr("Entrar")}</a>}</span>
        </div>
      )}
      {c.convite && <p className={bloco}><Users className="h-5 w-5 shrink-0" /><span className="min-w-0"><b className="block truncate font-semibold">{c.convite.grupo}</b><span className="text-[13.5px]">{tr("Entre pelo celular")}</span></span></p>}
      {c.cartoes && (
        <div className="mt-1 flex gap-2 overflow-x-auto pb-1">
          {c.cartoes.map((x, i) => <div key={i} className="w-[220px] shrink-0 overflow-hidden rounded-[7px] bg-black/[0.06] pt-2">{x.cartao && <TopoCartao c={x.cartao} />}{x.texto && <p className="whitespace-pre-wrap break-words px-2 pb-2 text-[14px]"><TextoWhatsapp texto={x.texto} /></p>}{x.cartao && <BotoesCartao c={x.cartao} responder={responder} />}</div>)}
        </div>
      )}
      {c.rodape && <p className="px-1.5 pt-1 text-[13px] text-[var(--wa-meta)]">{c.rodape}</p>}
    </>
  );
}
