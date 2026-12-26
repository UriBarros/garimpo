"use server";

import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { gravarComeco, lerComeco } from "@/lib/comeco";
import { instalado } from "@/lib/config";
import { dadosDoPais, ehIdioma, ehPais, MOEDAS, tr } from "@/lib/i18n";
import { NOVIDADE_ATUAL } from "@/lib/novidades";
import { salvarRegiao } from "@/lib/regiao";
import { exigirUsuario } from "@/lib/sessao";

/** Antes da primeira conta ainda não há quem entrar; depois dela, só quem entrou mexe. */
async function podeMexer() {
  if (await instalado()) await exigirUsuario();
}

/** Na primeira vez o navegador diz o relógio e o país de quem está instalando: já vêm escolhidos no passo seguinte. */
export async function escolherIdioma(idioma: string, daqui?: { fuso?: string; pais?: string }) {
  await podeMexer();
  if (!ehIdioma(idioma)) return;
  const primeira = !(await instalado());
  const pais = primeira && ehPais(daqui?.pais) ? daqui.pais : undefined;
  await salvarRegiao({ idioma, ...(primeira ? { fuso: daqui?.fuso } : {}), ...(pais ? { pais, moeda: dadosDoPais(pais).moeda } : {}) });
  revalidatePath("/", "layout");
}

/** Onde o Rastro procura. A moeda em que você cobra só acompanha na primeira conta. */
export async function escolherPais(pais: string, comMoeda = false) {
  await exigirUsuario();
  if (!ehPais(pais)) return;
  await salvarRegiao({ pais, ...(comMoeda ? { moeda: dadosDoPais(pais).moeda } : {}) });
  revalidatePath("/", "layout");
}

export async function salvarIdiomaRegiao(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const v = (k: string) => String(f.get(k) ?? "");
  if (!ehIdioma(v("idioma")) || !ehPais(v("pais")) || !MOEDAS.includes(v("moeda"))) return { ok: false, mensagem: tr("Escolha idioma, país e moeda.") };
  await salvarRegiao({ idioma: v("idioma") as never, pais: v("pais"), moeda: v("moeda"), fuso: v("fuso") });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function seguiNoX() {
  await podeMexer();
  await gravarComeco({ seguiuEm: new Date().toISOString() });
}

export async function vistoNovidades(): Promise<{ ok: boolean }> {
  await exigirUsuario();
  // O quadro não abre o painel sem o passo do X, nem por fora da tela.
  if (!(await lerComeco()).seguiuEm) return { ok: false };
  // Sem revalidar: o quadro ainda comemora antes de recarregar no painel.
  await gravarComeco({ versao: NOVIDADE_ATUAL });
  return { ok: true };
}
