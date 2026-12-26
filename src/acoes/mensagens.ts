"use server";

import { tr } from "@/lib/i18n";
import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { salvarConversa } from "@/lib/config";
import * as contato from "@/lib/contato";
import { EnvioBloqueado, enviarAvulsa, enviarMensagem, type Alvo } from "@/lib/conversa";
import { db } from "@/lib/db";
import * as ligacoes from "@/lib/ligacoes";
import * as mensagens from "@/lib/mensagens";
import { arquivoDe } from "@/lib/midia";
import { perfisDe } from "@/lib/midias-antigas";
import { registrarEvento } from "@/lib/negocios";
import { exigirUsuario } from "@/lib/sessao";
import { numeroLegivel } from "@/lib/telefone";

const eu = async () => ({ agente: "VOCE", agenteNome: (await exigirUsuario()).nome });

async function fazer(fn: () => Promise<string | void>): Promise<Resultado> {
  await exigirUsuario();
  try {
    const mensagem = await fn();
    revalidatePath("/conversas");
    return { ok: true, ...(mensagem ? { mensagem } : {}) };
  } catch (e) {
    return { ok: false, mensagem: e instanceof Error ? e.message : String(e) };
  }
}

export const reagirMensagem = async (id: string, emoji: string) => fazer(() => mensagens.reagir(id, emoji));
export const editarMensagem = async (id: string, texto: string) => fazer(async () => {
  if (!texto.trim()) throw new Error(tr("Escreva a mensagem."));
  await mensagens.editar(id, texto.trim());
});
export const apagarMensagens = async (ids: string[]) => fazer(async () => {
  for (const id of ids.slice(0, mensagens.MAX_ENCAMINHAR)) await mensagens.apagarParaTodos(id);
});
export const recusarLigacao = async (id: string) => fazer(() => ligacoes.recusar(id));

const contar = (r: Awaited<ReturnType<typeof mensagens.encaminhar>>) => {
  const erros = r.filter((x) => x.erro);
  if (!erros.length) return r.length === 1 ? tr("Encaminhada.") : tr("Encaminhada para {0} conversas.", r.length);
  const saiu = r.length - erros.length;
  const meio = erros.reduce((t, x) => t + x.enviadas, 0);
  throw new Error(`${saiu ? tr("Saiu para {0} de {1}. ", saiu, r.length) : ""}${meio ? tr("Em {0} saiu só uma parte. ", erros.length === 1 ? tr("uma conversa") : "algumas") : ""}${erros[0].erro}`);
};
export const encaminharMensagens = async (ids: string[], para: Alvo[]) => fazer(async () => contar(await mensagens.encaminhar(ids, para, await eu())));
export const decidirEncaminhar = async (id: string, enviar: boolean) => fazer(async () => {
  const r = await mensagens.decidirPedido(id, enviar, await eu());
  return r.length ? contar(r) : undefined;
});

/** Para quem dá para encaminhar: a esteira e as outras conversas, das mais recentes. */
export async function destinosParaEncaminhar(): Promise<{ chave: string; nome: string; detalhe: string; foto: string | null; alvo: Alvo }[]> {
  await exigirUsuario();
  const [ns, as] = await Promise.all([
    db.negocio.findMany({ where: { whatsapp: { not: null }, semWhatsapp: false, etapa: { not: "DESCARTADO" } }, orderBy: { atualizadoEm: "desc" }, take: 300, select: { id: true, nome: true, whatsapp: true, whatsappJid: true } }),
    db.conversaAvulsa.findMany({ orderBy: { ultimaEm: "desc" }, take: 300, select: { id: true, nome: true, telefone: true, jid: true } }),
  ]);
  const { de } = await perfisDe([...as.map((c) => c.jid), ...ns.map((n) => n.whatsappJid)]);
  return [
    ...as.map((c) => ({ chave: `a-${c.id}`, nome: c.nome || numeroLegivel(c.telefone) || c.jid.split("@")[0], detalhe: c.nome ? numeroLegivel(c.telefone) : "", foto: de(c.jid).foto, alvo: { conversaId: c.id } })),
    ...ns.map((n) => ({ chave: `n-${n.id}`, nome: n.nome, detalhe: numeroLegivel(n.whatsapp), foto: de(n.whatsappJid).foto, alvo: { negocioId: n.id } })),
  ];
}

