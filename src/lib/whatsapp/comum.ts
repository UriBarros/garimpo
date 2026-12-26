import { tr } from "@/lib/i18n";
import type { Perfil, Situacao } from "@/lib/whatsapp/contrato";

/** O que os provedores dividem: chamada HTTP e foto de perfil. */

export class WhatsappIndisponivel extends Error {}

export async function http<T>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(init.timeoutMs ?? 20_000), cache: "no-store" });
  } catch (e) {
    throw new WhatsappIndisponivel(tr("Sem resposta de {0}: {1}", new URL(url).host, e instanceof Error ? e.message : String(e)));
  }
  const texto = await r.text();
  if (r.status === 409) throw new WhatsappIndisponivel(tr("WhatsApp desconectado"));
  if (r.status === 404 && texto.includes("rota_inexistente")) throw new WhatsappIndisponivel(tr("O serviço do WhatsApp está numa versão antiga e ainda não faz isso. Reinicie ele: o seu número volta sozinho."));
  if (!r.ok) throw new Error(tr("{0} respondeu {1}: {2}", new URL(url).host, r.status, texto.slice(0, 240)));
  return (texto ? JSON.parse(texto) : {}) as T;
}

export const sem = (base: string) => base.replace(/\/+$/, "");
export const fora = (p: string, detalhe: string): Situacao => ({ provedor: p, estado: "fora_do_ar", qr: null, numero: null, detalhe });

/** Foto de perfil por endereço: só do próprio WhatsApp. */
async function baixarFoto(url: string | null | undefined): Promise<Buffer | null> {
  if (!url) return null;
  const u = new URL(url);
  if (u.protocol !== "https:" || !u.hostname.endsWith(".whatsapp.net")) return null;
  const r = await fetch(u, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
  return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}

export const soFoto = async (url: string | null | undefined): Promise<Perfil> => ({ foto: await baixarFoto(url), comercial: null, verificado: false });


export const dataUrl = (dados: Buffer, mime: string) => `data:${mime.split(";")[0]};base64,${dados.toString("base64")}`;
