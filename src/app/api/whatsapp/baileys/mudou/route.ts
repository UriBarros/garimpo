import { registrarLigacao } from "@/lib/ligacoes";
import { mensagemMudou } from "@/lib/mensagens";
import { chegouPresenca } from "@/lib/presenca";
import { servicoAutorizado, type LigacaoRecebida, type Mudanca, type Presenca } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

/** O serviço servicos/whatsapp avisa: tique, reação, edição, apagada, ligação e quem está digitando. */
export async function POST(req: Request) {
  if (!(await servicoAutorizado(req))) return Response.json({ ok: false }, { status: 401 });
  const d = (await req.json().catch(() => null)) as (Mudanca & { ligacao?: undefined; presenca?: undefined }) | { ligacao?: undefined; presenca: Presenca } | { presenca?: undefined; ligacao: Omit<LigacaoRecebida, "em"> & { em: string } } | null;
  if (d?.presenca?.destinos?.length) chegouPresenca(d.presenca);
  else if (d?.ligacao?.id) await registrarLigacao({ ...d.ligacao, em: new Date(d.ligacao.em) });
  else if (d && "id" in d && d.id) await mensagemMudou(d);
  else return Response.json({ ok: false }, { status: 400 });
  return Response.json({ ok: true });
}
