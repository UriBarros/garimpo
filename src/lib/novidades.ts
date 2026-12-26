import lista from "@/lib/novidades.json";

/**
 * O que mudou em cada versão, a mais nova primeiro. Fica em JSON porque cada Garimpo instalado lê este mesmo
 * arquivo no GitHub: versão maior lá do que aqui = aviso de atualização na tela.
 * Para lançar: ponha a versão nova no topo do novidades.json e suba.
 */
export type Novidade = { versao: string; data: string; titulo: string; itens: string[]; /** Os poucos que aparecem no quadro de quem acabou de atualizar. */ destaques?: { icone: string; texto: string }[] };

export const NOVIDADES: Novidade[] = lista;
export const NOVIDADE_ATUAL = NOVIDADES[0].versao;

/** "0.10" é maior que "0.9". */
export function versaoMaior(a: string, b: string) {
  const [x, y] = [a, b].map((v) => v.split(".").map((n) => Number(n) || 0));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
