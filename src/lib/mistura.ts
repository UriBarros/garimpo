import { DESENHOS } from "@/lib/mistura-desenhos";
import { EXEMPLOS_RAMO, ramoDe, ramoPorId, RAMOS, type Ramo } from "@/lib/mistura-textos";

/**
 * Misturador: monta uma página inteira combinando seções prontas, sem IA e sem
 * gastar token. Cada seção tem vários desenhos, mas todos bebem das mesmas
 * variáveis (cor, fonte, canto), então qualquer combinação conversa entre si.
 *
 * Sem "server-only": a tela "Criar modelo" monta a página no navegador.
 */

export const PALETAS = [
  { id: "areia", nome: "Areia", bg: "#f6f1e7", bg2: "#ebe2d1", tx: "#1d1a14", tx2: "#5b5344", ac: "#a03d16", at: "#ffffff" },
  { id: "mata", nome: "Mata", bg: "#f1f4ec", bg2: "#dfe7d5", tx: "#14201a", tx2: "#4a5a4f", ac: "#1f6146", at: "#ffffff" },
  { id: "oceano", nome: "Oceano", bg: "#f0f5fa", bg2: "#dbe7f3", tx: "#0f1d2e", tx2: "#46586d", ac: "#14549c", at: "#ffffff" },
  { id: "ameixa", nome: "Ameixa", bg: "#f8f1f5", bg2: "#ecdce6", tx: "#25131f", tx2: "#634c5a", ac: "#8a2a62", at: "#ffffff" },
  { id: "sol", nome: "Sol", bg: "#fffaf0", bg2: "#fbe9bf", tx: "#201a0c", tx2: "#5f5439", ac: "#f2b51d", at: "#201a0c" },
  { id: "tijolo", nome: "Tijolo", bg: "#fbf3ef", bg2: "#f3dcd2", tx: "#27140f", tx2: "#67483e", ac: "#a83226", at: "#ffffff" },
  { id: "grafite", nome: "Grafite", bg: "#f4f4f3", bg2: "#e3e3e0", tx: "#161716", tx2: "#545653", ac: "#161716", at: "#ffffff" },
  { id: "noite", nome: "Noite", bg: "#12141c", bg2: "#1d212d", tx: "#f4f2ec", tx2: "#b5b6bf", ac: "#f0b93a", at: "#17130a" },
  { id: "esmeralda", nome: "Esmeralda", bg: "#0f1c19", bg2: "#182b27", tx: "#eef6f1", tx2: "#a9beb6", ac: "#7fdcae", at: "#08241a" },
  { id: "vinho", nome: "Vinho", bg: "#1f1016", bg2: "#301a23", tx: "#f9eef0", tx2: "#cdb0b8", ac: "#f2a08a", at: "#2c0f12" },
] as const;

const J = `@font-face{font-family:"Jakarta";src:url("/modelos/clinica/jakarta.woff2") format("woff2");font-weight:300 800;font-display:swap}`;
const I = `@font-face{font-family:"Inter Tight";src:url("/modelos/bento/inter-tight.woff2") format("woff2");font-weight:300 800;font-display:swap}`;
const S = `@font-face{font-family:"Instrument Serif";src:url("/modelos/editorial/instrument-serif.woff2") format("woff2");font-weight:400;font-display:swap}`;
const B = `@font-face{font-family:"Bricolage";src:url("/modelos/bento/bricolage.woff2") format("woff2");font-weight:300 800;font-display:swap}`;
export const LETRAS = [
  { id: "jakarta", nome: "Redonda", css: J, titulo: '"Jakarta"', corpo: '"Jakarta"', peso: 700, aperto: "-.04em" },
  { id: "serifa", nome: "Clássica", css: S + I, titulo: '"Instrument Serif"', corpo: '"Inter Tight"', peso: 400, aperto: "-.02em" },
  { id: "bricolage", nome: "Marcante", css: B + I, titulo: '"Bricolage"', corpo: '"Inter Tight"', peso: 700, aperto: "-.045em" },
  { id: "reta", nome: "Reta", css: I, titulo: '"Inter Tight"', corpo: '"Inter Tight"', peso: 600, aperto: "-.045em" },
] as const;

export const CANTOS = [
  { id: "reto", nome: "Reto", r: "2px", b: "4px" },
  { id: "macio", nome: "Macio", r: "20px", b: "14px" },
  { id: "redondo", nome: "Redondo", r: "34px", b: "99px" },
] as const;

