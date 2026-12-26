import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { ehPais, type Pais } from "@/lib/i18n";

/** [nome, estado ou região, latitude, longitude, população, outros nomes separados por |]. As menores do Brasil vêm só com nome e UF. */
type Cidade = [string, string, number?, number?, number?, string?];
export type Ponto = { lat: number; lng: number };

const cache = new Map<Pais, Promise<Cidade[]>>();
function lista(pais: Pais): Promise<Cidade[]> {
  if (!ehPais(pais)) return Promise.resolve([]);
  let p = cache.get(pais);
  if (!p) {
    p = readFile(path.join(process.cwd(), "public", "cidades", `${pais}.json`), "utf8").then((t) => JSON.parse(t) as Cidade[]);
    p.catch(() => cache.delete(pais));
    cache.set(pais, p);
  }
  return p.catch(() => []);
}

const igual = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function distanciaKm(a: Ponto, b: Ponto) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Onde fica "Campinas, SP" naquele país (null = não está na lista ou está sem coordenada). */
export async function pontoDaCidade(texto: string, pais: Pais): Promise<Ponto | null> {
  const [nome, regiao] = texto.split(",").map(igual);
  const iguais = (await lista(pais)).filter((c) => igual(c[0]) === nome || c[5]?.split("|").some((x) => igual(x) === nome));
  const c = regiao ? iguais.find((x) => igual(x[1]) === regiao) : iguais[0];
  return c?.[2] != null && c[3] != null ? { lat: c[2], lng: c[3] } : null;
}

/** A cidade do país mais perto de um ponto. */
export async function cidadeMaisPerto(p: Ponto, pais: Pais): Promise<{ nome: string; km: number } | null> {
  let melhor: { nome: string; km: number } | null = null;
  for (const c of await lista(pais)) {
    if (c[2] == null || c[3] == null || Math.abs(c[2] - p.lat) > 5) continue;
    const km = distanciaKm(p, { lat: c[2], lng: c[3] });
    if (!melhor || km < melhor.km) melhor = { nome: c[1] && c[1] !== c[0] ? `${c[0]}, ${c[1]}` : c[0], km };
  }
  return melhor;
}
