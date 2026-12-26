/**
 * Idioma da tela e país da busca. São duas escolhas: dá para usar o sistema em português e garimpar no Japão.
 *
 * O texto em português é a chave: `tr("Buscar")` devolve o texto no idioma escolhido, ou o próprio português quando
 * falta tradução. Como o Garimpo tem um dono só, a escolha vale para a instalação inteira: no servidor ela fica em
 * memória (quem carrega é src/lib/regiao.ts); no navegador vem nos atributos do <html>.
 */
import PAISES from "./paises.json";

export const IDIOMAS = [
  { id: "pt-BR", nome: "Português", ola: "Olá" },
  { id: "en", nome: "English", ola: "Hello" },
  { id: "es", nome: "Español", ola: "Hola" },
] as const;
export type Idioma = (typeof IDIOMAS)[number]["id"];
export const ehIdioma = (v: unknown): v is Idioma => IDIOMAS.some((i) => i.id === v);

type DadosPais = { moeda: string; ddi: string; lingua: string; fuso: string; /** Longitude, latitude e zoom do mapa. */ centro: [number, number, number] };
const TABELA = PAISES as unknown as Record<string, DadosPais>;
export type Pais = string;
export const ehPais = (v: unknown): v is Pais => typeof v === "string" && Object.hasOwn(TABELA, v);
export const dadosDoPais = (p: Pais): DadosPais => TABELA[p] ?? TABELA.BR;
export const TODOS_PAISES = Object.keys(TABELA);

export type Regiao = {
  idioma: Idioma;
  /** Onde o Rastro procura. */
  pais: Pais;
  /** Em que você cobra. */
  moeda: string;
  /** O relógio de quem usa. */
  fuso: string;
};
export const REGIAO_PADRAO: Regiao = { idioma: "pt-BR", pais: "BR", moeda: "BRL", fuso: "America/Sao_Paulo" };

type Dicionario = Record<string, string>;
type Estado = { regiao: Regiao; dics: Partial<Record<Idioma, Dicionario>>; versaoDic?: string };
const mundo = globalThis as typeof globalThis & { __garimpo?: Estado };

/** No navegador o dicionário precisa chegar antes do primeiro texto: uma leitura só, que fica no cache. */
function doNavegador(): Estado {
  const h = document.documentElement;
  const idioma = ehIdioma(h.lang) ? h.lang : "pt-BR";
  const d = h.dataset;
  const e: Estado = { regiao: { idioma, pais: d.pais ?? "BR", moeda: d.moeda ?? "BRL", fuso: d.fuso ?? "America/Sao_Paulo" }, dics: {} };
  if (idioma !== "pt-BR") {
    try {
      const x = new XMLHttpRequest();
      x.open("GET", `/api/idioma/${idioma}?v=${d.dic ?? ""}`, false);
      x.send();
      if (x.status === 200) e.dics[idioma] = JSON.parse(x.responseText) as Dicionario;
    } catch {
      /* sem dicionário: fica em português */
    }
  }
  return e;
}

function estado(): Estado {
  return (mundo.__garimpo ??= typeof document === "undefined" ? { regiao: REGIAO_PADRAO, dics: {} } : doNavegador());
}
export const regiao = (): Regiao => estado().regiao;
/** Só o servidor chama (src/lib/regiao.ts). */
export function definirRegiao(r: Regiao, dics: Estado["dics"]) {
  mundo.__garimpo = { regiao: r, dics };
}

export type Valor = string | number | boolean | null | undefined;
const comoTexto = (v: Valor) => (v === null || v === undefined || typeof v === "boolean" ? "" : String(v));
const encaixar = (texto: string, valores: Valor[]) => (valores.length ? texto.replace(/\{(\d+)\}/g, (inteiro, n) => (Number(n) < valores.length ? comoTexto(valores[Number(n)]) : inteiro)) : texto);

/** O texto no idioma da tela. Os `{0}`, `{1}`… recebem os valores, na ordem. */
export function tr(texto: string, ...valores: Valor[]): string {
  const { regiao: r, dics } = estado();
  return encaixar(dics[r.idioma]?.[texto] ?? texto, valores);
}
/** O mesmo, num idioma escolhido: o que o cliente lê sai na língua dele, não na sua. */
export function tradutor(idioma: Idioma) {
  return (texto: string, ...valores: Valor[]) => encaixar(estado().dics[idioma]?.[texto] ?? texto, valores);
}

