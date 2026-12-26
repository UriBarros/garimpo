"use client";

import { local, tr } from "@/lib/i18n";
import { Mic } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";

import { EtiquetaIa, hora, mesmoDia } from "@/components/whatsapp";
import type { Alvo } from "@/lib/conversa";
import type { Digitando, Presenca } from "@/lib/whatsapp/contrato";

/**
 * Quem está digitando, gravando ou online. <AoVivo> recebe do servidor e guarda aqui; a lista, o
 * topo da conversa e o balão leem do mesmo lugar.
 */

type Guardada = Omit<Presenca, "destinos"> & { em: number };
const deles = new Map<string, Guardada>();
const daIa = new Map<string, Digitando>();
const fins = new Map<string, ReturnType<typeof setTimeout>>();
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
const ouvir = (f: () => void) => { ouvintes.add(f); return () => void ouvintes.delete(f); };

/** Sem notícia nova nesse tempo, parou de digitar. */
const DIGITA_POR = 25_000;
const RENOVA = 40_000;
const mexendo = (e?: string | null): e is Digitando => e === "digitando" || e === "gravando";

export function guardarPresenca({ destinos, estado, visto }: Presenca) {
  for (const d of destinos) {
    clearTimeout(fins.get(d));
    fins.delete(d);
    deles.set(d, { estado, visto, em: Date.now() });
    if (mexendo(estado)) fins.set(d, setTimeout(() => { deles.set(d, { estado: "online", visto: null, em: Date.now() }); avisar(); }, DIGITA_POR));
  }
  avisar();
}
export function guardarIa(negocioId: string, estado: Digitando | null) {
  if (estado) daIa.set(negocioId, estado);
  else daIa.delete(negocioId);
  avisar();
}
/** A escuta reabriu: o que estava guardado pode ter mudado. */
export function limparPresencas() {
  fins.forEach(clearTimeout);
  fins.clear();
  deles.clear();
  daIa.clear();
  avisar();
}

const usePresenca = (jid: string | null) => useSyncExternalStore(ouvir, () => (jid ? deles.get(jid) : undefined), () => undefined);
const useIa = (negocioId?: string) => useSyncExternalStore(ouvir, () => (negocioId ? daIa.get(negocioId) : undefined), () => undefined);

const pedir = (alvo: Alvo, oque: "ver" | Digitando | "parou") => fetch("/api/presenca", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...alvo, oque }), keepalive: oque === "parou" }).then((r) => r.json() as Promise<{ presenca?: Presenca | null }>).catch(() => null);

/** Os três pontinhos, ou o microfone com as ondas. */
function Animacao({ oque }: { oque: Digitando }) {
  return oque === "digitando" ? <span className="wa-pontos" aria-hidden><i /><i /><i /></span> : <span className="wa-ondas" aria-hidden><Mic className="h-4 w-4" /><i /><i /><i /><i /></span>;
}
const FAZENDO: Record<Digitando, string> = { digitando: "digitando…", get gravando() { return tr("gravando áudio…"); } };

function vistoPorUltimo(iso: string) {
  const d = new Date(iso);
  const hoje = new Date();
  const dia = mesmoDia(d, hoje) ? "hoje" : mesmoDia(d, new Date(hoje.getTime() - 86_400_000)) ? "ontem" : d.toLocaleDateString(local(), { day: "2-digit", month: "2-digit" });
  return tr("visto por último {0} às {1}", dia, hora(d));
}

/** Embaixo do nome, no topo da conversa. Sem notícia da pessoa, mostra o de sempre (`children`). */
export function LinhaPresenca({ alvo, jid, vivo, children }: { alvo: Alvo; jid: string | null; vivo: boolean; children: ReactNode }) {
  const chave = JSON.stringify(alvo);
  useEffect(() => {
    if (!vivo || !jid) return;
    const velha = deles.get(jid);
    if (velha && Date.now() - velha.em > RENOVA) { deles.delete(jid); avisar(); }
    const ver = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await pedir(JSON.parse(chave) as Alvo, "ver");
      if (r?.presenca && !deles.has(jid)) guardarPresenca({ ...r.presenca, destinos: [jid] });
    };
    void ver();
    const t = setInterval(() => void ver(), RENOVA);
    const voltou = () => void ver();
    document.addEventListener("visibilitychange", voltou);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", voltou); };
  }, [chave, jid, vivo]);
  const p = usePresenca(jid);
  const texto = !p ? null : mexendo(p.estado) ? FAZENDO[p.estado] : p.estado === "online" ? "online" : p.visto ? vistoPorUltimo(p.visto) : null;
  if (!texto) return children;
  return <span role="status" className={p!.estado === "offline" ? "" : "font-semibold text-[var(--wa-ok)]"}>{texto}</span>;
}

