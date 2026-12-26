import { linkStripe } from "@/lib/checkout";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Botão de pagar da Stripe: a sessão dela vence em 24 h, então o endereço é conferido no clique. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const c = await db.cobranca.findUnique({ where: { token }, select: { id: true, urlPagamento: true } });
  const destino = c ? await linkStripe(c.id).catch(() => c.urlPagamento) : null;
  return new Response(null, { status: 307, headers: { location: destino ?? `/pagar/${encodeURIComponent(token)}` } });
}
