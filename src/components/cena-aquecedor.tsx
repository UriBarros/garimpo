import { tr } from "@/lib/i18n";
import type { CSSProperties, ReactNode } from "react";

import { Mascote } from "@/components/mascote";

/** O pedaço de terra do garimpo onde fica o acampamento: em cima a barraca, a mina e o vagonete; embaixo, o corte com as camadas. */
export function Terreno() {
  return (
    <div className="aq-terra" aria-hidden>
      <svg viewBox="0 0 1200 330" preserveAspectRatio="xMidYMin slice">
        <defs>
          <clipPath id="aq-corte">
            <path d="M14 112c60-22 150-14 250-16 120-3 210 14 336 14s226-14 330-22c110-8 190 0 256 22l-8 58-30 34-22 44-64 20-46 34-120 4-90 22-140-10-120 16-150-22-130 4-80-32-90-6-46-46-28-46Z" />
          </clipPath>
        </defs>
        <g className="gz-pinho">
          {[[64, 104, 0.8], [330, 100, 0.62], [392, 104, 0.86], [778, 104, 0.7], [1150, 100, 0.82]].map(([x, y, e]) => (
            <path key={x} transform={`translate(${x} ${y}) scale(${e})`} d="M0-88 20-52H11L28-24H16L36 4H-36L-16-24h-12L-11-52h-9ZM-4 4h8v14h-8Z" />
          ))}
        </g>
        {/* barraca */}
        <path className="aq-lona" d="M124 106 204 22l84 82Z" />
        <path className="aq-lona is-lado" d="m204 22 84 82h-40Z" />
        <path className="gz-boca" d="m186 106 20-52 20 51Z" />
        <path className="gz-corda" d="M204 22 104 110M204 22l112 82" />
        <g transform="translate(0 -13)">
        {/* boca da mina */}
        <path className="gz-t1" d="M900 98c30-60 74-84 128-82 50 2 82 40 104 84Z" />
        <circle className="gz-luz" cx="1020" cy="66" r="62" />
        <path className="gz-boca" d="M982 100V60c0-22 16-34 38-34s38 12 38 34v40Z" />
        <path className="gz-madeira" d="M972 102V36h11v66Zm86 0V36h11v66ZM962 26h116v12H962Z" />
        <path className="gz-lampada" d="M1019 38h2v10h-2Zm-5 10h12l3 15h-18Z" />
        <path className="gz-trilho" d="M800 110c60 0 110-6 180-9h40" />
        <path className="gz-trilho is-dormente" d="M800 114c60 0 110-6 180-9h36" />
        <path className="gz-ouro" d="m848 74 10-12 12 2 8-8 14 6 10-2 10 14Z" />
        <path className="gz-ferro" d="M842 72h76l-10 26h-56Z" />
        <circle className="gz-roda" cx="862" cy="102" r="7" />
        <circle className="gz-roda" cx="899" cy="101" r="7" />
        </g>
        <g clipPath="url(#aq-corte)">
          <path className="gz-t1" d="M0 70h1200v260H0Z" />
          <path className="gz-t2" d="M0 156c180-22 300 12 470 4s300-26 470-10 160 16 260 0v180H0Z" />
          <path className="gz-t3" d="M0 250c220 18 380-16 600-8s420 30 600 4v84H0Z" />
          <rect className="aq-pontos" x="0" y="80" width="1200" height="250" />
          <path className="gz-pedra" d="m150 136 22-12 26 8 4 18-30 8-24-8Zm330 130 18-14 24 6 2 16-22 8Zm520-132 20-8 22 10-6 16-26 2Zm-340 138 16-8 14 8-6 12h-18Z" />
        </g>
      </svg>
    </div>
  );
}

/** Uma folha da fogueira. O que se mexe é a folha inteira, então o navegador não redesenha nada. */
function Folha({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <svg className={className} viewBox="0 0 320 290" aria-hidden>
      {children}
    </svg>
  );
}

const CHIP = "M122 46h50a10 10 0 0 1 7 3l22 22a10 10 0 0 1 3 7v82a12 12 0 0 1-12 12h-70a12 12 0 0 1-12-12V58a12 12 0 0 1 12-12Z";
const CHAMAS = [
  ["#e5391f", "M160 262c-40 0-54-26-46-50 5-15 15-20 17-38 13 7 17 17 17 26 7-9 9-24 6-42 24 13 33 34 32 50 5-3 8-9 8-16 13 14 18 29 13 45-6 17-23 25-47 25Z"],
  ["#f28a25", "M160 262c-26 0-36-17-31-33 3-10 11-14 13-26 9 6 11 13 11 19 6-7 8-15 6-27 16 10 23 24 22 35 4-2 5-6 6-10 8 10 10 20 7 29-4 9-16 13-34 13Z"],
  ["#ffd766", "M160 262c-15 0-21-9-19-19 2-8 9-11 12-22 12 7 20 17 20 28 0 8-5 13-13 13Z"],
];

