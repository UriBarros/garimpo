import "server-only";

import { execSync } from "node:child_process";

import { db } from "@/lib/db";
import { NOVIDADE_ATUAL, versaoMaior, type Novidade } from "@/lib/novidades";

/**
 * Comunidade do Garimpo no GitHub (só leitura, API pública): estrelas, quem deu as últimas
 * e se saiu atualização no repositório desde a versão que está rodando aqui.
 */

export const REPO = (process.env.GARIMPO_REPO || "matheusmongarde/garimpo").replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "");
const API = "https://api.github.com";
// A lista de quem deu estrela agora pede login no GitHub: com GITHUB_TOKEN (só leitura pública) ela aparece.
const CABECALHOS: Record<string, string> = {
  accept: "application/vnd.github+json",
  "user-agent": "garimpo-painel",
  "x-github-api-version": "2022-11-28",
  ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
};

export type Estrelas = { total: number; forks: number; url: string; recentes: { login: string; avatar: string; quando: string | null }[]; lidoEm: string };
export type Atualizacao = { local: string | null; novos: number; commits: { sha: string; titulo: string; quando: string }[]; url: string } | null;

// Sem GITHUB_TOKEN o GitHub deixa só 60 pedidos por hora por IP. Por isso: uma leitura a cada 5 min (12 por hora),
// o shields.io de reserva e o último número guardado no banco. A tela nunca fica sem estrela.
const VALE = process.env.GITHUB_TOKEN ? 60_000 : 5 * 60_000;
const CHAVE = "comunidade.estrelas";
let cacheEstrelas: { em: number; dado: Estrelas | null } | null = null;
let cacheAtualizacao: { em: number; dado: Atualizacao } | null = null;

async function guardadas(): Promise<Estrelas | null> {
  if (cacheEstrelas?.dado) return cacheEstrelas.dado;
  try {
    const c = await db.config.findUnique({ where: { chave: CHAVE } });
    const d = c ? (JSON.parse(c.valor) as Estrelas) : null;
    return d && Number.isFinite(d.total) ? { ...d, recentes: d.recentes ?? [] } : null;
  } catch {
    return null;
  }
}

