"use server";

import { ehPais, paisAtual, tr } from "@/lib/i18n";
import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { gravarPiloto, lerPiloto, oQueFalta, voltaDoPiloto, type ConfigPiloto } from "@/lib/piloto";
import { exigirUsuario } from "@/lib/sessao";

const linhas = (v: FormDataEntryValue | null, max: number) => [...new Set(String(v ?? "").split(/[\n;]/).map((s) => s.trim()).filter((s) => s.length > 1))].slice(0, max).map((s) => s.slice(0, 100));
const numero = (v: FormDataEntryValue | null, min: number, max: number, padrao: number) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) && String(v ?? "") !== "" ? Math.min(max, Math.max(min, n)) : padrao;
};

export async function salvarPiloto(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const textos = (k: string) => f.getAll(k).map((x) => String(x).trim().slice(0, 1500));
  const dias = f.getAll("dias");
  const parte: Partial<ConfigPiloto> = {
    modo: f.get("modo") === "automatico" ? "automatico" : "rascunho",
    nichos: linhas(f.get("nichos"), 10),
    cidades: linhas(f.get("cidades"), 10),
    pais: ehPais(f.get("pais")) ? String(f.get("pais")) : paisAtual(),
    porDia: Math.round(numero(f.get("porDia"), 1, 20, 5)),
    notaMin: numero(f.get("notaMin"), 0, 5, 0),
    semSite: f.get("semSite") === "on",
    modeloId: String(f.get("modeloId") ?? "") || null,
    produtoId: String(f.get("produtoId") ?? "") || null,
    aberturas: [...new Set(textos("abertura").filter(Boolean))].slice(0, 5),
    retomadas: textos("retomada").map((texto, i) => ({ texto, dias: Math.round(numero(dias[i] ?? null, 2, 60, 3)) })).filter((r) => r.texto).slice(0, 3),
  };
  const novo = { ...(await lerPiloto()), ...parte };
  const falta = await oQueFalta(novo);
  // Ligado não pode ficar com configuração quebrada: guarda o que você escreveu e desliga.
  await gravarPiloto({ ...parte, ...(novo.ligado && falta.length ? { ligado: false } : {}) });
  revalidatePath("/piloto");
  return falta.length ? { ok: true, mensagem: tr("Salvo{0}. Falta: {1}", novo.ligado ? tr(" e desligado") : "", falta.join(" ")) } : { ok: true, mensagem: tr("Salvo.") };
}

export async function alternarPiloto(ligar: boolean): Promise<Resultado> {
  await exigirUsuario();
  if (ligar) {
    const falta = await oQueFalta(await lerPiloto());
    if (falta.length) return { ok: false, mensagem: falta.join(" ") };
  }
  await gravarPiloto(ligar ? { ligado: true, parada: null, desde: new Date().toISOString() } : { ligado: false });
  if (ligar) void voltaDoPiloto().catch((e) => console.error("[piloto]", e instanceof Error ? e.message : e));
  revalidatePath("/piloto");
  revalidatePath("/");
  return { ok: true };
}
