"use client";

import { tr } from "@/lib/i18n";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import { Mascote } from "@/components/mascote";

/**
 * A cena da conexão, dentro da gaveta: o QR é lido, se desfaz em pepitas, elas caem na bateia
 * e o número aparece. Toca uma vez por conexão; clicar na bateia toca de novo.
 */

const LADO = 9;
/** Desenho de QR com os três cantos; o resto é sorteado sempre igual, para o servidor e o navegador baterem. */
const PEPITAS = Array.from({ length: LADO * LADO }, (_, i) => {
  const x = i % LADO;
  const y = Math.floor(i / LADO);
  const canto = (x < 3 && y < 3) || (x > 5 && y < 3) || (x < 3 && y > 5);
  const miolo = [1, 7].includes(x) && [1, 7].includes(y);
  const sorte = (i * 7919 + 13) % 17;
  return { x, y, sorte, tem: canto ? !miolo : sorte > 7 };
}).filter((p) => p.tem);

const JA_TOCOU = "garimpo.conexao";

export function ConexaoWhatsapp({ estado, qr, numero, historico, children }: { estado: string; qr: string | null; numero: string | null; historico?: { conversas: number; chegando: boolean }; children: ReactNode }) {
  const [festa, setFesta] = useState(0);
  const conectado = estado === "conectado";
  const lendo = estado === "aguardando_qr" && !!qr;

  useEffect(() => {
    // Queda rápida e volta não é conexão nova: só um QR ou um "desconectar" libera outra festa.
    try {
      if (estado === "aguardando_qr" || estado === "desconectado") localStorage.removeItem(JA_TOCOU);
      if (!conectado || localStorage.getItem(JA_TOCOU)) return;
      localStorage.setItem(JA_TOCOU, "1");
    } catch {
      if (!conectado) return;
    }
    setFesta(1);
  }, [estado, conectado]);

  return (
    <div className="cx">
      <div key={festa} className={`cx-cena hachura h-ouro ${conectado ? "is-conectado" : lendo ? "is-lendo" : ""} ${festa ? "is-festa" : ""}`}>
        {lendo ? (
          <div className="cx-qr">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={tr("QR code do WhatsApp")} width={250} height={250} />
            <i aria-hidden />
          </div>
        ) : (
          <>
            {festa > 0 && (
              <div className="cx-pepitas" aria-hidden>
                {PEPITAS.map((p) => (
                  <i key={`${p.x}-${p.y}`} style={{ "--x": p.x - 4, "--y": p.y, "--s": p.sorte } as CSSProperties} />
                ))}
              </div>
            )}
            <button type="button" className="cx-bateia" onClick={() => conectado && setFesta((n) => n + 1)} disabled={!conectado} aria-label={tr("Ver a animação de novo")}>
              <span aria-hidden />
              <span aria-hidden />
              <Mascote tamanho={132} vivo humor={conectado ? "happy" : "neutral"} estado={conectado ? "idle" : estado === "reconectando" ? "working" : "waiting"} />
            </button>
          </>
        )}
      </div>
      <div className="cx-texto" role="status">
        {conectado ? (
          <>
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="m5 12.5 4.6 4.6L19 7.6" pathLength={1} />
            </svg>
            <strong>{tr("Conectado")}</strong>
            {numero && <span className="num">{numero}</span>}
            {!!historico?.conversas && (
              <p>
                {tr("{0} {1} junto{2}", historico.conversas, historico.conversas === 1 ? tr("conversa veio") : tr("conversas vieram"), historico.chegando ? tr(", chegando mais…") : ".")}
              </p>
            )}
          </>
        ) : estado === "reconectando" ? (
          <strong>{tr("Conectando…")}</strong>
        ) : lendo ? (
          <p>{tr("No celular: WhatsApp → Aparelhos conectados → Conectar aparelho.")}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}