/** O chip pendurado na fogueira. */
export function Acampamento({ dia, aceso, calor }: { dia: number; aceso: boolean; calor: number }) {
  const c = Math.min(1, Math.max(0, calor));
  const topo = 158 - c * 108;
  return (
    <div className="aq-fogo" role="img" aria-label={aceso ? tr("Chip no dia {0}, esquentando na fogueira", dia) : tr("Chip pendurado na fogueira apagada")} style={{ "--calor": 0.42 + c * 0.58 } as CSSProperties}>
      {aceso && <i className="aq-clarao" />}
      <Folha>
        <g className="aq-tripe">
          <path d="M160 12 62 266M160 12l98 254" />
          <path d="m152 2 16 20M168 2l-16 20" />
        </g>
      </Folha>
      <Folha className="aq-pendura">
        <defs>
          <linearGradient id="aq-brasa" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#c32f19" />
            <stop offset="1" stopColor="#dd7a1f" />
          </linearGradient>
          <linearGradient id="aq-ouro" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f8dc8c" />
            <stop offset="1" stopColor="#c98f22" />
          </linearGradient>
          <clipPath id="aq-chip">
            <path d={CHIP} />
          </clipPath>
        </defs>
        <path d="M160 14v32" stroke="#e8d9b5" strokeWidth="3" />
        <g clipPath="url(#aq-chip)">
          <rect x="106" y="42" width="102" height="134" fill="#2b313c" />
          {aceso && <path d={`M40 ${topo}q15 -7 30 0t30 0t30 0t30 0t30 0t30 0t30 0V180H40Z`} fill="url(#aq-brasa)" stroke="#f3bd45" strokeWidth="2.5" />}
        </g>
        <path d={CHIP} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2" />
        <text x="157" y="74" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="600">
          {tr("dia")}
        </text>
        <text x="157" y="114" textAnchor="middle" fill="#fff" fontSize="42" fontWeight="600" letterSpacing="-2" className="display">
          {dia}
        </text>
        <g transform="translate(135 126)">
          <rect width="44" height="34" rx="7" fill="url(#aq-ouro)" />
          <path d="M0 11h14v12H0M44 11H30v12h14M14 0v34M30 0v34" fill="none" stroke="#7a5310" strokeOpacity=".65" strokeWidth="1.5" />
        </g>
      </Folha>
      {aceso && (
        <div className="aq-chamas">
          {CHAMAS.map(([cor, d]) => (
            <Folha key={cor}>
              <path fill={cor} d={d} />
            </Folha>
          ))}
        </div>
      )}
      <Folha>
        <path d="m108 270 96-20M212 270l-96-20" stroke={aceso ? "#7a4524" : "#6b5646"} strokeWidth="15" strokeLinecap="round" />
        <path d="m108 270 2-.4M212 270l-2-.4" stroke="#d9a878" strokeWidth="9" strokeLinecap="round" />
        {[84, 104, 128, 192, 216, 236].map((x, i) => (
          <ellipse key={x} cx={x} cy={278 - (i % 2) * 2} rx={12 - (i % 3)} ry="7" className="aq-pedra" />
        ))}
      </Folha>
    </div>
  );
}

/** O veio dos dias: uma pepita por dia, maior quando libera mais contatos. A bateia cava no dia de hoje. */
export function Trilha({ rampa, dia, aceso, rotulos }: { rampa: number[]; dia: number; aceso: boolean; rotulos: string[] }) {
  const maior = Math.max(1, ...rampa);
  const hoje = Math.min(dia, rampa.length);
  return (
    <div className="aq-trilha" role="img" aria-label={tr("Veio de {0} dias. Primeiro contato liberado a partir do dia {1}, subindo até {2} por dia.", rampa.length, rampa.findIndex(Boolean) + 1, maior)}>
      {rampa.map((l, i) => {
        const d = i + 1;
        const y = Math.round(Math.sin(i * 0.62) * 9);
        return (
          <span key={d} className={`aq-pepita ${aceso && d < hoje ? "is-ouro" : ""} ${d === hoje ? "is-hoje" : ""}`} style={{ translate: `0 ${y}px` }} title={tr("{0} · {1} primeiro contato", rotulos[i], l ? tr("até {0}", l) : tr("nenhum"))}>
            {d === hoje ? (
              <Mascote tamanho={54} estado={aceso ? "working" : "idle"} humor={aceso ? "happy" : "neutral"} />
            ) : (
              <svg viewBox="-15 -14 30 28" style={{ width: 12 + (l / maior) * 16 }} aria-hidden>
                <path d="m-13 2 6-11 11-3 10 7 1 10-9 8-13-1Z" />
                <path d="m-7-9 11-3-3 8-9 3Z" />
              </svg>
            )}
          </span>
        );
      })}
    </div>
  );
}
