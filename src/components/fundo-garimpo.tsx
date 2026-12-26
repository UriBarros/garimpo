import { CURVAS, CURVAS_MESTRAS } from "@/lib/curvas-de-nivel";

const PEPITAS = [[118, 232, 1.1], [330, 262, 0.8], [468, 214, 1.3], [642, 276, 1], [806, 226, 0.9], [958, 262, 1.4], [1104, 218, 0.8], [1236, 280, 1.1], [1404, 236, 1.5], [1530, 272, 0.9]];
const PINHOS = [[36, 118, 0.9], [88, 114, 0.62], [372, 120, 0.7], [842, 112, 0.8], [894, 116, 0.55], [1078, 106, 0.66]];
const ESTACAS = [[430, 122], [760, 118], [1010, 112]];

/**
 * O garimpo por trás do painel: o mapa de prospecção no céu e, embaixo, o terreno
 * em corte, com o veio de ouro, a bateia na beira do rio e a boca da mina.
 * Tudo parado, e o terreno é o fim da página: nunca passa por trás do texto.
 */
export function FundoGarimpo() {
  return (
    <div className="gz" aria-hidden>
      <div className="gz-ceu">
      <svg className="gz-mapa" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMin slice">
        <path className="gz-curva" d={CURVAS} />
        <path className="gz-curva is-mestra" d={CURVAS_MESTRAS} />
        <path className="gz-rota" d="M338 60C420 30 480 20 610 26S1010 10 1180 40 1540 56 1462 140" />
        {[[338, 60], [820, 21], [1180, 40]].map(([x, y]) => (
          <circle key={x} className="gz-ponto" cx={x} cy={y} r="5" />
        ))}
        <path className="gz-x" d="m1452 130 20 20m0-20-20 20" />
      </svg>
      </div>

      <svg className="gz-chao" viewBox="0 0 1600 320" preserveAspectRatio="xMaxYMax slice">
        <path className="gz-longe" d="M0 118 150 52l96 44 140-74 120 70 96-34 170 58 150-76 118 62 160-88 130 58 120-46 150 70v90H0Z" />
        <g className="gz-pinho">
          {PINHOS.map(([x, y, s]) => (
            <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0-88 20-52H11L28-24H16L36 4H-36L-16-24h-12L-11-52h-9ZM-4 4h8v14h-8Z" />
          ))}
        </g>
        {/* o morro da mina e as camadas da terra */}
        <path className="gz-t1" d="M0 126c140-14 250 2 380-4 60-3 84 14 170 14s110-18 190-18c150 0 260-8 370-14 90-6 110-54 190-74 90-22 200-14 300 6v284H0Z" />
        <path className="gz-t2" d="M0 188c180-22 300 14 470 6s300-30 470-14 300 30 660-16v156H0Z" />
        <path className="gz-t3" d="M0 252c220 20 380-18 600-8s420 34 620 10 260-14 380-4v70H0Z" />
        <path className="gz-pedra" d="m246 226 22-12 26 8 4 18-30 8-24-8Zm474 26 18-14 24 6 2 16-22 8Zm330-44 20-8 22 10-6 16-26 2Zm-878 58 16-8 14 8-6 12h-18Zm1312-54 18-10 20 8-2 14-24 4Z" />
        {/* o veio */}
        <path className="gz-veio" d="M0 236c70-18 116 8 190-6s120 40 214 22 96-50 176-34 110 58 206 40 90-40 176-26 128 34 214 6 122 28 206 12 120-36 218-22" />
        <path className="gz-veio is-fino" d="M404 252c34 22 40 34 88 40M786 258c30-30 70-26 96-54M1176 238c20 28 58 26 84 52M580 218c18-22 50-20 66-38" />
        {PEPITAS.map(([x, y, s]) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
            <path className="gz-ouro" d="m-13 2 6-11 11-3 10 7 1 10-9 8-13-1Z" />
            <path className="gz-brilho" d="m-7-9 11-3-3 8-9 3Z" />
          </g>
        ))}
        {/* o rio e a bateia */}
        <path className="gz-rio" d="M524 134c40 6 150 6 188-10-10 22-44 34-94 34s-84-8-94-24Z" />
        <path className="gz-onda" d="M560 142h34m18 4h46m-20-10h30" />
        <path className="gz-ferro" d="M566 122h92c-6 16-22 22-46 22s-40-6-46-22Z" />
        <ellipse className="gz-ouro" cx="612" cy="122" rx="38" ry="5" />
        {/* estacas do terreno demarcado */}
        <path className="gz-corda" d="M430 96q165 30 330-4 125 26 250-8" />
        {ESTACAS.map(([x, y]) => (
          <g key={x}>
            <path className="gz-madeira" d={`M${x - 2} ${y - 40}h4v44h-4Z`} />
            <path className="gz-bandeira" d={`M${x + 2} ${y - 40}l22 7-22 8Z`} />
          </g>
        ))}
        {/* trilho, vagonete e a boca da mina */}
        <path className="gz-trilho" d="M1096 107c70-2 110-8 150-12h140" />
        <path className="gz-trilho is-dormente" d="M1100 111c70-2 108-8 148-12h136" />
        <g className="gz-vagao">
          <path className="gz-ouro" d="m1150 74 10-12 12 2 8-8 14 6 10-2 10 14Z" />
          <path className="gz-ferro" d="M1144 72h76l-10 26h-56Z" />
          <circle className="gz-roda" cx="1164" cy="102" r="7" />
          <circle className="gz-roda" cx="1201" cy="100" r="7" />
        </g>
        <circle className="gz-luz" cx="1400" cy="50" r="86" />
        <path className="gz-boca" d="M1352 98V44c0-26 22-40 48-40s48 14 48 40v54Z" />
        <path className="gz-madeira" d="M1340 98V20h12v78Zm108 0V20h12v78ZM1330 8h140v14h-140Z" />
        <path className="gz-lampada" d="M1399 22h2v12h-2Zm-6 12h14l3 18h-20Z" />
        {/* picareta fincada */}
        <path className="gz-madeira" d="m1289 34 5-2 18 66-6 2Z" />
        <path className="gz-ferro" d="M1262 46c14-16 36-22 60-16-20 0-42 6-60 16Z" />
      </svg>
    </div>
  );
}
