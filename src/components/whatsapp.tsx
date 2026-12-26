import { local, relogio, tr } from "@/lib/i18n";
import { BadgeCheck, Ban, Bot, Camera, CircleDollarSign, EyeOff, FileText, List, MapPin, Mic, Smartphone, Sparkles, Sticker, UserRound, Video } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import type { Cartao } from "@/lib/whatsapp/contrato";

/** O que a conversa e a lista dividem no formato do WhatsApp: texto, datas, selos e rótulos. */


/** *negrito*, _itálico_, ~riscado~ e links, como o WhatsApp mostra. */
export function TextoWhatsapp({ texto }: { texto: string }) {
  const linhas = texto.split("\n");
  return (
    <>
      {linhas.map((linha, i) => (
        <Fragment key={i}>
          {linha.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|https?:\/\/\S+)/g).map((parte, j) => {
            if (/^\*[^*]+\*$/.test(parte)) return <strong key={j}>{parte.slice(1, -1)}</strong>;
            if (/^_[^_]+_$/.test(parte)) return <em key={j}>{parte.slice(1, -1)}</em>;
            if (/^~[^~]+~$/.test(parte)) return <s key={j}>{parte.slice(1, -1)}</s>;
            if (/^https?:\/\//.test(parte))
              return (
                <a key={j} href={parte} target="_blank" rel="noreferrer" className="break-all text-[var(--wa-link)] underline">
                  {parte}
                </a>
              );
            return <Fragment key={j}>{parte}</Fragment>;
          })}
          {i < linhas.length - 1 && <br />}
        </Fragment>
      ))}
    </>
  );
}

export const hora = (d: Date) => d.toLocaleTimeString(local(), { hour: "2-digit", minute: "2-digit", timeZone: relogio() });
const dia = (d: Date) => d.toLocaleDateString(local(), { timeZone: relogio() });

export function rotuloDia(d: Date) {
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86_400_000);
  if (dia(d) === dia(hoje)) return tr("Hoje");
  if (dia(d) === dia(ontem)) return tr("Ontem");
  const dias = (hoje.getTime() - d.getTime()) / 86_400_000;
  if (dias < 7) return d.toLocaleDateString(local(), { weekday: "long", timeZone: relogio() });
  return d.toLocaleDateString(local(), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: relogio() });
}

export const mesmoDia = (a: Date, b: Date) => dia(a) === dia(b);

export function Selo({ children, forte = false }: { children: ReactNode; forte?: boolean }) {
  return <p className={`mx-auto my-2 w-fit max-w-[85%] rounded-[8px] bg-[var(--wa-selo)] px-3 py-1 text-center text-[13px] text-[var(--wa-selo-texto)] shadow-sm ${forte ? "font-semibold uppercase tracking-wide" : ""}`}>{children}</p>;
}

/** O selo do próprio WhatsApp: só para conta verificada por ele. */
export function Verificado() {
  return <BadgeCheck className="h-[18px] w-[18px] shrink-0 fill-[#1d9bf0] text-white" aria-label={tr("Verificado pelo WhatsApp")} />;
}

export function EtiquetaAutomatica() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--wa-auto-fundo)] px-2 py-0.5 text-[13px] font-semibold text-[var(--wa-auto)]">
      <Bot className="h-3 w-3" />{" "}{tr("Resposta automática")}
    </span>
  );
}

export function EtiquetaIa({ titulo }: { titulo?: string }) {
  return (
    <span title={titulo} className="inline-flex items-center gap-1 rounded-full bg-[var(--wa-ia-fundo)] px-2 py-0.5 text-[13px] font-semibold text-[var(--wa-ia)]">
      <Sparkles className="h-3 w-3" />{" "}{tr("IA")}
    </span>
  );
}

export type MsgTela = {
  id: string;
  nossa: boolean;
  texto: string;
  em: Date;
  midia?: string | null;
  midiaUrl?: string | null;
  transcricao?: string | null;
  automatica?: boolean;
  porIa?: boolean;
  autor?: string | null;
  tokens?: number | null;
  /** Mostra o botão "Transcrever" quando falta a transcrição (só eventos da esteira). */
  podeTranscrever?: boolean;
  /** Id no WhatsApp: sem ele não dá para responder, reagir, editar nem apagar. */
  externo?: string | null;
  cita?: { externo: string; texto: string; nossa: boolean } | null;
  encaminhada?: boolean;
  vistaUnica?: boolean;
  entrega?: string | null;
  vista?: Date | null;
  reacoes?: { eu?: string; eles?: string };
  editada?: boolean;
  apagada?: boolean;
  cartao?: Cartao | null;
  favorita?: boolean;
  fixada?: boolean;
};
export type ItemConversa = MsgTela | { id: string; nota: string; em: Date } | { id: string; ligacao: string; video: boolean; em: Date };

const ROTULO: Record<string, { nome: string; Icone: typeof Camera }> = {
  imagem: { get nome() { return tr("Foto"); }, Icone: Camera },
  vídeo: { get nome() { return tr("Vídeo"); }, Icone: Video },
  figurinha: { get nome() { return tr("Figurinha"); }, Icone: Sticker },
  áudio: { get nome() { return tr("Mensagem de voz"); }, Icone: Mic },
  documento: { get nome() { return tr("Documento"); }, Icone: FileText },
  "visualização única": { get nome() { return tr("Visualização única"); }, Icone: EyeOff },
  contato: { get nome() { return tr("Contato"); }, Icone: UserRound },
  localização: { get nome() { return tr("Localização"); }, Icone: MapPin },
  cobrança: { get nome() { return tr("Cobrança"); }, Icone: CircleDollarSign },
  opções: { get nome() { return tr("Opções"); }, Icone: List },
  "só no celular": { get nome() { return tr("Esta mensagem só abre no celular"); }, Icone: Smartphone },
  "apagada aqui": { get nome() { return tr("Mensagem apagada"); }, Icone: Ban },
  "mensagem apagada": { get nome() { return tr("Mensagem apagada"); }, Icone: Ban },
};

/** "[imagem]", "[documento: nota.pdf]"… é o que o banco guarda quando a mensagem não tem legenda. */
export function rotuloMidia(texto: string) {
  const m = texto.match(/^\[(imagem|vídeo|figurinha|áudio|documento|visualização única|contato|localização|cobrança|opções|só no celular|mensagem apagada|apagada aqui)(?:: (.*))?\]$/);
  return m ? { ...ROTULO[m[1]], nome: m[2] || ROTULO[m[1]].nome } : null;
}