export async function mandarArquivo(alvo: Alvo, f: FormData): Promise<Resultado> {
  const autor = await eu();
  try {
    const arq = f.get("arquivo");
    if (!(arq instanceof File)) return { ok: false, mensagem: tr("Escolha um arquivo.") };
    const arquivo = arquivoDe(Buffer.from(await arq.arrayBuffer()), arq.type, arq.name);
    const legenda = String(f.get("legenda") ?? "").trim().slice(0, 1024);
    const o = { arquivo, citar: String(f.get("citar") ?? "") || null, ignorarListaNegra: f.get("forcar") === "1" };
    if ("negocioId" in alvo) await enviarMensagem(alvo.negocioId, legenda, autor, { ...o, manual: true });
    else await enviarAvulsa(alvo.conversaId, legenda, o);
    revalidatePath("/conversas");
    return { ok: true };
  } catch (e) {
    const extra = e instanceof EnvioBloqueado && e.motivo === "lista_negra" ? tr(" Reescreva a legenda.") : "";
    return { ok: false, mensagem: `${e instanceof Error ? e.message : e}${extra}` };
  }
}

/** As mensagens escolhidas viram uma nota na ficha do negócio. */
export const guardarNaFicha = async (negocioId: string, ids: string[]) => fazer(async () => {
  const autor = await eu();
  const es = await db.evento.findMany({ where: { id: { in: ids.slice(0, 50) }, negocioId }, orderBy: { criadoEm: "asc" } });
  if (!es.length) throw new Error(tr("Mensagem não encontrada."));
  await registrarEvento({ negocioId, ...autor, tipo: "NOTA", texto: es.map((e) => `${e.tipo === "MENSAGEM_ENVIADA" ? tr("Nós") : tr("Cliente")}: ${e.transcricao || e.texto}`).join("\n") });
  return tr("Guardada na ficha.");
});

export async function salvarAjustesWhatsapp(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  await salvarConversa({ ligacao: f.get("ligacao") === "recusar" ? "recusar" : "avisar", confirmarLeitura: f.get("confirmarLeitura") === "1", ...(f.has("temPresenca") ? { presenca: f.get("presenca") === "1" } : {}) });
  revalidatePath("/conversas");
  return { ok: true, mensagem: tr("Salvo.") };
}

export const marcarMensagem = async (id: string, marca: { favorita?: boolean; fixada?: boolean }) => fazer(() => mensagens.marcarMensagem(id, { ...(typeof marca.favorita === "boolean" ? { favorita: marca.favorita } : {}), ...(typeof marca.fixada === "boolean" ? { fixada: marca.fixada } : {}) }));
export const apagarDaqui = async (ids: string[]) => fazer(() => mensagens.apagarDaqui(ids.slice(0, 100)));

/** Tocar num botão da mensagem ("Sim", "Ver planos") manda o texto dele, citando a mensagem. */
export const responderBotao = async (alvo: Alvo, citar: string, texto: string) => fazer(async () => {
  const autor = await eu();
  const t = String(texto).trim().slice(0, 200);
  if (!t) throw new Error(tr("Este botão não tem texto."));
  if ("negocioId" in alvo) await enviarMensagem(alvo.negocioId, t, autor, { citar, manual: true, ignorarListaNegra: true });
  else await enviarAvulsa(alvo.conversaId, t, { citar, ignorarListaNegra: true });
});

export async function abrirFicha(alvo: Alvo): Promise<contato.Ficha | { erro: string }> {
  await exigirUsuario();
  try {
    return await contato.fichaDoContato(alvo);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) };
  }
}

export const marcarConversa = async (jid: string, m: { fixada?: boolean; arquivada?: boolean; naoLida?: boolean; bloqueada?: boolean }) => fazer(() => contato.marcarConversa(jid, m));
