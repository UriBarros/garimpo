import { comecos, tr } from "@/lib/i18n";
import "server-only";

import { tirarPreviaDoAr } from "@/lib/cloudflare-pages";
import { db } from "@/lib/db";
import { apagarMidia } from "@/lib/midia";
import { naoChamar } from "@/lib/nao-chamar";
import { SLUG_MISTURA } from "@/lib/previas";
import { SLUG_VITRINE } from "@/lib/produtos";

/** Apagar passa por aqui, do painel ou da API: o que depende do registro sai junto ou impede. */

export async function apagarNegocio(id: string): Promise<boolean> {
  const n = await db.negocio.findUnique({ where: { id }, select: { whatsapp: true, whatsappJid: true, conversaPausada: true, previas: { where: { linkPublico: { not: null } }, select: { id: true } } } });
  if (!n) return false;
  // Quem já tinha pedido para parar antes de existir a lista também entra nela.
  if (n.conversaPausada && (await db.evento.count({ where: { negocioId: id, tipo: "NOTA", OR: comecos("Pediu para não receber").map((p) => ({ texto: { startsWith: p } })) } }))) await naoChamar(n.whatsapp);
  for (const p of n.previas) await tirarPreviaDoAr(p.id).catch((e) => console.error("[apagar] página no Cloudflare:", e instanceof Error ? e.message : e));
  const audios = await db.evento.findMany({ where: { negocioId: id, midiaArquivo: { not: null } }, select: { midiaArquivo: true } });
  // Achado.negocioId fica: é ele que impede o piloto de chamar de novo quem você já tirou.
  await db.$transaction([db.tarefa.deleteMany({ where: { negocioId: id } }), db.passoPiloto.deleteMany({ where: { negocioId: id } }), db.negocio.delete({ where: { id } })]);
  await Promise.all(audios.map((a) => apagarMidia(a.midiaArquivo!)));
  if (n.whatsappJid) await db.ligacao.deleteMany({ where: { jid: n.whatsappJid } });
  await apagarPerfil(n.whatsappJid);
  return true;
}

async function apagarPerfil(jid: string | null) {
  const f = jid ? await db.perfilWhatsapp.findUnique({ where: { jid } }) : null;
  if (!f) return;
  await db.perfilWhatsapp.deleteMany({ where: { jid: f.jid } });
  if (f.arquivo) await apagarMidia(f.arquivo);
}

/** Tira a conversa da lista daqui (no WhatsApp ela continua). */
export async function apagarConversaAvulsa(id: string) {
  const c = await db.conversaAvulsa.findUnique({ where: { id }, select: { jid: true, mensagens: { where: { midiaArquivo: { not: null } }, select: { midiaArquivo: true } } } });
  if (!c) return;
  await db.conversaAvulsa.deleteMany({ where: { id } });
  await Promise.all(c.mensagens.map((m) => apagarMidia(m.midiaArquivo!)));
  await db.ligacao.deleteMany({ where: { jid: c.jid } });
  await apagarPerfil(c.jid);
}

/** Por que este modelo não pode ser apagado (null = pode). */
export async function modeloPreso(id: string): Promise<string | null> {
  const m = await db.modelo.findUnique({ where: { id }, select: { slug: true, _count: { select: { previas: { where: { status: { not: "DESCARTADA" } } } } } } });
  if (!m) return null;
  if (m.slug === SLUG_MISTURA || m.slug === SLUG_VITRINE) return tr("É o modelo padrão: sem ele as páginas não são criadas.");
  const n = m._count.previas;
  return n ? tr("{0} este modelo e sairiam do ar. Desligue em vez de apagar.", n === 1 ? tr("Uma página de cliente usa") : tr("{0} páginas de clientes usam", n)) : null;
}

export async function apagarModelo(id: string): Promise<boolean> {
  const preso = await modeloPreso(id);
  if (preso) throw new Error(preso);
  return (await db.modelo.deleteMany({ where: { id } })).count > 0;
}