export const SECOES = [
  { id: "topo", nome: "Topo", tipos: ["centro", "dividido", "cartaz", "moldura", "foto"] },
  { id: "servicos", nome: "Serviços", tipos: ["lista", "grade", "mosaico", "colunas"] },
  { id: "sobre", nome: "Sobre", tipos: ["lado", "frase", "ficha"] },
  { id: "passos", nome: "Como funciona", tipos: ["linha", "escada", "blocos"] },
  { id: "prova", nome: "Nota no Google", tipos: ["gigante", "faixa", "cartao"] },
  { id: "duvidas", nome: "Dúvidas", tipos: ["sanfona", "lado", "cartoes"] },
  { id: "contato", nome: "Contato", tipos: ["bloco", "dividido", "enorme"] },
] as const;
export type SecaoId = (typeof SECOES)[number]["id"];
/** Seções que podem trocar de lugar (topo abre, contato fecha). */
export type Receita = { ramo: string; paleta: string; letra: string; canto: string; texto: number; ordem: SecaoId[]; tipos: Record<SecaoId, string>; fora: SecaoId[] };

const MIOLOS: SecaoId[][] = [
  ["servicos", "sobre", "passos", "prova", "duvidas"],
  ["prova", "servicos", "passos", "sobre", "duvidas"],
  ["sobre", "servicos", "prova", "passos", "duvidas"],
  ["servicos", "passos", "prova", "sobre", "duvidas"],
];
/** Combinações de paleta que ficam estranhas num ramo (comida em azul, por exemplo) saem do sorteio, mas podem ser escolhidas à mão. */
const EVITA: Record<string, string[]> = { mesa: ["oceano", "grafite"], nutricao: ["oceano", "vinho", "grafite"], saude: ["vinho", "tijolo"], dente: ["vinho", "tijolo", "areia"], direito: ["sol"], pet: ["vinho", "grafite"] };

