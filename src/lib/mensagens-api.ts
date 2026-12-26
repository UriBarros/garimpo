import { tr } from "@/lib/i18n";
import "server-only";

import { ErroApi } from "@/lib/api";
import { EnvioBloqueado } from "@/lib/conversa";
import { NaoDa } from "@/lib/mensagens";
import { arquivoDe } from "@/lib/midia";
import { lerCartao } from "@/lib/whatsapp";

/** Recusa com motivo vira 409 (404 se não existe), não erro interno. */
export async function traduzir<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof EnvioBloqueado) throw new ErroApi(e.motivo === "nao_encontrado" ? 404 : 409, e.motivo, e.message, e.extra);
    if (e instanceof NaoDa) throw new ErroApi(e.message === tr("Mensagem não encontrada.") ? 404 : 409, "nao_da", e.message);
    throw e;
  }
}

type Linha = { externoId: string | null; citaTexto: string | null; encaminhada: boolean; vistaUnica: boolean; cartao: string | null; favorita: boolean; entrega: string | null; reacoes: string | null; editadaEm: Date | null; apagadaEm: Date | null };
/** Só o que tem: agente paga por cada campo que lê. */
export const extrasApi = (m: Linha) => ({
  ...(m.citaTexto ? { respondeA: m.citaTexto } : {}),
  ...(m.encaminhada ? { encaminhada: true } : {}),
  ...(lerCartao(m.cartao) ? { cartao: lerCartao(m.cartao) } : {}),
  ...(m.favorita ? { favorita: true } : {}),
  ...(m.vistaUnica ? { vistaUnica: true } : {}),
  ...(m.entrega ? { entrega: m.entrega } : {}),
  ...(m.reacoes ? { reacoes: JSON.parse(m.reacoes) as unknown } : {}),
  ...(m.editadaEm ? { editada: true } : {}),
  ...(m.apagadaEm ? { apagada: true } : {}),
});

export function lerArquivo(a: { base64: string; nome: string; mime?: string }) {
  try {
    return arquivoDe(Buffer.from(a.base64, "base64"), a.mime, a.nome);
  } catch (e) {
    throw new ErroApi(400, "arquivo_invalido", e instanceof Error ? e.message : String(e));
  }
}