/** Na lista: no lugar da última mensagem enquanto alguém escreve. */
export function PreviaViva({ jid, negocioId, children }: { jid: string | null; negocioId?: string; children: ReactNode }) {
  const p = usePresenca(jid);
  const ia = useIa(negocioId);
  if (mexendo(p?.estado)) return <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-[var(--wa-ok)]">{FAZENDO[p.estado]}</span>;
  if (ia) return <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-[var(--wa-ia)]">{tr("IA {0}", FAZENDO[ia])}</span>;
  return children;
}

/** O balão que aparece no fim da conversa: à esquerda a pessoa, à direita a IA. */
export function BalaoPresenca({ alvo, jid }: { alvo: Alvo; jid: string | null }) {
  const estado = usePresenca(jid)?.estado;
  const pessoa = mexendo(estado) ? estado : null;
  const ia = useIa("negocioId" in alvo ? alvo.negocioId : undefined) ?? null;
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pessoa && !ia) return;
    // Só acompanha quem já está no fim: lendo o que é antigo, a tela não pula.
    const rola = fim.current?.closest(".rolagem-wa");
    if (rola && rola.scrollHeight - rola.scrollTop - rola.clientHeight < 220) rola.scrollTo({ top: rola.scrollHeight });
  }, [pessoa, ia]);
  return (
    <div ref={fim}>
      {pessoa && (
        <div className="mt-2.5 flex justify-start">
          <p className="wa-chega rounded-[10px] rounded-tl-none bg-[var(--wa-recebida)] px-4 py-3 text-[var(--wa-meta)] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
            <Animacao oque={pessoa} /><span className="sr-only">{FAZENDO[pessoa]}</span>
          </p>
        </div>
      )}
      {ia && (
        <div className="mt-2.5 flex justify-end">
          <p className="wa-chega flex items-center gap-3 rounded-[10px] rounded-tr-none bg-[var(--wa-enviada)] px-3 py-2.5 text-[var(--wa-ia)] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
            <EtiquetaIa /><Animacao oque={ia} /><span className="sr-only">{tr("IA {0}", FAZENDO[ia])}</span>
          </p>
        </div>
      )}
    </div>
  );
}

const REPETE = 8000;
const PAROU = 4000;
/** Mostra para a pessoa que você está escrevendo ou gravando. Desligado, não faz nada. */
export function useDigitando(alvo: Alvo, ligado: boolean, gravando: boolean) {
  const ultimo = useRef(0);
  const fim = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const chave = JSON.stringify(alvo);
  const mandar = (oque: Digitando | "parou") => void pedir(JSON.parse(chave) as Alvo, oque);
  /** Enviou: quem manda cuida do resto, sem "parou" no meio. */
  const enviou = () => { clearTimeout(fim.current); ultimo.current = 0; };
  const parou = () => { if (ultimo.current) mandar("parou"); enviou(); };
  const digitou = (texto: string) => {
    if (!ligado) return;
    if (!texto.trim()) return parou();
    clearTimeout(fim.current);
    fim.current = setTimeout(parou, PAROU);
    if (Date.now() - ultimo.current < REPETE) return;
    ultimo.current = Date.now();
    mandar("digitando");
  };
  useEffect(() => {
    if (!ligado || !gravando) return;
    const manda = (oque: Digitando | "parou") => void pedir(JSON.parse(chave) as Alvo, oque);
    manda("gravando");
    const t = setInterval(() => manda("gravando"), REPETE);
    return () => { clearInterval(t); manda("parou"); };
  }, [gravando, ligado, chave]);
  // Saiu da conversa com texto pela metade.
  const sair = useRef(parou);
  sair.current = parou;
  useEffect(() => () => sair.current(), []);
  return { digitou, enviou };
}
