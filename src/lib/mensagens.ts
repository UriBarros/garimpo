import { tr } from "@/lib/i18n";
import "server-only";

import { avisarTela } from "@/lib/ao-vivo";
import { configConversa } from "@/lib/config";
import { APAGADA_AQUI } from "@/lib/contato";
import { comCartao, conferirAlvo, enviarAvulsa, enviarMensagem, type Alvo } from "@/lib/conversa";
import { db } from "@/lib/db";
import { checarTexto } from "@/lib/lista-negra";
import { apagarMidia, lerMidia } from "@/lib/midia";
import type { Autor } from "@/lib/negocios";
import { MAX_TEXTO, whatsapp, type Entrega, type Mudanca } from "@/lib/whatsapp";

/**
 * O que se faz com uma mensagem que já existe: reagir, editar, apagar, encaminhar, e o que o
 * outro lado muda nela. Vale igual para a esteira (Evento) e para as avulsas (MensagemAvulsa).
 */

type Achada = { id: string; tabela: "evento" | "avulsa"; alvo: Alvo; destino: string | null; externoId: string | null; deMim: boolean; texto: string; midia: string | null; midiaArquivo: string | null; transcricao: string | null; entrega: string | null; reacoes: string | null; apagadaEm: Date | null; vistaUnica: boolean; cartao: string | null; em: Date };

