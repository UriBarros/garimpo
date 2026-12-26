import { CANTOS, LETRAS, PALETAS } from "@/lib/mistura";

/**
 * A página do produto: serve para qualquer coisa que se venda. Três desenhos com as mesmas
 * paletas e letras do misturador. O conteúdo é só o que o dono escreveu: nada inventado.
 */
const zap = `{{#meu_whatsapp_link}}<a class="b b1" href="{{meu_whatsapp_link}}" target="_blank" rel="noopener">Quero este</a>{{/meu_whatsapp_link}}`;
const link = `{{#produto_link}}<a class="b b2" href="{{produto_link}}" target="_blank" rel="noopener">Ver mais</a>{{/produto_link}}`;
const preco = `{{#produto_preco}}<p class="preco">{{produto_preco}}</p>{{/produto_preco}}`;
const texto = `{{#produto_descricao}}<p class="texto">{{produto_descricao}}</p>{{/produto_descricao}}`;
const foto = `{{#produto_foto}}<div class="foto"><img src="{{produto_foto}}" alt="{{produto}}"></div>{{/produto_foto}}`;
const para = `<p class="para">Separado para {{nome}}</p>`;

export const DESENHOS_VITRINE: Record<string, string> = {
  balcao: `<main class="v-balcao">${foto}<div>${para}<h1>{{produto}}</h1>${texto}${preco}<div class="acoes">${zap}${link}</div></div></main>`,
  cartaz: `<main class="v-cartaz"><div class="chapa">${para}<h1>{{produto}}</h1>${preco}</div>${foto}<div class="pe">${texto}<div class="acoes">${zap}${link}</div></div></main>`,
  palco: `<main class="v-palco">${para}<h1>{{produto}}</h1>${foto}${texto}${preco}<div class="acoes">${zap}${link}</div></main>`,
};

export function montarVitrine(semente: number): string {
  const vez = (n: number, sal: number) => Math.floor(((Math.imul(semente ^ sal, 2654435761) >>> 0) / 4294967296) * n);
  const p = PALETAS[vez(PALETAS.length, 11)];
  const l = LETRAS[vez(LETRAS.length, 23)];
  const c = CANTOS[vez(CANTOS.length, 37)];
  const nomes = Object.keys(DESENHOS_VITRINE);
  const d = nomes[vez(nomes.length, 53)];
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{produto}}</title>
<style>${l.css}
:root{--bg:${p.bg};--bg2:${p.bg2};--tx:${p.tx};--tx2:${p.tx2};--ac:${p.ac};--at:${p.at};--fd:${l.titulo};--fb:${l.corpo};--p:${l.peso};--ap:${l.aperto};--r:${c.r};--rb:${c.b}}
*{box-sizing:border-box;margin:0;padding:0}html{-webkit-text-size-adjust:100%}body{min-height:100vh;display:flex;flex-direction:column;background:var(--bg);color:var(--tx);font:18px/1.55 var(--fb),system-ui,sans-serif;-webkit-font-smoothing:antialiased}
main{flex:1;width:min(1180px,100%);margin:auto;padding:clamp(28px,6vw,88px) 22px}h1{font:var(--p) clamp(42px,7.4vw,96px)/.99 var(--fd),system-ui,sans-serif;letter-spacing:var(--ap);text-wrap:balance;overflow-wrap:break-word}
.para{font-weight:600;color:var(--tx2)}.texto{max-width:56ch;font-size:clamp(18px,1.7vw,21px);white-space:pre-line;color:var(--tx2);overflow-wrap:anywhere}.preco{font:var(--p) clamp(30px,4vw,50px)/1.1 var(--fd),system-ui,sans-serif;letter-spacing:var(--ap)}
.foto{overflow:hidden;border-radius:var(--r);background:var(--bg2)}.foto img{display:block;width:100%;height:100%;object-fit:cover}
.acoes{display:flex;flex-wrap:wrap;gap:10px}.b{display:inline-flex;align-items:center;justify-content:center;min-height:58px;padding:0 30px;border-radius:var(--rb);font-weight:600;text-decoration:none;color:inherit}.b1{background:var(--ac);color:var(--at)}.b2{box-shadow:inset 0 0 0 1.5px currentColor}.b:focus-visible{outline:3px solid var(--tx);outline-offset:3px}
.v-balcao{display:grid;align-items:center;gap:clamp(28px,5vw,76px)}.v-balcao:has(.foto){grid-template-columns:1fr 1fr}.v-balcao>.foto{aspect-ratio:4/5}.v-balcao>div:last-child{display:grid;gap:24px;min-width:0}.v-balcao:has(.foto) h1{font-size:clamp(40px,5.4vw,76px)}
.v-cartaz{display:grid;gap:14px}.chapa{display:grid;gap:20px;padding:clamp(30px,6vw,76px);border-radius:var(--r);background:var(--ac);color:var(--at)}.chapa .para{color:inherit}.v-cartaz>.foto{aspect-ratio:16/8}.v-cartaz .pe{display:grid;grid-template-columns:1.4fr auto;gap:28px 50px;align-items:end;padding:clamp(22px,3vw,40px) 0}
.v-palco{display:grid;justify-items:center;gap:24px;text-align:center;align-content:center}.v-palco>.foto{width:min(820px,100%);aspect-ratio:16/10}.v-palco .acoes{justify-content:center}
@media(max-width:760px){.v-balcao:has(.foto),.v-cartaz .pe{grid-template-columns:minmax(0,1fr)}.v-balcao>.foto,.v-cartaz>.foto,.v-palco>.foto{aspect-ratio:1}.b{width:100%}}
</style>
</head>
<body>
${DESENHOS_VITRINE[d]}
</body>
</html>`;
}
