import { darNomes, importarHistorico, type ConversaAntiga } from "@/lib/historico";
import { completarMidia } from "@/lib/midias-antigas";
import { servicoAutorizado } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** O serviço servicos/whatsapp manda as conversas antigas em lotes, logo depois do QR. */
export async function POST(req: Request) {
  if (!(await servicoAutorizado(req))) return Response.json({ ok: false }, { status: 401 });
  const d = (await req.json().catch(() => null)) as { conversas?: ConversaAntiga[]; nomes?: Parameters<typeof darNomes>[0]; midia?: Parameters<typeof completarMidia>[0] } | null;
  const conversas = (Array.isArray(d?.conversas) ? d.conversas : []).filter((c) => typeof c?.jid === "string" && Array.isArray(c.mensagens));
  const novas = await importarHistorico(conversas);
  if (Array.isArray(d?.nomes)) await darNomes(d.nomes.filter((n) => typeof n?.jid === "string" && !!n.nome));
  if (d?.midia?.id && d.midia.base64) await completarMidia(d.midia);
  return Response.json({ ok: true, novas });
}