/** Código para datas e números: o idioma da tela no jeito do país, quando a língua é a mesma. */
export function local(r: Regiao = regiao()): string {
  const base = r.idioma.split("-")[0];
  return dadosDoPais(r.pais).lingua.split("-")[0] === base ? `${base}-${r.pais}` : r.idioma;
}
export const relogio = () => regiao().fuso;
export const paisAtual = () => regiao().pais;

export const numero = (n: number, o?: Intl.NumberFormatOptions) => n.toLocaleString(local(), o);
/** Dinheiro guardado em centésimos. */
export const dinheiro = (centesimos: number | null | undefined, moeda = regiao().moeda, codigo = local()) => ((centesimos ?? 0) / 100).toLocaleString(codigo, { style: "currency", currency: moeda });
/** "1.200,50", "1,200.50" ou "1200.5": o último separador com um ou dois dígitos depois é o dos centavos. */
export function lerDinheiro(texto: string): number {
  const d = texto.replace(/[^\d.,]/g, "");
  const m = d.match(/[.,](\d{1,2})$/);
  const inteiro = (m ? d.slice(0, m.index) : d).replace(/[.,]/g, "");
  return inteiro || m ? Math.round(Number(`${inteiro || 0}.${m?.[1] ?? 0}`) * 100) : Number.NaN;
}
/** O valor como se digita no país: 497,00 ou 497.00. */
export const dinheiroNoCampo = (centesimos: number) => (centesimos / 100).toLocaleString(local(), { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
/** Moedas diferentes não se somam: "R$ 500,00 + US$ 100,00". */
export function somaPorMoeda(partes: { moeda: string; valor: number }[]): string {
  const m = new Map<string, number>();
  for (const p of partes) if (p.valor) m.set(p.moeda, (m.get(p.moeda) ?? 0) + p.valor);
  return m.size ? [...m].map(([moeda, v]) => dinheiro(v, moeda)).join(" + ") : dinheiro(0);
}
export const MOEDAS = [...new Set(Object.values(TABELA).map((p) => p.moeda))].sort();
export const simboloMoeda = (moeda = regiao().moeda) => new Intl.NumberFormat(local(), { style: "currency", currency: moeda }).formatToParts(0).find((p) => p.type === "currency")?.value ?? moeda;

export const nomeDaMoeda = (moeda: string) => new Intl.DisplayNames([regiao().idioma], { type: "currency" }).of(moeda) ?? moeda;

export const nomeDoPais = (p: Pais, idioma: string = regiao().idioma) => new Intl.DisplayNames([idioma], { type: "region" }).of(p) ?? p;
/** Nome da língua principal do país, em português (vai para a IA). */
export const linguaDoPais = (p: Pais) => new Intl.DisplayNames(["pt-BR"], { type: "language" }).of(dadosDoPais(p).lingua) ?? "inglês";
/** Como a IA deve falar com o dono. */
export const linguaDaTela = () => ({ "pt-BR": "português do Brasil", en: "inglês", es: "espanhol" })[regiao().idioma];
/** Uma nota gravada em outro idioma continua sendo a mesma nota: devolve como ela começa em cada um. */
export function comecos(prefixo: string): string[] {
  const r = new Set([prefixo]);
  for (const d of Object.values(estado().dics)) for (const [pt, x] of Object.entries(d ?? {})) if (pt.startsWith(prefixo)) r.add(x.split("{")[0].slice(0, Math.max(12, prefixo.length)));
  return [...r].filter((x) => x.length > 5);
}
/** Entre os idiomas que o Garimpo fala, o do cliente daquele país. */
export function idiomaDoPais(p: Pais): Idioma {
  const base = dadosDoPais(p).lingua.split("-")[0];
  return base === "pt" ? "pt-BR" : base === "es" ? "es" : "en";
}
/** Relógio do cliente: no seu país vale o seu; fora dele, o da maior cidade de lá. */
export const fusoDoPais = (p: Pais) => (p === paisDoFuso() ? relogio() : dadosDoPais(p).fuso);
const paisDoFuso = () => TODOS_PAISES.find((p) => TABELA[p].fuso === relogio()) ?? regiao().pais;

/** Todos os países, em ordem alfabética no idioma da tela. */
export function paisesEmOrdem(idioma: string = regiao().idioma) {
  const nomes = new Intl.DisplayNames([idioma], { type: "region" });
  return TODOS_PAISES.map((id) => ({ id, nome: nomes.of(id) ?? id })).sort((a, b) => a.nome.localeCompare(b.nome, idioma));
}
