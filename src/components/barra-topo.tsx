"use client";

import { local, tr } from "@/lib/i18n";
import { Calendar, MessagesSquare, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { PilulaTema } from "@/components/tema";
import { NOVIDADE_ATUAL } from "@/lib/novidades";

/**
 * Topo do painel: nome da tela e a data à esquerda, a pílula de tema no meio,
 * atalhos redondos à direita.
 */
export function BarraTopo({ naoLidas = 0, telas }: { naoLidas?: number; telas: { href: string; nome: string }[] }) {
  const caminho = usePathname();
  const titulo =
    [...telas, { href: "/conexoes", nome: tr("Conexões") }]
      .filter((t) => (t.href === "/" ? caminho === "/" : caminho === t.href || caminho.startsWith(`${t.href}/`)))
      .sort((a, b) => b.href.length - a.href.length)[0]?.nome ?? "";
  // A data só no navegador: evita diferença entre o fuso do servidor e o seu.
  const [hoje, setHoje] = useState("");
  // Bolinha nas novidades até você abrir a página de novidades dessa versão.
  const [novidade, setNovidade] = useState(false);
  useEffect(() => {
    const ler = () => {
      try {
        setNovidade(localStorage.getItem("garimpo:novidade-vista") !== NOVIDADE_ATUAL);
      } catch {
        /* sem armazenamento */
      }
    };
    ler();
    window.addEventListener("garimpo:novidade", ler);
    return () => window.removeEventListener("garimpo:novidade", ler);
  }, []);
  useEffect(() => {
    setHoje(new Date().toLocaleDateString(local(), { weekday: "short", day: "2-digit", month: "short" }).replace(/\./g, "").replace(/^./, (c) => c.toUpperCase()));
  }, []);
  // Tamanho e grade vão em style: não dependem de uma classe nova chegar no CSS (cache do Safari no dev).
  const tam = { width: 38, height: 38, flex: "0 0 38px" } as const;
  const redondo = "relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border border-linha bg-superficie text-tinta-2 shadow-[var(--sombra)] transition-colors hover:bg-rebaixo hover:text-tinta";
  return (
    // Três colunas iguais nas pontas: a pílula de tema fica sempre no centro exato da barra.
    <div className="mb-7 grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: "center", minHeight: 44 }}>
      <div className="flex min-w-0 items-center gap-3">
        <h1 className="truncate text-[18px] font-extrabold leading-[1.15] tracking-[-0.035em] sm:text-[22px] xl:text-[26px]">{titulo}</h1>
        <span className="hidden h-[30px] tabular-nums shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-linha bg-superficie px-3 text-[13px] font-semibold text-tinta-2 shadow-[var(--sombra)] xl:inline-flex">
          <Calendar className="h-3.5 w-3.5" />
          {hoje || " "}
        </span>
      </div>
      <PilulaTema className="inline-flex shrink-0" style={{ display: "inline-flex", justifySelf: "center" }} />
      <nav aria-label={tr("Atalhos")} className="flex min-w-0 items-center justify-end gap-2">
        <Link href="/atualizacoes" className={redondo} style={tam} title={novidade ? tr("Veja o que mudou nesta versão") : tr("Atualizações")} aria-label={novidade ? tr("Atualizações (tem coisa nova)") : tr("Atualizações")}>
          <Sparkles className="h-4 w-4" />
          {novidade && <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full border-2 border-superficie bg-[#e3ad35]" />}
        </Link>
        <Link href="/conversas" className={redondo} style={tam} title={tr("Conversas")} aria-label={tr("Conversas{0}", naoLidas ? tr(", {0} esperando resposta", naoLidas) : "")}>
          <MessagesSquare className="h-4 w-4" />
          {naoLidas > 0 && (
            <span className="num absolute -right-1 -top-1 grid h-[20px] min-w-[20px] place-items-center rounded-full bg-[#d9402b] px-1 text-[13px] font-semibold leading-none text-white">{naoLidas > 99 ? "99+" : naoLidas}</span>
          )}
        </Link>
      </nav>
    </div>
  );
}
