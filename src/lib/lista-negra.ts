import "server-only";

import { db } from "@/lib/db";
import type { Idioma } from "@/lib/i18n";

export type Violacao = { id: string; termo: string; tipo: string; trecho: string; substituicao: string | null; motivo: string | null };

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Confere um texto contra a lista negra. PALAVRA e FRASE casam como texto
 * inteiro, sem diferenciar maiúsculas e acentos; REGEX é expressão regular;
 * REGRA não é conferida aqui (vai como instrução para os agentes).
 */
export async function checarTexto(texto: string): Promise<{ ok: boolean; violacoes: Violacao[]; regras: string[] }> {
  const itens = await db.itemListaNegra.findMany({ where: { ativo: true } });
  const violacoes: Violacao[] = [];
  const alvo = normalizar(texto);
  for (const i of itens) {
    if (i.tipo === "REGRA") continue;
    let re: RegExp;
    try {
      re = i.tipo === "REGEX" ? new RegExp(i.termo, "iu") : new RegExp(`(?<![\\p{L}\\p{N}])${escapar(normalizar(i.termo))}(?![\\p{L}\\p{N}])`, "iu");
    } catch {
      continue;
    }
    const m = (i.tipo === "REGEX" ? texto : alvo).match(re);
    if (m) violacoes.push({ id: i.id, termo: i.termo, tipo: i.tipo, trecho: m[0], substituicao: i.substituicao, motivo: i.motivo });
  }
  return { ok: violacoes.length === 0, violacoes, regras: itens.filter((i) => i.tipo === "REGRA").map((i) => i.termo) };
}

/** Troca o que tem substituição sugerida; o resto continua apontado. */
export async function limparTexto(texto: string) {
  let saida = texto;
  const { violacoes } = await checarTexto(texto);
  for (const v of violacoes) {
    if (v.substituicao === null || v.tipo === "REGEX") continue;
    saida = saida.replace(new RegExp(escapar(v.trecho), "giu"), v.substituicao);
  }
  return { texto: saida, ...(await checarTexto(saida)) };
}

type ItemInicial = { termo: string; tipo: string; substituicao?: string; motivo: string };

/** Itens de partida, no idioma de quem instala: vícios de texto de IA e de abordagem fria. */
export const LISTA_INICIAL: Record<Idioma, ItemInicial[]> = {
  "pt-BR": [
    { termo: "espero que esteja bem", tipo: "FRASE", motivo: "Abertura de robô; ninguém fala assim no WhatsApp." },
    { termo: "venho por meio desta", tipo: "FRASE", motivo: "Formal demais para mensagem fria." },
    { termo: "alavancar", tipo: "PALAVRA", substituicao: "aumentar", motivo: "Jargão." },
    { termo: "solução inovadora", tipo: "FRASE", motivo: "Vazio; diga o que faz." },
    { termo: "no mundo atual", tipo: "FRASE", motivo: "Clichê de texto gerado." },
    { termo: "imperdível", tipo: "PALAVRA", motivo: "Cara de spam." },
    { termo: "parceria de sucesso", tipo: "FRASE", motivo: "Clichê." },
    { termo: "—", tipo: "FRASE", substituicao: ",", motivo: "Travessão longo denuncia texto de IA." },
    { termo: "\\bgr[aá]tis\\b.*\\bgr[aá]tis\\b", tipo: "REGEX", motivo: "\"Grátis\" repetido cai no filtro de spam." },
    { termo: "Nunca mande mais de 3 linhas na primeira mensagem.", tipo: "REGRA", motivo: "Mensagem fria longa não é lida." },
    { termo: "Nunca prometa resultado com número (\"dobre suas vendas\").", tipo: "REGRA", motivo: "Promessa que você não controla." },
  ],
  en: [
    { termo: "I hope this message finds you well", tipo: "FRASE", motivo: "Robot opening; nobody talks like that on WhatsApp." },
    { termo: "I am writing to inform you", tipo: "FRASE", motivo: "Too formal for a cold message." },
    { termo: "leverage", tipo: "PALAVRA", substituicao: "use", motivo: "Jargon." },
    { termo: "innovative solution", tipo: "FRASE", motivo: "Empty; say what it does." },
    { termo: "in today's world", tipo: "FRASE", motivo: "Generated-text cliché." },
    { termo: "act now", tipo: "FRASE", motivo: "Sounds like spam." },
    { termo: "game-changer", tipo: "PALAVRA", motivo: "Cliché." },
    { termo: "—", tipo: "FRASE", substituicao: ",", motivo: "A long dash gives away AI text." },
    { termo: "\\bfree\\b.*\\bfree\\b", tipo: "REGEX", motivo: "\"Free\" twice lands in the spam filter." },
    { termo: "Never send more than 3 lines in the first message.", tipo: "REGRA", motivo: "Long cold messages go unread." },
    { termo: "Never promise results with numbers (\"double your sales\").", tipo: "REGRA", motivo: "A promise you don't control." },
  ],
  es: [
    { termo: "espero que se encuentre bien", tipo: "FRASE", motivo: "Apertura de robot; nadie habla así por WhatsApp." },
    { termo: "por medio de la presente", tipo: "FRASE", motivo: "Demasiado formal para un mensaje en frío." },
    { termo: "potenciar", tipo: "PALAVRA", substituicao: "mejorar", motivo: "Jerga." },
    { termo: "solución innovadora", tipo: "FRASE", motivo: "Vacío; di lo que hace." },
    { termo: "en el mundo actual", tipo: "FRASE", motivo: "Cliché de texto generado." },
    { termo: "imperdible", tipo: "PALAVRA", motivo: "Suena a spam." },
    { termo: "alianza estratégica", tipo: "FRASE", motivo: "Cliché." },
    { termo: "—", tipo: "FRASE", substituicao: ",", motivo: "La raya larga delata un texto de IA." },
    { termo: "\\bgratis\\b.*\\bgratis\\b", tipo: "REGEX", motivo: "\"Gratis\" repetido cae en el filtro de spam." },
    { termo: "Nunca mandes más de 3 líneas en el primer mensaje.", tipo: "REGRA", motivo: "Un mensaje en frío largo no se lee." },
    { termo: "Nunca prometas resultados con números (\"duplica tus ventas\").", tipo: "REGRA", motivo: "Una promesa que no controlas." },
  ],
};
