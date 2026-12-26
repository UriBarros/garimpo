import "server-only";

import { EventEmitter } from "node:events";

import type { Digitando, Presenca } from "@/lib/whatsapp/contrato";

/** O que aparece na tela na hora: mensagem nova, reação, tique, ligação e quem está digitando. A tela escuta em /api/ao-vivo. */
export type LigacaoNaTela = { id: string; nome: string; foto: string | null; video: boolean; href: string; recusavel: boolean };
export type AoVivo = { tipo: "mensagem" } | { tipo: "ligacao"; ligacao: LigacaoNaTela } | { tipo: "ligacao_fim"; id: string } | ({ tipo: "presenca" } & Presenca) | { tipo: "ia"; negocioId: string; estado: Digitando | null } | { tipo: "fim" };

const g = globalThis as unknown as { aoVivoGarimpo?: EventEmitter };
function central() {
  if (g.aoVivoGarimpo) return g.aoVivoGarimpo;
  const e = (g.aoVivoGarimpo = new EventEmitter());
  e.setMaxListeners(200);
  // Aba aberta não pode segurar o desligamento do servidor.
  for (const s of ["SIGTERM", "SIGINT"] as const) process.once(s, () => e.emit("x", { tipo: "fim" }));
  return e;
}

export const avisarTela = (a: AoVivo) => void central().emit("x", a);

export function escutar(fn: (a: AoVivo) => void) {
  central().on("x", fn);
  return () => void central().off("x", fn);
}
