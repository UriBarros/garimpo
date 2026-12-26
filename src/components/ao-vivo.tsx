"use client";

import { tr } from "@/lib/i18n";
import { Phone, PhoneOff, Video } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { recusarLigacao } from "@/acoes/mensagens";
import { tentar, type Resultado } from "@/components/cliente";
import { guardarIa, guardarPresenca, limparPresencas } from "@/components/presenca";
import { Avatar } from "@/components/ui";
import { rotuloMidia } from "@/components/whatsapp";
import type { AoVivo as Aviso, LigacaoNaTela } from "@/lib/ao-vivo";

const TOCA_POR = 60_000;

/**
 * Escuta /api/ao-vivo: a conversa atualiza na hora e a ligação aparece em qualquer tela.
 * Só a aba à vista fica ligada (o navegador limita quantas conexões abertas cada site pode ter).
 */
export function AoVivo() {
  const router = useRouter();
  const tela = usePathname();
  const mexe = useRef(false);
  mexe.current = tela === "/" || /^\/(conversas|negocios)/.test(tela);
  const [ligacoes, setLigacoes] = useState<LigacaoNaTela[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  useEffect(() => {
    let fonte: EventSource | null = null;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const fins = new Map<string, ReturnType<typeof setTimeout>>();
    const tirar = (id: string) => {
      clearTimeout(fins.get(id));
      fins.delete(id);
      setLigacoes((ls) => ls.filter((l) => l.id !== id));
    };
    const atualizar = () => {
      clearTimeout(espera);
      espera = setTimeout(() => mexe.current && router.refresh(), 300);
    };
    const abrir = () => {
      if (document.visibilityState !== "visible" || fonte) return;
      fonte = new EventSource("/api/ao-vivo");
      fonte.onopen = limparPresencas;
      fonte.onmessage = (e) => {
        const a = JSON.parse(e.data as string) as Aviso;
        if (a.tipo === "mensagem") atualizar();
        else if (a.tipo === "presenca") guardarPresenca(a);
        else if (a.tipo === "ia") guardarIa(a.negocioId, a.estado);
        else if (a.tipo === "ligacao_fim") tirar(a.id);
        else if (a.tipo === "ligacao") {
          setErro(null);
          setLigacoes((ls) => [...ls.filter((l) => l.id !== a.ligacao.id), a.ligacao]);
          clearTimeout(fins.get(a.ligacao.id));
          fins.set(a.ligacao.id, setTimeout(() => tirar(a.ligacao.id), TOCA_POR));
        }
      };
    };
    const fechar = () => {
      fonte?.close();
      fonte = null;
    };
    const olhar = () => {
      if (document.visibilityState === "visible") {
        abrir();
        atualizar();
      } else {
        fechar();
        setLigacoes([]);
      }
    };
    // Voltar no navegador traz a página guardada: a conexão reabre.
    const voltou = (e: PageTransitionEvent) => e.persisted && olhar();
    abrir();
    document.addEventListener("visibilitychange", olhar);
    addEventListener("pagehide", fechar);
    addEventListener("pageshow", voltou);
    return () => {
      document.removeEventListener("visibilitychange", olhar);
      removeEventListener("pagehide", fechar);
      removeEventListener("pageshow", voltou);
      fechar();
      clearTimeout(espera);
      fins.forEach(clearTimeout);
    };
  }, [router]);

  if (!ligacoes.length) return null;
  return (
    <div className="fixed inset-x-3 top-3 z-[60] mx-auto flex max-w-[420px] flex-col gap-2" role="alert">
      {ligacoes.map((l) => (
        <div key={l.id} className="entra flex items-center gap-3 rounded-[22px] bg-[#0f1330] p-3 text-white shadow-2xl">
          <span className="wa-chamando rounded-[16px]"><Avatar nome={l.nome} foto={l.foto} tamanho={48} /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-semibold">{l.nome}</p>
            <p className="flex items-center gap-1.5 text-[14px] text-white/80">{l.video ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}{erro ?? tr("Atenda no celular")}</p>
          </div>
          <Link href={l.href} className="rounded-full bg-white/15 px-3.5 py-2.5 text-[14px] font-semibold hover:bg-white/25">{tr("Abrir")}</Link>
          {l.recusavel && (
            <button type="button" disabled={ocupado} aria-label={tr("Recusar ligação")} title={tr("Recusar")} onClick={() => iniciar(async () => { const r = await tentar(recusarLigacao(l.id)); if (r?.ok) setLigacoes((ls) => ls.filter((x) => x.id !== l.id)); else setErro(r?.mensagem ?? tr("Não deu para recusar.")); })} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#e5383b] hover:bg-[#c92f32] disabled:opacity-50">
              <PhoneOff className="h-5 w-5" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/** A IA quer encaminhar e espera o seu ok. */
export function PedidoEncaminhar({ id, quem, textos, destinos, decidir }: { id: string; quem: string; textos: string[]; destinos: string[]; decidir: (id: string, enviar: boolean) => Promise<Resultado> }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const agir = (enviar: boolean) => iniciar(async () => {
    const r = await tentar(decidir(id, enviar));
    if (r?.ok) router.refresh();
    else setErro(r?.mensagem ?? tr("Não deu."));
  });
  return (
    <div className="caixa mb-4 flex flex-wrap items-center gap-3 folga-x py-4">
      <div className="min-w-0 flex-1 basis-[260px]">
        <p className="text-[15px] font-semibold">{tr("{0} quer encaminhar {1} para {2}", quem, textos.length === 1 ? tr("uma mensagem") : `${textos.length} mensagens`, destinos.join(", "))}</p>
        <p className="line-clamp-2 text-[14px] text-tinta-2">{textos.map((t) => rotuloMidia(t)?.nome ?? t).join(" · ")}</p>
        {erro && <p role="alert" className="mt-1 text-[14px] text-erro">{erro}</p>}
      </div>
      {!erro && <button type="button" disabled={ocupado} onClick={() => agir(false)} className="btn btn-linha">{tr("Não")}</button>}
      {!erro && <button type="button" disabled={ocupado} onClick={() => agir(true)} className="btn btn-acao">{tr("Encaminhar")}</button>}
      {erro && <button type="button" onClick={() => router.refresh()} className="btn btn-linha">{tr("Fechar")}</button>}
    </div>
  );
}
