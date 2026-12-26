"use client";

import { tr } from "@/lib/i18n";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export type Tema = "claro" | "escuro";

/** Tema que está valendo agora: o escolhido ou, sem escolha, o do sistema. */
export function temaAtual(): Tema {
  if (typeof document === "undefined") return "claro";
  const t = document.documentElement.dataset.tema;
  if (t === "claro" || t === "escuro") return t;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro";
}

let vez = 0;
/** O tema já pedido que o navegador ainda não pôs na tela. */
let pedido: Tema | null = null;

/**
 * Troca o tema sem piscar: desliga as transições de cor (senão cada elemento muda num ritmo)
 * e, onde o navegador deixa, o tema novo se dissolve por cima do antigo.
 */
export function aplicarTema(t: Tema) {
  if (t === (pedido ?? temaAtual())) return;
  pedido = t;
  const raiz = document.documentElement;
  const minha = ++vez;
  const trocar = () => {
    if (minha === vez) pedido = null;
    raiz.dataset.tema = t;
    try {
      localStorage.setItem("garimpo:tema", t);
    } catch {
      /* sem armazenamento */
    }
    window.dispatchEvent(new CustomEvent("garimpo:tema", { detail: t }));
  };
  // Clicou de novo no meio da troca: só a última limpa a tela.
  const fim = () => requestAnimationFrame(() => requestAnimationFrame(() => minha === vez && raiz.classList.remove("sem-transicao", "tema-abrindo")));
  raiz.classList.add("sem-transicao");
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    trocar();
    return fim();
  }
  raiz.classList.add("tema-abrindo");
  document.startViewTransition(trocar).finished.finally(fim);
}

/** Acompanha o tema (troca pelo botão, por outra aba ou pelo sistema). */
export function useTema(): Tema {
  const [tema, setTema] = useState<Tema>("claro");
  useEffect(() => {
    const ler = () => setTema(temaAtual());
    ler();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    window.addEventListener("garimpo:tema", ler);
    window.addEventListener("storage", ler);
    mq.addEventListener("change", ler);
    return () => {
      window.removeEventListener("garimpo:tema", ler);
      window.removeEventListener("storage", ler);
      mq.removeEventListener("change", ler);
    };
  }, []);
  return tema;
}

/** Pílula de tema: lua e sol, o ativo preenchido. */
export function PilulaTema({ className = "inline-flex", style }: { className?: string; style?: React.CSSProperties }) {
  const tema = useTema();
  return (
    <div role="radiogroup" aria-label={tr("Tema")} className={`items-center gap-1 rounded-full border border-linha bg-superficie p-1 shadow-[var(--sombra)] ${className}`} style={style}>
      {(
        [
          ["escuro", tr("Tema escuro"), Moon],
          ["claro", tr("Tema claro"), Sun],
        ] as const
      ).map(([id, nome, Ic]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={tema === id}
          aria-label={nome}
          title={nome}
          onClick={() => aplicarTema(id)}
          className={`tema-botao grid h-8 w-8 place-items-center rounded-full transition-colors ${tema === id ? "bg-acao text-acao-texto" : "text-tinta-3 hover:text-tinta"}`}
        >
          <Ic className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  );
}