function dado(semente: number) {
  let s = semente >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tipos que dá para usar: topo com foto só onde o ramo tem foto. */
export const tiposDe = (secao: SecaoId, ramo: Ramo): readonly string[] => SECOES.find((s) => s.id === secao)!.tipos.filter((t) => t !== "foto" || ramo.fotos.length > 0);

/** Sorteia uma combinação. `presas` são as escolhas que a pessoa travou. */
export function sortear(ramoId: string, semente: number, presas: Partial<Receita> = {}): Receita {
  const r = dado(semente);
  const um = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const ramo = ramoPorId(ramoId);
  const tipos = Object.fromEntries(SECOES.map((s) => [s.id, um(tiposDe(s.id, ramo))])) as Record<SecaoId, string>;
  // Dois blocos parecidos seguidos cansam: a vizinhança troca de desenho.
  if (tipos.topo === "dividido" && tipos.sobre === "lado") tipos.sobre = um(["frase", "ficha"]);
  if (tipos.topo === "cartaz" && tipos.contato === "bloco") tipos.contato = um(["dividido", "enorme"]);
  if (tipos.servicos === "grade" && tipos.passos === "blocos") tipos.passos = um(["linha", "escada"]);
  if (tipos.duvidas === "cartoes" && tipos.servicos !== "lista") tipos.duvidas = um(["sanfona", "lado"]);
  const fora = new Set(EVITA[ramo.id] ?? []);
  return {
    ramo: ramo.id,
    paleta: um(PALETAS.filter((p) => !fora.has(p.id))).id,
    letra: um(LETRAS).id,
    canto: um(CANTOS).id,
    texto: Math.floor(r() * 1000),
    ordem: ["topo", ...um(MIOLOS), "contato"],
    fora: [],
    ...presas,
    tipos: { ...tipos, ...presas.tipos },
  };
}

/** Lê uma receita vinda de fora (formulário, banco) e só aceita o que existe. */
export function lerReceita(bruto: unknown): Receita | null {
  try {
    const x = (typeof bruto === "string" ? JSON.parse(bruto) : bruto) as Partial<Receita> | null;
    if (!x || typeof x !== "object" || !x.tipos) return null;
    const ramo = RAMOS.find((r) => r.id === x.ramo);
    if (!ramo || !PALETAS.some((p) => p.id === x.paleta) || !LETRAS.some((l) => l.id === x.letra) || !CANTOS.some((c) => c.id === x.canto)) return null;
    const ids = SECOES.map((s) => s.id);
    const ordem = Array.isArray(x.ordem) ? x.ordem : [];
    if (ordem.length !== ids.length || !ids.every((i) => ordem.includes(i)) || ordem[0] !== "topo" || ordem.at(-1) !== "contato") return null;
    if (!SECOES.every((s) => tiposDe(s.id, ramo).includes(x.tipos![s.id]))) return null;
    const fora = (Array.isArray(x.fora) ? x.fora : []).filter((s) => ids.includes(s) && s !== "topo" && s !== "contato");
    const texto = Math.abs(Math.trunc(Number(x.texto))) % 1000 || 0;
    return { ramo: ramo.id, paleta: x.paleta!, letra: x.letra!, canto: x.canto!, texto, ordem, tipos: Object.fromEntries(ids.map((i) => [i, x.tipos![i]])) as Receita["tipos"], fora };
  } catch {
    return null;
  }
}

export { EXEMPLOS_RAMO, ramoDe, ramoPorId, RAMOS };

// ------------------------------------------------------------ montagem

const svg = (d: keyof typeof DESENHOS, c = "") => `<svg class="ico ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DESENHOS[d]}</svg>`;
const zap = (t = "Falar no WhatsApp", c = "b1") => `{{#whatsapp_link}}<a class="b ${c}" href="{{whatsapp_link}}" target="_blank" rel="noopener">${svg("zap")}${t}</a>{{/whatsapp_link}}`;
const mapa = (c = "b2") => `{{#maps_link}}<a class="b ${c}" href="{{maps_link}}" target="_blank" rel="noopener">${svg("mapa")}Como chegar</a>{{/maps_link}}`;
const lugar = `{{categoria}}{{#cidade}} em {{cidade}}{{/cidade}}`;

/** Desenho do ramo quando não há foto: formas grandes nas cores da página, sempre com o símbolo do ramo. */
function arte(ramo: Ramo, n: number) {
  const f = [
    `<circle cx="210" cy="190" r="150" fill="var(--ac)"/><path d="M0 400a200 200 0 0 1 400 0Z" fill="var(--tx)" opacity=".9"/><circle cx="330" cy="76" r="34" fill="var(--tx)" opacity=".16"/>`,
    `<path d="M0 0h200v200H0Z" fill="var(--ac)"/><path d="M200 0a200 200 0 0 1 200 200H200Z" fill="var(--tx)" opacity=".9"/><path d="M0 200h200v200A200 200 0 0 1 0 200Z" fill="var(--tx)" opacity=".16"/><circle cx="300" cy="300" r="100" fill="var(--ac)" opacity=".55"/>`,
    `<path d="M0 400V210C70 130 150 130 210 190s120 60 190-10v220Z" fill="var(--ac)"/><path d="M0 400v-90c90-60 160-40 230 0s120 30 170 0v90Z" fill="var(--tx)" opacity=".9"/><circle cx="286" cy="98" r="58" fill="var(--ac)" opacity=".5"/>`,
  ][n % 3];
  const [x, y, cor] = [[210, 190, "var(--at)"], [100, 100, "var(--at)"], [286, 98, "var(--tx)"]][n % 3] as [number, number, string];
  return `<div class="arte" aria-hidden="true"><svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">${f}<g transform="translate(${x - 48} ${y - 48}) scale(4)" fill="none" stroke="${cor}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${DESENHOS[ramo.desenho]}</g></svg></div>`;
}

const imagem = (ramo: Ramo, n: number, prioridade = false) => {
  const f = ramo.fotos.length ? ramo.fotos[n % ramo.fotos.length] : null;
  return f ? `<div class="arte"><img src="${f}" alt="" ${prioridade ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></div>` : arte(ramo, n);
};

type Ctx = { ramo: Ramo; um: <T>(l: readonly T[]) => T; n: number };
const cab = (olho: string, titulo: string) => `<header class="cab"><p class="olho">${olho}</p><h2>${titulo}</h2></header>`;
const notaFrase = `{{#nota}}<p class="nota"><b>{{nota}}</b> no Google{{#avaliacoes}}, {{avaliacoes}} avaliações{{/avaliacoes}}</p>{{/nota}}`;

const DESENHO: Record<SecaoId, Record<string, (c: Ctx) => string>> = {
  topo: {
    centro: (c) => `<header class="topo t-centro"><p class="olho">${lugar}</p><h1>{{nome}}</h1><p class="lead">${c.um(c.ramo.chamadas)}</p><div class="acoes">${zap()}${mapa()}</div>${notaFrase}<div class="tira">${imagem(c.ramo, c.n, true)}${imagem(c.ramo, c.n + 1)}${imagem(c.ramo, c.n + 2)}</div></header>`,
    dividido: (c) => `<header class="topo t-dividido"><div><p class="olho">${lugar}</p><h1>{{nome}}</h1><p class="lead">${c.um(c.ramo.chamadas)}</p><div class="acoes">${zap()}${mapa()}</div>${notaFrase}</div>${imagem(c.ramo, c.n, true)}</header>`,
    cartaz: (c) => `<header class="topo t-cartaz"><div class="chapa"><p class="olho">${lugar}</p><h1>{{nome}}</h1><div class="pe"><p class="lead">${c.um(c.ramo.chamadas)}</p><div class="acoes">${zap("Falar no WhatsApp", "b3")}</div></div>${svg(c.ramo.desenho, "marca-d")}</div></header>`,
    moldura: (c) => `<header class="topo t-moldura">${c.ramo.fotos.length ? imagem(c.ramo, c.n, true) : `<div class="trio">${[0, 1, 2].map((i) => arte(c.ramo, c.n + i)).join("")}</div>`}<div class="placa"><p class="olho">${lugar}</p><h1>{{nome}}</h1><p class="lead">${c.um(c.ramo.chamadas)}</p><div class="acoes">${zap()}${mapa()}</div>${notaFrase}</div></header>`,
    foto: (c) => `<header class="topo t-foto">${imagem(c.ramo, c.n, true)}<div><p class="olho">${lugar}</p><h1>{{nome}}</h1><p class="lead">${c.um(c.ramo.chamadas)}</p><div class="acoes">${zap("Falar no WhatsApp", "b4")}</div></div></header>`,
  },
  servicos: {
    lista: (c) => `<section class="s-lista">${cab("Serviços", c.um(c.ramo.tituloServicos))}<ul>${c.ramo.servicos.map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join("")}</ul></section>`,
    grade: (c) => `<section class="s-grade fundo2">${cab("Serviços", c.um(c.ramo.tituloServicos))}<ul>${c.ramo.servicos.slice(0, 4).map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join("")}</ul></section>`,
    mosaico: (c) => `<section class="s-mosaico">${cab("Serviços", c.um(c.ramo.tituloServicos))}<ul>${c.ramo.servicos.slice(0, 4).map(([t, d], i) => `<li${i === 0 ? ' class="cor"' : ""}>${i === 0 ? svg(c.ramo.desenho) : ""}<h3>${t}</h3><p>${d}</p></li>`).join("")}<li class="img">${imagem(c.ramo, c.n + 3)}</li></ul></section>`,
    colunas: (c) => `<section class="s-colunas">${cab("Serviços", c.um(c.ramo.tituloServicos))}<ul>${c.ramo.servicos.slice(0, 4).map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join("")}</ul></section>`,
  },
  sobre: {
    lado: (c) => `<section class="o-lado">${imagem(c.ramo, c.n + 1)}<div>${cab("Sobre", c.um(c.ramo.sobre))}<p class="lead">{{nome}} atende{{#cidade}} em {{cidade}}{{/cidade}}. Se quiser saber mais, a conversa é direta com quem faz.</p>${zap("Tirar uma dúvida", "b2")}</div></section>`,
    frase: (c) => `<section class="o-frase fundo2">${svg(c.ramo.desenho)}<blockquote>${c.um(c.ramo.sobre)}</blockquote><p>{{nome}}{{#cidade}}, {{cidade}}{{/cidade}}</p></section>`,
    ficha: (c) => `<section class="o-ficha">${cab("Sobre", c.um(c.ramo.sobre))}<dl>{{#categoria}}<div><dt>O que é</dt><dd>{{categoria}}</dd></div>{{/categoria}}{{#cidade}}<div><dt>Cidade</dt><dd>{{cidade}}</dd></div>{{/cidade}}{{#endereco}}<div><dt>Endereço</dt><dd>{{endereco}}</dd></div>{{/endereco}}{{#telefone}}<div><dt>Telefone</dt><dd>{{telefone}}</dd></div>{{/telefone}}{{#nota}}<div><dt>No Google</dt><dd>Nota {{nota}}</dd></div>{{/nota}}</dl></section>`,
  },
  passos: {
    linha: (c) => `<section class="p-linha">${cab("Como funciona", "Simples do começo ao fim")}<ol>${c.ramo.passos.map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join("")}</ol></section>`,
    escada: (c) => `<section class="p-escada fundo2">${cab("Como funciona", "Três passos e pronto")}<ol>${c.ramo.passos.map(([t, d], i) => `<li><b>${i + 1}</b><div><h3>${t}</h3><p>${d}</p></div></li>`).join("")}</ol></section>`,
    blocos: (c) => `<section class="p-blocos">${cab("Como funciona", "O caminho é curto")}<ol>${c.ramo.passos.map(([t, d], i) => `<li><b>${i + 1}</b><h3>${t}</h3><p>${d}</p></li>`).join("")}</ol></section>`,
  },
  prova: {
    gigante: () => `{{#nota}}<section class="n-gigante"><strong>{{nota}}</strong><p>é a nota no Google{{#avaliacoes}}, em {{avaliacoes}} avaliações{{/avaliacoes}}.</p>{{#maps_link}}<a class="b b2" href="{{maps_link}}" target="_blank" rel="noopener">Ler no Google</a>{{/maps_link}}</section>{{/nota}}`,
    faixa: () => `{{#nota}}<section class="n-faixa fundo2"><p><b>{{nota}}</b><span>no Google</span></p>{{#avaliacoes}}<p><b>{{avaliacoes}}</b><span>avaliações</span></p>{{/avaliacoes}}{{#maps_link}}<a href="{{maps_link}}" target="_blank" rel="noopener">Ler as avaliações ${svg("seta")}</a>{{/maps_link}}</section>{{/nota}}`,
    cartao: () => `{{#nota}}<section class="n-cartao"><div><p class="estrelas" aria-hidden="true">★★★★★<i style="width:calc({{nota_numero}} / 5 * 100%)">★★★★★</i></p><h2>Nota {{nota}} no Google</h2>{{#avaliacoes}}<p>De quem já passou por aqui: {{avaliacoes}} avaliações.</p>{{/avaliacoes}}{{#maps_link}}<a class="b b3" href="{{maps_link}}" target="_blank" rel="noopener">Ver no Google</a>{{/maps_link}}</div></section>{{/nota}}`,
  },
  duvidas: {
    sanfona: (c) => `<section class="d-sanfona">${cab("Dúvidas", "Perguntas de sempre")}<div>${c.ramo.duvidas.map(([p, r], i) => `<details${i ? "" : " open"}><summary>${p}</summary><p>${r}</p></details>`).join("")}</div></section>`,
    lado: (c) => `<section class="d-lado fundo2"><div>${cab("Dúvidas", "Antes de chamar")}${zap("Perguntar agora", "b2")}</div><dl>${c.ramo.duvidas.map(([p, r]) => `<dt>${p}</dt><dd>${r}</dd>`).join("")}</dl></section>`,
    cartoes: (c) => `<section class="d-cartoes">${cab("Dúvidas", "O que mais perguntam")}<ul>${c.ramo.duvidas.map(([p, r]) => `<li><h3>${p}</h3><p>${r}</p></li>`).join("")}</ul></section>`,
  },
  contato: {
    bloco: (c) => `<section class="c-bloco"><div class="chapa"><h2>${c.um(c.ramo.fechos)}</h2><div class="acoes">${zap("Falar no WhatsApp", "b3")}${mapa("b5")}</div>{{#endereco}}<p>{{endereco}}</p>{{/endereco}}</div></section>`,
    dividido: (c) => `<section class="c-dividido fundo2"><div><h2>${c.um(c.ramo.fechos)}</h2><div class="acoes">${zap()}</div></div><dl>{{#telefone}}<div><dt>Telefone</dt><dd><a href="{{tel_link}}">{{telefone}}</a></dd></div>{{/telefone}}{{#endereco}}<div><dt>Endereço</dt><dd>{{endereco}}</dd></div>{{/endereco}}{{#maps_link}}<div><dt>Mapa</dt><dd><a href="{{maps_link}}" target="_blank" rel="noopener">Como chegar</a></dd></div>{{/maps_link}}</dl></section>`,
    enorme: (c) => `<section class="c-enorme"><p class="olho">Contato</p><h2>${c.um(c.ramo.fechos)}</h2><div class="acoes">${zap()}${mapa()}</div>{{#endereco}}<p>{{endereco}}</p>{{/endereco}}</section>`,
  },
};

const CSS = `*{box-sizing:border-box;margin:0;padding:0}html{scroll-behavior:smooth;--cx:var(--bg2);-webkit-text-size-adjust:100%}body{background:var(--bg);color:var(--tx);font:18px/1.55 var(--fb),system-ui,sans-serif;overflow-wrap:break-word}
img,svg{display:block;max-width:100%}ul,ol{list-style:none}a{color:inherit}h1,h2,h3,blockquote,.n-gigante strong,.n-faixa b{font-family:var(--fd),system-ui,sans-serif;font-weight:var(--p);letter-spacing:var(--ap);line-height:1.04;text-wrap:balance}
h1{font-size:clamp(44px,8vw,104px);line-height:.98}h2{font-size:clamp(32px,4.6vw,60px)}h3{font-size:clamp(21px,2vw,26px);line-height:1.15}
header.topo,section{padding:clamp(64px,9vw,128px) max(22px,calc(50vw - 590px))}.fundo2{--cx:var(--bg);background:var(--bg2)}
.olho{font-size:16px;font-weight:600;color:var(--ac)}.escura .olho,.sol .olho{color:var(--tx2)}.lead{max-width:44ch;font-size:clamp(18px,1.7vw,22px);line-height:1.45;color:var(--tx2)}.cab{display:grid;gap:12px;max-width:760px;margin-bottom:clamp(30px,4vw,56px)}li p,dd,details p{color:var(--tx2)}
.acoes{display:flex;flex-wrap:wrap;gap:10px}.b{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:56px;padding:0 26px;border-radius:var(--rb);font-weight:600;text-decoration:none;transition:transform .16s ease-out}.b:active{transform:scale(.97)}.b .ico{width:21px;height:21px}.b1{background:var(--ac);color:var(--at)}.b2{box-shadow:inset 0 0 0 1.5px var(--ln);color:var(--tx)}.b3{background:var(--at);color:var(--ac)}.sol .b3,.escura .b3{color:var(--bg);background:var(--at)}.sol .b3{color:#fff}.escura .b3{color:var(--tx)}.b4{background:#fff;color:#161616}.b5{box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--at) 45%,transparent);color:var(--at)}a:focus-visible,summary:focus-visible{outline:3px solid var(--ac);outline-offset:3px}
.nota{color:var(--tx2)}.nota b{color:var(--tx);font-size:1.3em}.arte{overflow:hidden;border-radius:var(--r);background:var(--bg2)}.arte img,.arte svg{width:100%;height:100%;object-fit:cover}
.t-centro{display:grid;justify-items:center;gap:22px;text-align:center;padding-bottom:0}.t-centro .tira{display:grid;grid-template-columns:1fr 1.5fr 1fr;gap:14px;width:100%;margin-top:30px;align-items:end}.tira .arte{aspect-ratio:4/5}.tira .arte:nth-child(2){aspect-ratio:1/1}.tira .arte:first-child{order:0}
.t-dividido{display:grid;grid-template-columns:1.05fr 1fr;gap:clamp(30px,5vw,80px);align-items:center}.t-dividido>div:first-child{display:grid;gap:22px;min-width:0}.t-dividido h1{font-size:clamp(42px,6vw,82px)}.t-dividido .arte{aspect-ratio:4/5;max-height:76vh;width:100%}
.t-cartaz{padding-top:22px;padding-bottom:0}.chapa{position:relative;overflow:hidden;background:var(--ac);color:var(--at);border-radius:var(--r)}.t-cartaz .chapa{display:flex;flex-direction:column;gap:20px;min-height:min(780px,84vh);padding:clamp(26px,5vw,68px)}.chapa .olho,.escura .chapa .olho,.sol .chapa .olho{color:var(--at)}.t-cartaz h1{font-size:clamp(50px,11vw,148px)}.t-cartaz .pe{position:relative;z-index:1;display:flex;flex-wrap:wrap;align-items:end;justify-content:space-between;gap:24px;margin-top:auto}.chapa .lead{color:var(--at)}.marca-d{position:absolute;right:-4%;bottom:-12%;width:min(46vw,540px);height:auto;opacity:.15;stroke-width:.8}
.t-moldura{position:relative;padding-top:22px}.t-moldura>.arte,.t-moldura>.trio{height:min(560px,62vh)}.trio{display:grid;grid-template-columns:repeat(3,1fr);overflow:hidden;border-radius:var(--r)}.trio .arte{border-radius:0}.t-moldura .placa{position:relative;display:grid;justify-items:center;gap:18px;width:min(860px,92%);margin:-130px auto 0;padding:clamp(28px,5vw,60px);border-radius:var(--r);background:var(--bg);text-align:center}.t-moldura h1{font-size:clamp(40px,6.4vw,82px)}
header.t-foto{position:relative;display:flex;align-items:flex-end;min-height:min(860px,94vh);color:#fff}.t-foto>.arte{position:absolute;inset:0;border-radius:0}.t-foto>.arte::after{content:"";position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.18),rgba(0,0,0,.34) 40%,rgba(0,0,0,.82))}.t-foto>div:last-child{position:relative;display:grid;gap:20px}.t-foto .olho,.t-foto .lead,.escura .t-foto .olho,.sol .t-foto .olho{color:#fff}
.s-lista li{display:grid;grid-template-columns:1fr 1fr;gap:8px 40px;align-items:baseline;padding:26px 0;border-top:1px solid var(--ln)}.s-lista li:last-child{border-bottom:1px solid var(--ln)}.s-lista h3{font-size:clamp(25px,3vw,38px)}
.s-grade ul{display:grid;grid-template-columns:repeat(2,1fr);gap:14px}.s-grade li{display:grid;align-content:end;gap:8px;min-height:230px;padding:28px;border-radius:var(--r);background:var(--cx)}
.s-mosaico ul{display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:minmax(230px,auto);gap:14px}.s-mosaico li{display:grid;align-content:end;gap:8px;padding:26px;border-radius:var(--r);background:var(--bg2)}.s-mosaico .cor{grid-row:span 2;align-content:stretch;grid-template-rows:1fr auto auto;background:var(--ac);color:var(--at)}.s-mosaico .cor p{color:var(--at)}.s-mosaico .cor .ico{width:64px;height:64px}.s-mosaico .cor h3{font-size:clamp(28px,3vw,40px)}.s-mosaico .img{padding:0;overflow:hidden;position:relative}.s-mosaico .img .arte{position:absolute;inset:0}
.s-colunas .cab{margin-inline:auto;text-align:center;justify-items:center}.s-colunas ul{display:grid;grid-template-columns:repeat(4,1fr)}.s-colunas li{display:grid;align-content:start;gap:10px;padding:6px 26px 26px}.s-colunas li+li{border-left:1px solid var(--ln)}
.o-lado{display:grid;grid-template-columns:1fr 1.1fr;gap:clamp(30px,6vw,90px);align-items:center}.o-lado .arte{aspect-ratio:1}.o-lado .cab{margin-bottom:20px}.o-lado h2{font-size:clamp(30px,3.6vw,48px)}.o-lado .b{margin-top:26px}
.o-frase{display:grid;justify-items:center;gap:26px;text-align:center}.o-frase .ico{width:56px;height:56px;color:var(--ac)}.o-frase blockquote{max-width:20ch;font-size:clamp(34px,5.6vw,74px)}.o-frase p{color:var(--tx2)}
.o-ficha{display:grid;grid-template-columns:1fr 1fr;gap:30px clamp(30px,6vw,90px)}.o-ficha h2{font-size:clamp(30px,3.8vw,50px)}.o-ficha dl div,.c-dividido dl div{display:grid;grid-template-columns:120px 1fr;gap:16px;padding:18px 0;border-top:1px solid var(--ln)}dt{font-weight:600}
.p-linha ol{display:grid;grid-template-columns:repeat(3,1fr);gap:30px}.p-linha li{position:relative;display:grid;align-content:start;gap:8px;padding-top:38px}.p-linha li::before{content:"";position:absolute;top:8px;left:0;right:-30px;height:2px;background:var(--ln)}.p-linha li:last-child::before{right:0}.p-linha li::after{content:"";position:absolute;top:0;left:0;width:18px;height:18px;border-radius:50%;background:var(--ac)}
.p-escada ol{display:grid;gap:14px}.p-escada li{display:flex;align-items:center;gap:26px;padding:26px 30px;border-radius:var(--r);background:var(--cx)}.p-escada li:nth-child(2){margin-left:7%}.p-escada li:nth-child(3){margin-left:14%}.p-escada b,.p-blocos b{font:var(--p) 54px/1 var(--fd);color:var(--ac)}
.p-blocos ol{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.p-blocos li{display:grid;grid-template-rows:1fr auto minmax(3.1em,auto);gap:8px;min-height:270px;padding:28px;border-radius:var(--r);box-shadow:inset 0 0 0 1.5px var(--ln)}
.n-gigante{display:grid;justify-items:center;gap:12px;text-align:center}.n-gigante strong{font-size:clamp(130px,26vw,330px);line-height:.82;color:var(--ac)}.n-gigante p{font-size:clamp(19px,2vw,25px);margin:clamp(30px,5vw,64px) 0 12px}
.n-faixa{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:20px 50px;padding-block:44px}.n-faixa p{display:flex;align-items:baseline;gap:12px}.n-faixa b{font-size:clamp(44px,6vw,76px)}.n-faixa a{display:inline-flex;align-items:center;gap:8px;min-height:44px;font-weight:600}.n-faixa .ico{width:20px;height:20px}
.n-cartao>div{display:grid;justify-items:center;gap:18px;padding:clamp(40px,7vw,90px) 24px;border-radius:var(--r);background:var(--ac);color:var(--at);text-align:center}.estrelas{position:relative;font-size:38px;line-height:1;letter-spacing:.08em;color:color-mix(in srgb,var(--at) 32%,transparent)}.estrelas i{position:absolute;inset:0 auto 0 0;overflow:hidden;white-space:nowrap;font-style:normal;color:var(--at)}
details{border-top:1px solid var(--ln)}details:last-child{border-bottom:1px solid var(--ln)}summary{display:flex;justify-content:space-between;gap:20px;padding:24px 0;font:var(--p) clamp(21px,2vw,27px)/1.2 var(--fd);letter-spacing:var(--ap);cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}summary::after{content:"+";font-family:var(--fb);font-weight:400}details[open] summary::after{content:"–"}details p{max-width:62ch;padding-bottom:26px}.d-sanfona{display:grid;grid-template-columns:1fr 1.5fr;gap:30px 60px}
.d-lado{display:grid;grid-template-columns:1fr 1.3fr;gap:30px 60px}.d-lado dt{font:var(--p) clamp(21px,2vw,26px)/1.2 var(--fd);letter-spacing:var(--ap)}.d-lado dd{margin:8px 0 32px}
.d-cartoes ul{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.d-cartoes li{display:grid;align-content:start;gap:12px;padding:28px;border-radius:var(--r);background:var(--bg2)}
.c-bloco{padding-bottom:22px}.c-bloco .chapa{display:grid;justify-items:center;gap:26px;padding:clamp(56px,9vw,120px) 24px;text-align:center}.c-bloco h2,.c-enorme h2{font-size:clamp(42px,7.4vw,98px);max-width:13ch}.c-bloco .acoes,.c-enorme .acoes{justify-content:center}
.c-dividido{display:grid;grid-template-columns:1.2fr 1fr;gap:40px clamp(30px,6vw,90px);align-items:end}.c-dividido h2{margin-bottom:28px}.c-enorme{display:grid;justify-items:center;gap:24px;text-align:center}.c-enorme>p:last-child{color:var(--tx2)}
footer{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px 30px;padding:30px max(22px,calc(50vw - 590px)) 40px;font-size:15px;color:var(--tx2)}
@media(max-width:820px){.t-dividido,.o-lado,.o-ficha,.d-sanfona,.d-lado,.c-dividido{grid-template-columns:minmax(0,1fr)}.t-dividido .arte{aspect-ratio:1}.s-lista li{grid-template-columns:1fr}.s-grade ul,.s-mosaico ul,.p-linha ol,.p-blocos ol,.d-cartoes ul{grid-template-columns:minmax(0,1fr)}.s-grade li,.p-blocos li{min-height:180px}.s-mosaico .cor{grid-row:auto;min-height:280px}.s-colunas ul{grid-template-columns:minmax(0,1fr)}.s-colunas li{padding:22px 0}.s-colunas li+li{border-left:0;border-top:1px solid var(--ln)}.p-linha ol{gap:0}.p-linha li{padding:0 0 34px 38px}.p-linha li::before{top:8px;bottom:-8px;left:8px;right:auto;width:2px;height:auto}.p-linha li:last-child::before{display:none}.p-escada li:nth-child(n){margin-left:0;padding:22px;gap:20px}.t-centro .tira{gap:8px}.t-moldura .placa{width:100%;margin-top:-70px;padding:28px 18px 0}.acoes .b{flex:1 1 100%}.o-ficha dl div,.c-dividido dl div{grid-template-columns:96px 1fr}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}.b{transition:none}}`;

const tag = (s: string) => s.replace(/[^a-z]/g, "");

/** A página inteira, com {{variáveis}} para preencher com o negócio. A mesma receita dá sempre a mesma página. */
export function montar(rc: Receita): string {
  const ramo = ramoPorId(rc.ramo);
  const p = PALETAS.find((x) => x.id === rc.paleta) ?? PALETAS[0];
  const l = LETRAS.find((x) => x.id === rc.letra) ?? LETRAS[0];
  const c = CANTOS.find((x) => x.id === rc.canto) ?? CANTOS[1];
  const escura = parseInt(p.bg.slice(1, 3), 16) < 90;
  let antes = false;
  const corpo = rc.ordem
    .filter((s) => !rc.fora.includes(s))
    .map((s, i) => {
      // Cada seção tem o próprio dado: trocar uma não muda o texto das outras.
      const r = dado(rc.texto * 31 + SECOES.findIndex((x) => x.id === s) * 977 + 7);
      const ctx: Ctx = { ramo, um: (lista) => lista[Math.floor(r() * lista.length)], n: rc.texto + (s === "topo" ? 0 : i) };
      const html = DESENHO[s][rc.tipos[s]](ctx);
      // Duas faixas de cor seguidas viram um borrão: a segunda fica no fundo da página.
      const cor = html.includes(" fundo2");
      const junta = cor && antes;
      antes = cor && !junta;
      return junta ? html.replace(" fundo2", "") : html;
    })
    .join("\n");
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{nome}}{{#cidade}} | {{cidade}}{{/cidade}}</title>
<meta name="description" content="{{nome}}: {{categoria}}{{#cidade}} em {{cidade}}{{/cidade}}.">
<style>${l.css}
:root{--bg:${p.bg};--bg2:${p.bg2};--tx:${p.tx};--tx2:${p.tx2};--ac:${p.ac};--at:${p.at};--ln:color-mix(in srgb,${p.tx} 18%,transparent);--fd:${l.titulo};--fb:${l.corpo};--p:${l.peso};--ap:${l.aperto};--r:${c.r};--rb:${c.b}}
${CSS}</style>
</head>
<body class="${escura ? "escura" : tag(p.id)}">
${corpo}
<footer><p>{{nome}}{{#cidade}}, {{cidade}}{{/cidade}}</p><p>Página de demonstração: textos e imagens são sugestões.</p></footer>
</body>
</html>`;
}
