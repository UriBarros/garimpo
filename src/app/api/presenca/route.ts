import { configConversa } from "@/lib/config";
import { conferirAlvo, type Alvo } from "@/lib/conversa";
import { db } from "@/lib/db";
import { acompanhar, euDigito } from "@/lib/presenca";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** A conversa aberta no painel: "ver" acompanha a pessoa; o resto mostra a ela que você está escrevendo. */
export async function POST(req: Request) {
  if (!(await usuarioAtual())) return Response.json({ ok: false }, { status: 401 });
  const d = (await req.json().catch(() => null)) as { negocioId?: unknown; conversaId?: unknown; oque?: unknown } | null;
  const alvo: Alvo | null = typeof d?.negocioId === "string" ? { negocioId: d.negocioId } : typeof d?.conversaId === "string" ? { conversaId: d.conversaId } : null;
  const oque = (["ver", "digitando", "gravando", "parou"] as const).find((x) => x === d?.oque);
  if (!alvo || !oque) return Response.json({ ok: false }, { status: 400 });
  if (!(await configConversa()).presenca) return Response.json({ ok: true, presenca: null });
  const destino = "negocioId" in alvo ? (await db.negocio.findUnique({ where: { id: alvo.negocioId }, select: { whatsappJid: true } }))?.whatsappJid : (await db.conversaAvulsa.findUnique({ where: { id: alvo.conversaId }, select: { jid: true } }))?.jid;
  if (!destino) return Response.json({ ok: true, presenca: null });
  if (oque === "ver") return Response.json({ ok: true, presenca: await acompanhar(destino) });
  // Quem não pode receber mensagem também não vê você digitando.
  const pode = await conferirAlvo(alvo, false).then(() => true, () => false);
  if (pode) await euDigito(alvo, destino, oque);
  return Response.json({ ok: true });
}
