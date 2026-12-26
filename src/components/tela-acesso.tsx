import { tr } from "@/lib/i18n";
import type { ReactNode } from "react";

import { MolduraComeco } from "@/components/comeco";
import { FundoGarimpo } from "@/components/fundo-garimpo";
import { Mascote } from "@/components/mascote";
import { periodoDoDia } from "@/lib/periodo";

/** Entrar e trocar a senha, na mesma cena da primeira conta. */
export function TelaAcesso({ nomeSistema, titulo, children }: { nomeSistema: string; titulo: string; children: ReactNode }) {
  return (
    <div className={`painel is-${periodoDoDia()} min-h-[100svh]`}>
      <FundoGarimpo />
      <MolduraComeco semIdioma>
        <div className="co-passo is-estreito">
          <div className="flex items-center gap-3">
            <Mascote tamanho={44} ladrilho />
            <span className="display text-[24px] tracking-[-0.035em] text-tinta">{nomeSistema}</span>
          </div>
          <h1>{titulo}</h1>
          <div className="co-caixa">{children}</div>
          <small>
            {tr("Projeto aberto, grátis para sempre. Feito por")}{" "}
            <a href="https://x.com/mongarde" target="_blank" rel="noreferrer" className="link">
              @mongarde
            </a>
          </small>
        </div>
      </MolduraComeco>
    </div>
  );
}
