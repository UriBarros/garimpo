import "server-only";

import { avisarTela } from "@/lib/ao-vivo";
import { configConversa } from "@/lib/config";
import type { Alvo } from "@/lib/conversa";
import { db } from "@/lib/db";
import { whatsapp, type Digitando, type Presenca } from "@/lib/whatsapp";

/**
 * Quem está digitando, gravando ou online, dos dois lados. Só na memória: presença velha não serve.
 *  - Deles: chega pelo provedor (chegouPresenca) e vai para a tela.
 *  - Nossa: enquanto a IA escreve ou a voz é gerada, a pessoa vê "digitando" ou "gravando áudio".
 */

/** Sem notícia nova nesse tempo, quem digitava parou (é o que o WhatsApp faz). */
const DIGITA_POR = 25_000;
/** A tela renova a cada 40 s. */
const ACOMPANHA_POR = 75_000;
const LIMITE = 120_000;

type Vez = { ate: number; relogio?: ReturnType<typeof setTimeout> };
type Memoria = { deles: Map<string, { p: Presenca; em: number }>; renovou: Map<string, number>; nossas: Map<string, Vez>; ia: Map<string, { oque: Digitando; destino: string | null }>; largar?: ReturnType<typeof setTimeout> };
const g = globalThis as unknown as { presencaGarimpo?: Memoria };
const mem = (): Memoria => (g.presencaGarimpo ??= { deles: new Map(), renovou: new Map(), nossas: new Map(), ia: new Map() });

export function chegouPresenca(p: Presenca) {
  const { deles } = mem();
  for (const d of p.destinos) deles.set(d, { p, em: Date.now() });
  while (deles.size > 500) deles.delete(deles.keys().next().value!);
  avisarTela({ tipo: "presenca", ...p });
}

function agora(destino: string): Presenca | null {
  const x = mem().deles.get(destino);
  if (!x) return null;
  return (x.p.estado === "digitando" || x.p.estado === "gravando") && Date.now() - x.em > DIGITA_POR ? { ...x.p, estado: "online" } : x.p;
}

/** O que está acontecendo neste instante, para a tela que acabou de abrir. */
export function presencasAgora() {
  const m = mem();
  return {
    deles: [...m.deles.keys()].flatMap((d) => { const p = agora(d); return p && (p.estado === "digitando" || p.estado === "gravando") ? [{ ...p, destinos: [d] }] : []; }),
    ia: [...m.ia].map(([negocioId, x]) => ({ negocioId, estado: x.oque })),
  };
}

/** A conversa está aberta na tela: pede ao provedor para avisar o que a pessoa faz. */
export async function acompanhar(destino: string): Promise<Presenca | null> {
  const m = mem();
  const c = await whatsapp();
  if (!c?.sabe.includes("presenca")) return null;
  if (Date.now() - (m.renovou.get(destino) ?? 0) > ACOMPANHA_POR) m.deles.delete(destino);
  m.renovou.set(destino, Date.now());
  while (m.renovou.size > 500) m.renovou.delete(m.renovou.keys().next().value!);
  await c.acompanhar?.(destino).catch(() => null);
  if (c.largar) {
    clearTimeout(m.largar);
    m.largar = setTimeout(() => void c.largar!().catch(() => null), ACOMPANHA_POR);
  }
  return agora(destino);
}

/** O id da última mensagem da pessoa: a API da Meta só mostra "digitando" em resposta a uma. */
async function ultimaDela(alvo: Alvo) {
  const x = "negocioId" in alvo
    ? await db.evento.findFirst({ where: { negocioId: alvo.negocioId, tipo: "RESPOSTA_RECEBIDA", externoId: { not: null } }, orderBy: { criadoEm: "desc" }, select: { externoId: true } })
    : await db.mensagemAvulsa.findFirst({ where: { conversaId: alvo.conversaId, deMim: false, externoId: { not: null } }, orderBy: { criadoEm: "desc" }, select: { externoId: true } });
  return x?.externoId ?? null;
}

/** Você digitando ou gravando no painel. A tela repete enquanto você escreve. */
export async function euDigito(alvo: Alvo, destino: string, oque: Digitando | "parou") {
  const [c, cfg] = await Promise.all([whatsapp(), configConversa()]);
  if (!c?.digitar || !cfg.presenca || (c.digitarMarcaLida && !cfg.confirmarLeitura)) return;
  await c.digitar(destino, oque, c.digitarMarcaLida ? await ultimaDela(alvo) : null).catch(() => null);
}

/** Mostra "digitando" (ou "gravando") para a pessoa e renova até soltar ou parar. Nunca segura nem derruba quem chamou. */
export async function comecarADigitar(alvo: Alvo, destino: string, oque: Digitando) {
  soltar(destino);
  const { nossas } = mem();
  const vez: Vez = { ate: Date.now() + LIMITE };
  nossas.set(destino, vez);
  const valendo = () => nossas.get(destino) === vez && Date.now() < vez.ate;
  try {
    const [c, cfg] = await Promise.all([whatsapp(), configConversa()]);
    if (!c?.digitar || !cfg.presenca) return void nossas.delete(destino);
    const ultima = c.digitarMarcaLida ? await ultimaDela(alvo) : null;
    const passo = async (): Promise<void> => {
      if (!valendo()) return;
      const dura = await c.digitar!(destino, oque, ultima).catch(() => 0);
      if (dura && valendo()) vez.relogio = setTimeout(() => void passo(), dura);
    };
    void passo();
  } catch {
    nossas.delete(destino);
  }
}

/** A mensagem vai sair agora: quem envia cuida do resto. */
export function soltar(destino: string) {
  const v = mem().nossas.get(destino);
  if (!v) return false;
  clearTimeout(v.relogio);
  return mem().nossas.delete(destino);
}

/** Desistiu ou falhou: tira o "digitando" da tela da pessoa. */
export async function pararDeDigitar(destino: string) {
  if (soltar(destino)) await (await whatsapp())?.digitar?.(destino, "parou", null).catch(() => null);
}

/** A IA começou a escrever. `destino` só quando a resposta vai mesmo sair: rascunho aparece no painel, não para a pessoa. */
export async function iaComecou(negocioId: string, oque: Digitando, destino: string | null) {
  mem().ia.set(negocioId, { oque, destino });
  avisarTela({ tipo: "ia", negocioId, estado: oque });
  if (destino) await comecarADigitar({ negocioId }, destino, oque);
}

export async function iaTerminou(negocioId: string) {
  const x = mem().ia.get(negocioId);
  if (!x) return;
  mem().ia.delete(negocioId);
  avisarTela({ tipo: "ia", negocioId, estado: null });
  if (x.destino) await pararDeDigitar(x.destino);
}
