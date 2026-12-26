import { tr } from "@/lib/i18n";
import "server-only";

import { ativo, integracao, type Valores } from "@/lib/config";
import { iguais } from "@/lib/cripto";
import { baileys } from "@/lib/whatsapp/baileys";
import type { ClienteWhatsapp, Situacao } from "@/lib/whatsapp/contrato";
import { evolution } from "@/lib/whatsapp/evolution";
import { meta } from "@/lib/whatsapp/meta";
import { zapi } from "@/lib/whatsapp/zapi";

export * from "@/lib/whatsapp/contrato";
export { WhatsappIndisponivel } from "@/lib/whatsapp/comum";

const FABRICAS: Record<string, (v: Valores) => ClienteWhatsapp> = { baileys, evolution, meta, zapi };

export function clienteDe(provedor: string, v: Valores): ClienteWhatsapp {
  const f = FABRICAS[provedor];
  if (!f) throw new Error(tr("Provedor de WhatsApp desconhecido: {0}", provedor));
  return f(v);
}

/** O cliente do provedor ligado em Conexões; null se nenhum está ligado. */
export async function whatsapp(): Promise<ClienteWhatsapp | null> {
  const a = await ativo("whatsapp");
  if (!a) return null;
  return FABRICAS[a.id]?.(a.valores) ?? null;
}

/** Chamada que veio do serviço servicos/whatsapp (cabeçalho x-whatsapp-token). */
export async function servicoAutorizado(req: Request) {
  const v = await integracao("whatsapp", "baileys");
  const token = String(v?.token ?? process.env.WHATSAPP_TOKEN ?? "");
  return !!token && iguais(req.headers.get("x-whatsapp-token") ?? "", token);
}

export async function situacaoWhatsapp(): Promise<Situacao> {
  const c = await whatsapp();
  if (!c) return { provedor: null, estado: "sem_configuracao", qr: null, numero: null };
  return c.situacao();
}
