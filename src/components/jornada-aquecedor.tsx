"use client";

import { tr } from "@/lib/i18n";
import { Camera, Check, Flame, ListChecks, MessagesSquare, MoonStar, type LucideIcon } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";

const ICONES: Record<string, LucideIcon> = { quieto: MoonStar, foto: Camera, conversa: MessagesSquare, leve: Flame, lista: ListChecks };

export type EtapaJornada = { id: string; nome: string; quando: string; estado: "feita" | "agora" | "depois" | "sempre"; travada: boolean; tarefas: { id: string; texto: string }[] };

/** A jornada em leque: a etapa escolhida abre e as outras viram abas coloridas. */
export function JornadaAquecedor({ etapas, feitos, inicial, marcar }: { etapas: EtapaJornada[]; feitos: string[]; inicial: number; marcar: (tarefa: string, feito: boolean) => Promise<void> }) {
  const [aberta, setAberta] = useState(inicial);
  const [, iniciar] = useTransition();
  const [marcados, trocar] = useOptimistic(feitos, (atual: string[], t: string) => (atual.includes(t) ? atual.filter((x) => x !== t) : [...atual, t]));

  return (
    <ol className="aq-leque">
      {etapas.map((e, i) => {
        const on = i === aberta;
        const I = ICONES[e.id] ?? Flame;
        const prontos = e.tarefas.filter((t) => marcados.includes(t.id)).length;
        return (
          <li key={e.id} className={`aq-etapa is-${e.id} ${on ? "is-on" : ""}`} aria-current={e.estado === "agora" ? "step" : undefined}>
            <button type="button" className="aq-etapa-t" aria-expanded={on} onClick={() => setAberta(i)}>
              <i>
                <I size={19} strokeWidth={1.8} aria-hidden />
              </i>
              <span>
                <small>{e.estado === "agora" ? tr("Você está aqui") : e.quando}</small>
                <strong>{e.nome}</strong>
              </span>
              <em aria-label={tr("{0} de {1} passos feitos", prontos, e.tarefas.length)}>{prontos === e.tarefas.length ? <Check size={15} strokeWidth={3} aria-hidden /> : `${prontos}/${e.tarefas.length}`}</em>
            </button>
            <div className="aq-etapa-c" inert={!on}>
              <div>
                <ul>
                  {e.tarefas.map((t) => {
                    const ok = marcados.includes(t.id);
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={ok}
                          disabled={e.travada}
                          onClick={() =>
                            iniciar(async () => {
                              trocar(t.id);
                              await marcar(t.id, !ok);
                            })
                          }
                        >
                          <span>{ok && <Check size={14} strokeWidth={3.2} aria-hidden />}</span>
                          {t.texto}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {e.travada && <p className="aq-trava">{/^(Dia|Sempre)/.test(e.quando) ? tr("Ligue o aquecedor para marcar.") : tr("Abre em {0}.", e.quando)}</p>}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
