import "server-only";

import { avisarTela } from "@/lib/ao-vivo";
import { db } from "@/lib/db";
import { apagarMidia, salvarMidia, urlMidia, type TipoMidia } from "@/lib/midia";
import { whatsapp } from "@/lib/whatsapp";

/**
 * Foto de perfil e mídia que ficou para trás. Quem abre a tela não espera: ela pede,
 * o WhatsApp responde aos poucos e a página se atualiza sozinha.
 */

const DIA = 86_400_000;
const POR_VEZ = 25;
const estado = globalThis as unknown as { perfisGarimpo?: boolean; pedidosGarimpo?: Map<string, number>; perfilFalhou?: Map<string, number> };
const falhou = () => (estado.perfilFalhou ??= new Map());

/** Perfis que já temos e quais falta buscar (nunca vistas ou com mais de uma semana). */
export async function perfisDe(jids: (string | null | undefined)[]) {
  const todos = [...new Set(jids.filter((j): j is string => !!j))];
  const guardadas = await db.perfilWhatsapp.findMany({ where: { jid: { in: todos } } });
  const por = new Map(guardadas.map((f) => [f.jid, f]));
  const velha = Date.now() - 7 * DIA;
  const de = (jid: string | null | undefined) => {
    const p = jid ? por.get(jid) : undefined;
    return { foto: urlMidia(p?.arquivo), comercial: p?.comercial ?? null, verificado: !!p?.verificado, recado: p?.recado ?? null };
  };
  return { de, faltam: todos.filter((j) => (!por.has(j) || por.get(j)!.em.getTime() < velha) && Date.now() - (falhou().get(j) ?? 0) > 10 * 60_000) };
}

export async function buscarPerfis(jids: string[]) {
  if (estado.perfisGarimpo || !jids.length) return;
  estado.perfisGarimpo = true;
  try {
    const c = await whatsapp();
    if (!c?.perfil || (await c.situacao()).estado !== "conectado") return;
    let falhas = 0;
    for (const jid of jids.slice(0, POR_VEZ)) {
      try {
        // Sem foto ou foto escondida é resposta (null); falha de rede não é: tenta mais tarde.
        const { foto, ...dados } = await c.perfil(jid);
        const antes = await db.perfilWhatsapp.findUnique({ where: { jid } });
        const arquivo = foto ? await salvarMidia(foto, "image/jpeg") : null;
        await db.perfilWhatsapp.upsert({ where: { jid }, update: { arquivo, ...dados, em: new Date() }, create: { jid, arquivo, ...dados } });
        if (antes?.arquivo) await apagarMidia(antes.arquivo);
      } catch (e) {
        falhou().set(jid, Date.now());
        if (++falhas >= 3) throw e;
      }
    }
  } catch (e) {
    console.error("[perfis]", e instanceof Error ? e.message : e);
  } finally {
    estado.perfisGarimpo = false;
  }
}

type Msg = { externoId: string | null; deMim: boolean; texto: string; midiaArquivo: string | null; criadoEm: Date };
const SEM_ARQUIVO = /^\[(imagem|vídeo|figurinha|áudio|documento(: .*)?)\]$/;

/** A conversa tem foto ou vídeo sem arquivo: pede ao celular as mensagens de novo (uma vez a cada 10 minutos). true = a caminho. */
export function midiasACaminho(jid: string | null, msgs: Msg[]): { chegando: boolean; pedir?: () => Promise<void> } {
  const ultima = msgs.findLastIndex((m) => !m.midiaArquivo && !!m.externoId && SEM_ARQUIVO.test(m.texto));
  if (!jid || ultima < 0) return { chegando: false };
  const pedidos = (estado.pedidosGarimpo ??= new Map());
  const ha = Date.now() - (pedidos.get(jid) ?? 0);
  if (ha < 10 * 60_000) return { chegando: ha < 40_000 };
  pedidos.set(jid, Date.now());
  // O WhatsApp devolve o que veio ANTES de uma mensagem: a referência é a seguinte à que falta.
  const ref = msgs.slice(ultima + 1).find((m) => m.externoId);
  return {
    chegando: true,
    pedir: async () => {
      const c = await whatsapp();
      await c?.pedirAntigas?.({ jid, id: ref?.externoId ?? "", deMim: ref?.deMim ?? false, em: (ref?.criadoEm ?? new Date()).toISOString(), quantas: 50 }).catch((e) => console.error("[mídia]", e instanceof Error ? e.message : e));
    },
  };
}

/** Arquivo que chegou depois da mensagem: completa a que já está gravada. Em HD, entra no lugar da versão leve. */
export async function completarMidia(m: { id: string; tipo: TipoMidia; mime?: string | null; base64: string; hd?: boolean }) {
  const onde = { externoId: m.id, ...(m.hd ? { apagadaEm: null } : { midiaArquivo: null }) };
  const select = { id: true, midiaArquivo: true };
  const achar = () => Promise.all([db.evento.findFirst({ where: onde, select }), db.mensagemAvulsa.findFirst({ where: onde, select })]);
  let [e, a] = await achar();
  // As duas saem do celular juntas: a versão leve pode ainda estar sendo gravada.
  for (const ms of m.hd ? [1000, 4000, 10_000] : []) {
    if (e || a) break;
    await new Promise((r) => setTimeout(r, ms));
    [e, a] = await achar();
  }
  if (!e && !a) return;
  const data = { midia: m.tipo, midiaArquivo: await salvarMidia(Buffer.from(m.base64, "base64"), m.mime, m.tipo) };
  if (e) await db.evento.update({ where: { id: e.id }, data });
  else await db.mensagemAvulsa.update({ where: { id: a!.id }, data });
  const leve = (e ?? a)!.midiaArquivo;
  if (leve) await apagarMidia(leve);
  if (m.hd) avisarTela({ tipo: "mensagem" });
}
