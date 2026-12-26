import Link from "next/link";

import { conectarWhatsapp, desconectarWhatsapp } from "@/acoes/operacao";
import { Enviar, Form } from "@/components/cliente";
import { ConexaoWhatsapp } from "@/components/conexao-whatsapp";
import { tr } from "@/lib/i18n";
import { numeroLegivel } from "@/lib/telefone";
import type { situacaoWhatsapp } from "@/lib/whatsapp";

/** O QR, o número e os botões de ligar e desligar: os mesmos em Conversas e na primeira conta. */
export function ConectarWhatsapp({ s, primeira = false }: { s: Awaited<ReturnType<typeof situacaoWhatsapp>>; primeira?: boolean }) {
  return (
    <ConexaoWhatsapp estado={s.estado} qr={s.qr ?? null} numero={s.numero ? numeroLegivel(s.numero) : null} historico={s.historico}>
      {s.detalhe && <p className="text-[14px] text-tinta-2">{s.detalhe}</p>}
      {s.estado === "sem_configuracao" ? (
        !primeira && (
          <Link href="/conexoes?g=whatsapp" className="btn btn-acao">
            {tr("Escolher provedor")}
          </Link>
        )
      ) : s.estado === "conectado" ? (
        !primeira && (
          <form action={desconectarWhatsapp}>
            <button className="btn btn-linha">{tr("Desconectar este número")}</button>
          </form>
        )
      ) : s.estado !== "fora_do_ar" ? (
        <Form acao={conectarWhatsapp}>
          <Enviar pendente={tr("Pedindo o QR…")}>{s.qr ? tr("Gerar outro QR") : tr("Mostrar o QR code")}</Enviar>
        </Form>
      ) : null}
    </ConexaoWhatsapp>
  );
}