async function achar(onde: { id: string } | { externoId: string }): Promise<Achada | null> {
  const e = await db.evento.findFirst({ where: { ...onde, tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"] } }, include: { negocio: { select: { whatsappJid: true } } } });
  if (e) return { ...e, tabela: "evento", alvo: { negocioId: e.negocioId }, destino: e.negocio.whatsappJid, deMim: e.tipo === "MENSAGEM_ENVIADA", em: e.criadoEm };
  const a = await db.mensagemAvulsa.findFirst({ where: onde, include: { conversa: { select: { jid: true } } } });
  return a && { ...a, tabela: "avulsa", alvo: { conversaId: a.conversaId }, destino: a.conversa.jid, em: a.criadoEm };
}

type Dados = { texto?: string; midia?: null; midiaArquivo?: null; transcricao?: null; entrega?: string; vistaEm?: Date; reacoes?: string | null; editadaEm?: Date; apagadaEm?: Date; cartao?: null; favorita?: boolean; fixada?: boolean };
const gravar = (m: Achada, data: Dados) => (m.tabela === "evento" ? db.evento.update({ where: { id: m.id }, data }) : db.mensagemAvulsa.update({ where: { id: m.id }, data }));

/** Apagada para todos: some daqui também, para a tela, a API e a IA. */
async function sumir(m: Achada, texto = "[mensagem apagada]") {
  await gravar(m, { texto, midia: null, midiaArquivo: null, transcricao: null, reacoes: null, cartao: null, fixada: false, favorita: false, apagadaEm: new Date() });
  if (m.midiaArquivo) await apagarMidia(m.midiaArquivo);
}

export type Reacoes = { eu?: string; eles?: string };
export function lerReacoes(s: string | null | undefined): Reacoes {
  try {
    return s ? (JSON.parse(s) as Reacoes) : {};
  } catch {
    return {};
  }
}
function comReacao(m: Achada, quem: keyof Reacoes, emoji: string) {
  const r = { ...lerReacoes(m.reacoes), [quem]: emoji || undefined };
  return r.eu || r.eles ? JSON.stringify(r) : null;
}

const ORDEM: Record<Entrega, number> = { FALHOU: 0, ENVIADA: 1, ENTREGUE: 2, LIDA: 3 };
const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Chegou uma mudança pelo provedor. O tique pode vir antes de a mensagem ser gravada: espera um pouco. */
export async function mensagemMudou(m: Mudanca) {
  let x = await achar({ externoId: m.id });
  for (const ms of m.tipo === "entrega" ? [800, 3000] : []) {
    if (x) break;
    await dorme(ms);
    x = await achar({ externoId: m.id });
  }
  if (!x || x.apagadaEm) return false;
  if (m.tipo === "entrega") {
    // Fora de ordem não volta atrás: lida não vira entregue.
    if (x.entrega && ORDEM[m.entrega] <= (ORDEM[x.entrega as Entrega] ?? 0)) return false;
    await gravar(x, { entrega: m.entrega, ...(m.entrega === "LIDA" ? { vistaEm: new Date() } : {}) });
  } else if (m.tipo === "reacao") await gravar(x, { reacoes: comReacao(x, m.deMim ? "eu" : "eles", m.emoji) });
  else if (m.tipo === "edicao") await gravar(x, { texto: m.texto, editadaEm: new Date() });
  else await sumir(x);
  avisarTela({ tipo: "mensagem" });
  return true;
}

export class NaoDa extends Error {}

/** A mensagem, o provedor e a permissão de falar com aquela pessoa (modo teste, pedido de parar…). */
async function preparar(id: string, robo: boolean) {
  const m = await achar({ id });
  if (!m) throw new NaoDa(tr("Mensagem não encontrada."));
  if (!m.externoId || !m.destino) throw new NaoDa(tr("Esta mensagem não está no WhatsApp."));
  if (m.apagadaEm) throw new NaoDa(tr("Esta mensagem foi apagada."));
  await conferirAlvo(m.alvo, robo);
  const c = await whatsapp();
  if (!c) throw new NaoDa(tr("Nenhum WhatsApp ligado. Escolha um em Conexões."));
  return { m, c, destino: m.destino, ref: { id: m.externoId, deMim: m.deMim } };
}

export async function reagir(id: string, emoji: string, robo = false) {
  const { m, c, destino, ref } = await preparar(id, robo);
  if (!c.reagir) throw new NaoDa(tr("O provedor ligado não reage a mensagem."));
  await c.reagir(destino, ref, emoji);
  await gravar(m, { reacoes: comReacao(m, "eu", emoji) });
  avisarTela({ tipo: "mensagem" });
}

const MINUTO = 60_000;
/** Prazos do próprio WhatsApp. */
export const PRAZO_EDITAR = 15 * MINUTO;
export const PRAZO_APAGAR = 48 * 60 * MINUTO;

export async function editar(id: string, texto: string, robo = false) {
  const { m, c, destino, ref } = await preparar(id, robo);
  if (!c.editar) throw new NaoDa(tr("O provedor ligado não edita mensagem."));
  if (!m.deMim || m.midia) throw new NaoDa(tr("Só dá para editar texto que você mandou."));
  if (Date.now() - m.em.getTime() > PRAZO_EDITAR) throw new NaoDa(tr("O WhatsApp só deixa editar até 15 minutos depois."));
  const lista = await checarTexto(texto);
  if (!lista.ok) throw new NaoDa(tr("O texto tem termo da lista negra: {0}.", lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")));
  await c.editar(destino, ref, texto);
  await gravar(m, { texto: texto.slice(0, MAX_TEXTO), editadaEm: new Date() });
  avisarTela({ tipo: "mensagem" });
}

export async function apagarParaTodos(id: string) {
  const { m, c, destino, ref } = await preparar(id, false);
  if (!c.apagar) throw new NaoDa(tr("O provedor ligado não apaga mensagem."));
  if (!m.deMim) throw new NaoDa(tr("Só dá para apagar o que você mandou."));
  if (Date.now() - m.em.getTime() > PRAZO_APAGAR) throw new NaoDa(tr("Passou do prazo do WhatsApp para apagar."));
  await c.apagar(destino, ref);
  await sumir(m);
  avisarTela({ tipo: "mensagem" });
}

/** Marcas suas: valem só no Garimpo, com qualquer provedor. */
export async function marcarMensagem(id: string, marca: { favorita?: boolean; fixada?: boolean }) {
  const m = await achar({ id });
  if (!m) throw new NaoDa(tr("Mensagem não encontrada."));
  await gravar(m, marca);
}

/** Tira só daqui. No WhatsApp a mensagem continua. */
export async function apagarDaqui(ids: string[]) {
  const ms = (await Promise.all(ids.map((id) => achar({ id })))).filter((m): m is Achada => !!m);
  if (!ms.length) throw new NaoDa(tr("Mensagem não encontrada."));
  for (const m of ms) await sumir(m, APAGADA_AQUI);
}

// ------------------------------------------------------------------ encaminhar

export const MAX_DESTINOS = 5; // o mesmo teto do WhatsApp
export const MAX_ENCAMINHAR = 20;

/** Manda as mensagens escolhidas para cada conversa, na ordem. Para no primeiro erro de cada uma e conta o que saiu. */
export async function encaminhar(ids: string[], para: Alvo[], autor: Autor, robo = false) {
  if (!ids.length || ids.length > MAX_ENCAMINHAR) throw new NaoDa(tr("Escolha de 1 a {0} mensagens.", MAX_ENCAMINHAR));
  if (!para.length || para.length > MAX_DESTINOS) throw new NaoDa(tr("Escolha de 1 a {0} conversas.", MAX_DESTINOS));
  const msgs = (await Promise.all(ids.map((id) => achar({ id })))).filter((m): m is Achada => !!m && !m.apagadaEm).sort((a, b) => +a.em - +b.em);
  if (!msgs.length) throw new NaoDa(tr("Mensagem não encontrada."));
  // Confere tudo antes: nada sai pela metade porque uma foto antiga não tem arquivo.
  const prontas = await Promise.all(
    msgs.map(async (m) => {
      if (m.vistaUnica) throw new NaoDa(tr("Visualização única não se encaminha."));
      if (m.cartao && !m.midia) return { texto: comCartao({ texto: m.texto, cartao: m.cartao }).replace(/^\[|\]$/g, "") };
      const semTexto = /^\[[^\]]+\]$/.test(m.texto);
      if (!m.midia && !semTexto) return { texto: m.texto };
      const arq = m.midiaArquivo ? await lerMidia(m.midiaArquivo) : null;
      if (!arq) throw new NaoDa(tr("Uma das mensagens é foto, vídeo ou arquivo que não está guardado aqui. Tire ela da seleção."));
      if (m.midia === "audio") return { texto: "", audioPronto: { audio: arq.dados, mime: arq.mime, transcricao: m.transcricao } };
      const ext = m.midiaArquivo!.split(".").pop()!;
      const nome = m.texto.match(/^\[documento: (.+)\]$/)?.[1] ?? `arquivo.${ext}`;
      return { texto: semTexto ? "" : m.texto, arquivo: { tipo: m.midia === "video" ? ("video" as const) : m.midia === "documento" ? ("documento" as const) : ("imagem" as const), dados: arq.dados, mime: arq.mime, nome } };
    }),
  );
  const saiu: { alvo: Alvo; enviadas: number; erro?: string }[] = [];
  for (const alvo of para) {
    let enviadas = 0;
    try {
      for (const p of prontas) {
        const o = { ...p, encaminhada: true, ignorarListaNegra: !robo };
        if ("negocioId" in alvo) await enviarMensagem(alvo.negocioId, p.texto, autor, { ...o, manual: !robo });
        else await enviarAvulsa(alvo.conversaId, p.texto, { ...o, robo });
        enviadas++;
      }
      saiu.push({ alvo, enviadas });
    } catch (e) {
      saiu.push({ alvo, enviadas, erro: e instanceof Error ? e.message : String(e) });
    }
  }
  return saiu;
}

/** A IA quer encaminhar: ou sai na hora, ou espera o seu ok em Conversas (Ajustes → Encaminhar pela IA). */
export async function encaminharPelaIa(ids: string[], para: Alvo[], autor: Autor) {
  if ((await configConversa()).encaminharIa === "sozinha") return { esperando: false as const, resultado: await encaminhar(ids, para, autor, true) };
  if (!ids.length || ids.length > MAX_ENCAMINHAR || !para.length || para.length > MAX_DESTINOS) throw new NaoDa(tr("De 1 a {0} mensagens para 1 a {1} conversas.", MAX_ENCAMINHAR, MAX_DESTINOS));
  const achadas = await Promise.all(ids.map((id) => achar({ id })));
  if (achadas.some((m) => !m)) throw new NaoDa(tr("Mensagem não encontrada."));
  const p = await db.pedidoEncaminhar.create({ data: { mensagens: JSON.stringify(ids), destinos: JSON.stringify(para), quem: autor.agenteNome ?? tr("Agente") } });
  avisarTela({ tipo: "mensagem" });
  return { esperando: true as const, pedidoId: p.id };
}

export async function pedidosDeEncaminhar() {
  const ps = await db.pedidoEncaminhar.findMany({ orderBy: { em: "asc" }, take: 10 });
  return Promise.all(
    ps.map(async (p) => {
      const [ms, ds] = await Promise.all([
        Promise.all((JSON.parse(p.mensagens) as string[]).map((id) => achar({ id }))),
        Promise.all((JSON.parse(p.destinos) as Alvo[]).map(async (a) => ("negocioId" in a ? (await db.negocio.findUnique({ where: { id: a.negocioId }, select: { nome: true } }))?.nome : ((c) => c?.nome ?? c?.telefone)(await db.conversaAvulsa.findUnique({ where: { id: a.conversaId }, select: { nome: true, telefone: true } }))) ?? tr("conversa apagada"))),
      ]);
      return { id: p.id, quem: p.quem, textos: ms.filter((m) => !!m).map((m) => m.texto), destinos: ds };
    }),
  );
}

export async function decidirPedido(id: string, enviar: boolean, autor: Autor) {
  const p = await db.pedidoEncaminhar.findUnique({ where: { id } });
  // Quem apaga primeiro é quem envia: dois cliques não mandam duas vezes.
  if (!p || !(await db.pedidoEncaminhar.deleteMany({ where: { id } })).count) throw new NaoDa(tr("Este pedido já foi resolvido."));
  return enviar ? encaminhar(JSON.parse(p.mensagens) as string[], JSON.parse(p.destinos) as Alvo[], { ...autor, agenteNome: `${autor.agenteNome} (pedido de ${p.quem})` }) : [];
}

/** Ao abrir a conversa: confirma a leitura no WhatsApp, se você ligou isso em Ajustes. */
export async function confirmarLeitura(destino: string | null, externos: (string | null)[]) {
  const ids = externos.filter((x): x is string => !!x).slice(-50);
  if (!destino || !ids.length || !(await configConversa()).confirmarLeitura) return;
  const c = await whatsapp();
  await c?.marcarLidas?.(destino, ids).catch((e) => console.error("[leitura]", e instanceof Error ? e.message : e));
}
