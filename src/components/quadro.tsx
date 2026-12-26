"use client";

import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";

import { moverCartao } from "@/acoes/operacao";
import { Avatar } from "@/components/ui";
import { Foguinho } from "@/components/foguinho";
import { rotuloMidia } from "@/components/whatsapp";
import { ETAPAS } from "@/lib/etapas";
import type { Interesse } from "@/lib/interesse";

export type Cartao = { id: string; nome: string; cidade: string | null; etapa: string; ultimo: string | null; quando: string; valor: string | null; alerta: string | null; interesse: Interesse | null };

/** Esteira: arrasta o cartão entre colunas (no celular, troca pela lista de etapas). */
export function Quadro({ cartoes }: { cartoes: Cartao[] }) {
  const router = useRouter();
  const [, iniciar] = useTransition();
  const [lista, mover] = useOptimistic(cartoes, (atual, { id, etapa }: { id: string; etapa: string }) => atual.map((c) => (c.id === id ? { ...c, etapa } : c)));
  const [sobre, setSobre] = useState<string | null>(null);

  const soltar = (id: string, etapa: string) => {
    if (lista.find((c) => c.id === id)?.etapa === etapa) return;
    // Fechou: pergunta por quanto. Sem o valor, a venda não entraria nos números.
    if (etapa === "FECHADO") return router.push(`/negocios/${id}?fechar=1`);
    iniciar(async () => {
      mover({ id, etapa });
      await moverCartao(id, etapa);
    });
  };

  return (
    <div className="es-rola">
      <div className="es-faixa">
        {ETAPAS.map((e) => {
          const daqui = lista.filter((c) => c.etapa === e.id);
          return (
            <section
              key={e.id}
              aria-label={e.nome}
              onDragOver={(ev) => {
                ev.preventDefault();
                setSobre(e.id);
              }}
              onDragLeave={(ev) => !ev.currentTarget.contains(ev.relatedTarget as Node) && setSobre((s) => (s === e.id ? null : s))}
              onDrop={(ev) => {
                ev.preventDefault();
                setSobre(null);
                soltar(ev.dataTransfer.getData("text/plain"), e.id);
              }}
              className={`es-col is-${e.id} ${sobre === e.id ? "is-alvo" : ""}`}
            >
              <header>
                <h2>{e.nome}</h2>
                <strong>{daqui.length}</strong>
                <i className="es-no" aria-hidden />
              </header>
              {daqui.length > 0 && (
                <ol>
                  {daqui.map((c) => (
                    <li key={c.id} draggable onDragStart={(ev) => ev.dataTransfer.setData("text/plain", c.id)} className={`es-cartao ${c.interesse && c.interesse.nivel >= 2 ? "is-quente" : ""}`}>
                      <div className="es-cima">
                        <Avatar nome={c.nome} tamanho={30} />
                        {c.interesse && <Foguinho interesse={c.interesse} soIcone />}
                        <span>{c.quando}</span>
                      </div>
                      <Link href={`/negocios/${c.id}`} draggable={false}>
                        {c.nome}
                      </Link>
                      {c.cidade && <small>{c.cidade}</small>}
                      {c.valor && <strong className="text-ok">{c.valor}</strong>}
                      {c.alerta ? <p className="text-alerta">{c.alerta}</p> : c.ultimo && <p>{rotuloMidia(c.ultimo)?.nome ?? c.ultimo}</p>}
                      <select aria-label={tr("Mover {0} para", c.nome)} value={c.etapa} onChange={(ev) => soltar(c.id, ev.target.value)}>
                        {ETAPAS.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nome}
                          </option>
                        ))}
                      </select>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
