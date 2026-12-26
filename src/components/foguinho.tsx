import { Flame } from "lucide-react";

import type { Interesse } from "@/lib/interesse";

const ESTILO = {
  1: { cor: "#d98a1f", fundo: "color-mix(in srgb, #d98a1f 12%, transparent)", miolo: "none" },
  2: { cor: "#e8691c", fundo: "color-mix(in srgb, #e8691c 15%, transparent)", miolo: "color-mix(in srgb, #e8691c 38%, transparent)" },
  3: { cor: "#e5391f", fundo: "color-mix(in srgb, #e5391f 16%, transparent)", miolo: "#e5391f" },
} as const;

/** Chama do interesse: contorno, meio cheia ou cheia, conforme o que a pessoa fez na prévia. */
export function Foguinho({ interesse, soIcone = false }: { interesse: Interesse; soIcone?: boolean }) {
  const e = ESTILO[interesse.nivel];
  return (
    <span title={interesse.rotulo} className={`inline-flex shrink-0 items-center gap-1 rounded-full text-[13px] font-semibold ${soIcone ? "p-1" : "py-0.5 pl-1.5 pr-2"}`} style={{ color: e.cor, background: e.fundo }}>
      <Flame aria-hidden className="h-3.5 w-3.5" strokeWidth={2.2} style={{ fill: e.miolo }} />
      <span className={soIcone ? "sr-only" : ""}>{interesse.rotulo}</span>
    </span>
  );
}