/** Contador público do shields.io: não gasta o limite do GitHub. */
async function contar(oQue: "stars" | "forks"): Promise<number | null> {
  try {
    const r = await fetch(`https://img.shields.io/github/${oQue}/${REPO}.json`, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
    const v = r.ok ? String(((await r.json()) as { value?: string }).value ?? "") : "";
    // Acima de mil ele arredonda ("1.2k"): aí não serve.
    return /^\d+$/.test(v) ? Number(v) : null;
  } catch {
    return null;
  }
}

async function buscarEstrelas(): Promise<Estrelas | null> {
  const antes = await guardadas();
  const url = `https://github.com/${REPO}`;
  const lidoEm = new Date().toISOString();
  try {
    const r = await fetch(`${API}/repos/${REPO}`, { headers: CABECALHOS, signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (r.ok) {
      const repo = (await r.json()) as { stargazers_count: number; forks_count: number };
      return { total: repo.stargazers_count, forks: repo.forks_count, url, recentes: await buscarRecentes(repo.stargazers_count), lidoEm };
    }
  } catch {
    /* tenta a reserva */
  }
  const [total, forks] = await Promise.all([contar("stars"), contar("forks")]);
  if (total === null) return antes;
  return { total, forks: forks ?? antes?.forks ?? 0, url, recentes: antes?.recentes ?? [], lidoEm };
}

/** Quem deu estrela por último. O GitHub só mostra a lista com token: sem ele, nem pergunta. */
async function buscarRecentes(total: number): Promise<Estrelas["recentes"]> {
  if (!process.env.GITHUB_TOKEN) return [];
  try {
    // Vêm da mais antiga para a mais nova: a última página tem as recentes.
    const s = await fetch(`${API}/repos/${REPO}/stargazers?per_page=100&page=${Math.max(1, Math.ceil(total / 100))}`, { headers: { ...CABECALHOS, accept: "application/vnd.github.star+json" }, signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (!s.ok) return [];
    return ((await s.json()) as { starred_at?: string; user?: { login: string; avatar_url: string } }[])
      .filter((x) => x.user)
      .reverse()
      .slice(0, 30)
      .map((x) => ({ login: x.user!.login, avatar: `${x.user!.avatar_url}${x.user!.avatar_url.includes("?") ? "&" : "?"}s=80`, quando: x.starred_at ?? null }));
  } catch {
    return [];
  }
}

export async function lerEstrelas(): Promise<Estrelas | null> {
  if (cacheEstrelas && Date.now() - cacheEstrelas.em < VALE) return cacheEstrelas.dado;
  const dado = await buscarEstrelas();
  cacheEstrelas = { em: Date.now(), dado };
  if (dado) {
    const valor = JSON.stringify(dado);
    await db.config.upsert({ where: { chave: CHAVE }, create: { chave: CHAVE, valor }, update: { valor } }).catch(() => {});
  }
  return dado;
}

function commitLocal(): string | null {
  try {
    return execSync("git rev-parse HEAD", { cwd: process.cwd(), stdio: ["ignore", "pipe", "ignore"], timeout: 3_000 }).toString().trim() || null;
  } catch {
    return null;
  }
}

/** Commits que já estão no GitHub e ainda não estão aqui. */
export async function lerAtualizacao(): Promise<Atualizacao> {
  if (cacheAtualizacao && Date.now() - cacheAtualizacao.em < 30 * 60_000) return cacheAtualizacao.dado;
  const local = commitLocal();
  // Falhou ou não tem git: também espera, para não gastar uma consulta a cada leitura.
  cacheAtualizacao = { em: Date.now(), dado: cacheAtualizacao?.dado ?? null };
  try {
    if (!local) return null;
    const r = await fetch(`${API}/repos/${REPO}/compare/${local}...main`, { headers: CABECALHOS, signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (!r.ok) return cacheAtualizacao.dado;
    const c = (await r.json()) as { ahead_by: number; html_url: string; commits: { sha: string; commit: { message: string; author?: { date?: string } } }[] };
    const dado: Atualizacao = {
      local: local.slice(0, 7),
      novos: c.ahead_by,
      url: c.html_url,
      commits: c.commits
        .slice(-8)
        .reverse()
        .map((x) => ({ sha: x.sha.slice(0, 7), titulo: x.commit.message.split("\n")[0].slice(0, 140), quando: x.commit.author?.date ?? "" })),
    };
    cacheAtualizacao = { em: Date.now(), dado };
    return dado;
  } catch {
    return null;
  }
}

let cacheVersao: { em: number; dado: Novidade | null } | null = null;

/** A versão nova que já saiu no GitHub, com o que mudou. null = nenhuma maior que esta (ou o GitHub não respondeu). */
export async function lerVersaoNova(): Promise<Novidade | null> {
  if (cacheVersao && Date.now() - cacheVersao.em < 10 * 60_000) return cacheVersao.dado;
  let dado = cacheVersao?.dado ?? null;
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${REPO}/main/src/lib/novidades.json`, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (r.ok) {
      const n = ((await r.json()) as Partial<Novidade>[])?.[0];
      const valida = typeof n?.versao === "string" && /^\d+(\.\d+){0,2}$/.test(n.versao) && typeof n.titulo === "string" && Array.isArray(n.itens);
      dado = valida && versaoMaior(n.versao!, NOVIDADE_ATUAL) ? { versao: n.versao!, data: /^\d{4}-\d\d-\d\d$/.test(n.data ?? "") ? n.data! : "", titulo: n.titulo!.slice(0, 120), itens: n.itens!.filter((x) => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 240)) } : null;
    }
  } catch {
    /* sem internet: tenta daqui a 10 min */
  }
  cacheVersao = { em: Date.now(), dado };
  return dado;
}
