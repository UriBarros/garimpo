import { tr } from "@/lib/i18n";
import "server-only";

import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Áudio, foto, vídeo e documento das conversas, e fotos de perfil, em dados/midia/.
 * O painel e a API abrem em /api/midia/{arquivo} (com login ou chave gar_).
 * Na Vercel o disco some a cada deploy: a transcrição fica no banco, o som não.
 */

const PASTA = path.join(process.cwd(), "dados", "midia");
const EXT: Record<string, string> = { "audio/ogg": "ogg", "audio/opus": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "aac", "audio/wav": "wav", "audio/webm": "webm", "audio/amr": "amr", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4", "video/3gpp": "3gp", "application/pdf": "pdf",
  // Estes só baixam (não estão em MIME de propósito).
  "application/msword": "doc", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "application/vnd.ms-excel": "xls", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx", "application/vnd.ms-powerpoint": "ppt", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx", "application/zip": "zip", "application/x-zip-compressed": "zip", "application/vnd.rar": "rar", "text/plain": "txt", "text/csv": "csv" };
export const MIME: Record<string, string> = { ogg: "audio/ogg", mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", webm: "audio/webm", amr: "audio/amr", jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", "3gp": "video/3gpp", pdf: "application/pdf" };
export type TipoMidia = "audio" | "imagem" | "video" | "figurinha" | "documento";

export const mimeBase = (mime?: string | null) => (mime ?? "audio/ogg").split(";")[0].trim().toLowerCase();

export async function salvarMidia(dados: Buffer, mime?: string | null, tipo: TipoMidia = "audio"): Promise<string> {
  await mkdir(PASTA, { recursive: true });
  const nome = `${Date.now().toString(36)}-${randomBytes(6).toString("hex")}.${EXT[mimeBase(mime)] ?? (tipo === "audio" ? "ogg" : "bin")}`;
  await writeFile(path.join(PASTA, nome), dados);
  return nome;
}

/** Só nomes gerados aqui (sem barra, sem ..). */
export const nomeValido = (n: string) => /^[a-z0-9]+-[a-f0-9]{12}\.[a-z0-9]{2,4}$/.test(n);

export async function lerMidia(nome: string): Promise<{ dados: Buffer; mime: string } | null> {
  if (!nomeValido(nome)) return null;
  try {
    const dados = await readFile(path.join(PASTA, nome));
    return { dados, mime: MIME[nome.split(".").pop()!] ?? "application/octet-stream" };
  } catch {
    return null;
  }
}

export async function apagarMidia(nome: string) {
  if (nomeValido(nome)) await rm(path.join(PASTA, nome), { force: true }).catch(() => null);
}

export const urlMidia = (nome: string | null | undefined) => (nome ? `/api/midia/${nome}` : null);

export const MAX_ENVIAR = 20_000_000;
/** O que você manda: o WhatsApp mostra JPG/PNG como foto e MP4 como vídeo; o resto vai como documento. */
export function arquivoDe(dados: Buffer, mime: string | null | undefined, nome: string | null | undefined) {
  if (!dados.length) throw new Error(tr("O arquivo está vazio."));
  if (dados.length > MAX_ENVIAR) throw new Error(tr("O arquivo passa de 20 MB."));
  // Pelo conteúdo, não pelo que o nome diz.
  const jpg = dados[0] === 0xff && dados[1] === 0xd8;
  const png = dados.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const mp4 = dados.subarray(4, 8).toString("latin1") === "ftyp" && !/^(qt|hei|mif|avi|M4A)/.test(dados.subarray(8, 12).toString("latin1"));
  const limpo = (nome ?? "").replace(/[\u0000-\u001f/\\\]]/g, " ").trim().slice(-120) || "arquivo";
  if (jpg || png) return { tipo: "imagem" as const, dados, mime: jpg ? "image/jpeg" : "image/png", nome: limpo };
  if (mp4) return { tipo: "video" as const, dados, mime: "video/mp4", nome: limpo };
  const m = mimeBase(mime || "application/octet-stream");
  return { tipo: "documento" as const, dados, mime: /^[\w.+-]+\/[\w.+-]+$/.test(m) ? m : "application/octet-stream", nome: limpo };
}
