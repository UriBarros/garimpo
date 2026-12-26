import { dinheiro, tr } from "@/lib/i18n";
import "server-only";

import type { Alvo } from "@/lib/conversa";
import { db } from "@/lib/db";
import { AGENTES, ETAPAS, NOME_ETAPA, ordemEtapa, type Etapa } from "@/lib/etapas";
import { ligacoesDe } from "@/lib/ligacoes";
import { perfisDe } from "@/lib/midias-antigas";
import { urlMidia } from "@/lib/midia";
import { numeroLegivel } from "@/lib/telefone";
import { whatsapp } from "@/lib/whatsapp";

/** O que aparece ao clicar na foto: quem é, em que pé está e tudo que já aconteceu. */

export const APAGADA_AQUI = "[apagada aqui]";
const FALAS = ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"];

export type Ficha = Awaited<ReturnType<typeof fichaDoContato>>;

export async function fichaDoContato(alvo: Alvo) {
  const n = "negocioId" in alvo ? await db.negocio.findUnique({ where: { id: alvo.negocioId }, include: { cobrancas: { orderBy: { criadoEm: "desc" }, take: 5 } } }) : null;
  const a = "conversaId" in alvo ? await db.conversaAvulsa.findUnique({ where: { id: alvo.conversaId } }) : null;
  if (!n && !a) throw new Error(tr("Conversa não encontrada."));
  const jid = n?.whatsappJid ?? a?.jid ?? null;
  const telefone = n?.whatsapp ?? a?.telefone ?? null;
  const campos = { id: true, texto: true, criadoEm: true, midia: true, midiaArquivo: true, automatica: true, favorita: true } as const;
  const [perfis, ligacoes, marca, produto, c, andou, bruto] = await Promise.all([
    perfisDe([jid]),
    ligacoesDe(jid, telefone),
    jid ? db.marcaConversa.findUnique({ where: { jid } }) : null,
    n?.produtoId ? db.produto.findUnique({ where: { id: n.produtoId }, select: { nome: true } }) : null,
    whatsapp(),
    n ? db.evento.findMany({ where: { negocioId: n.id, tipo: { notIn: [...FALAS, "RASCUNHO_IA"] } }, orderBy: { criadoEm: "asc" }, select: { id: true, tipo: true, texto: true, criadoEm: true, agente: true, agenteNome: true } }) : [],
    n
      ? db.evento.findMany({ where: { negocioId: n.id, tipo: { in: FALAS }, texto: { not: APAGADA_AQUI } }, orderBy: { criadoEm: "asc" }, select: { ...campos, tipo: true } }).then((es) => es.map((e) => ({ ...e, deMim: e.tipo === "MENSAGEM_ENVIADA" })))
      : db.mensagemAvulsa.findMany({ where: { conversaId: a!.id, texto: { not: APAGADA_AQUI } }, orderBy: { criadoEm: "asc" }, select: { ...campos, deMim: true } }),
  ]);
  const perfil = perfis.de(jid);
  const minhas = bruto.filter((m) => m.deMim);
  const deles = bruto.filter((m) => !m.deMim);
  const deGente = bruto.filter((m) => m.deMim || !m.automatica);
  const ultima = deGente.at(-1);

  // Quanto a pessoa costuma demorar: do seu recado até a primeira resposta dela.
  const esperas: number[] = [];
  deGente.forEach((m, i) => { const ant = deGente[i - 1]; if (ant?.deMim && !m.deMim) esperas.push(+m.criadoEm - +ant.criadoEm); });
  esperas.sort((x, y) => x - y);

  const trajetoria = [
    ...andou.map((e) => ({ id: e.id, tipo: e.tipo, texto: e.texto, quem: e.agenteNome ?? AGENTES[e.agente] ?? null, em: e.criadoEm })),
    ...(minhas[0] ? [{ id: "p1", tipo: "FALA", texto: tr("Primeira mensagem sua"), quem: null, em: minhas[0].criadoEm }] : []),
    ...(deles[0] ? [{ id: "p2", tipo: "FALA", texto: tr("Primeira mensagem da pessoa"), quem: null, em: deles[0].criadoEm }] : []),
    ...ligacoes.map((l) => ({ id: l.id, tipo: "LIGACAO", texto: l.estado === "PERDIDA" ? tr("Ligação perdida") : l.estado === "RECUSADA" ? tr("Ligação recusada") : tr("Ligação"), quem: null, em: l.em })),
  ].sort((x, y) => +y.em - +x.em);

  const chegouEm = (etapa: Etapa) => (etapa === "ENCONTRADO" ? n!.criadoEm : (andou.find((e) => e.tipo === "ETAPA_MUDOU" && e.texto.split("→").at(-1)!.trim().startsWith(NOME_ETAPA[etapa]))?.criadoEm ?? null));
  const midias = bruto.filter((m) => m.midiaArquivo).reverse();
  return {
    alvo,
    jid,
    nome: n?.nome ?? a?.nome ?? perfil.comercial ?? (numeroLegivel(telefone) || tr("Sem nome")),
    numero: numeroLegivel(telefone),
    ...perfil,
    bloqueada: !!marca?.bloqueada,
    podeBloquear: !!c?.bloquear && !!jid,
    negocio: n && {
      id: n.id,
      etapa: n.etapa,
      nomeEtapa: NOME_ETAPA[n.etapa as Etapa] ?? n.etapa,
      parada: n.conversaPausada,
      trilho: ETAPAS.filter((e) => e.id !== "DESCARTADO").map((e) => ({ id: e.id, nome: e.nome, passou: n.etapa !== "DESCARTADO" && ordemEtapa(e.id) <= ordemEtapa(n.etapa), em: chegouEm(e.id) })),
      dados: [[tr("Vende para"), produto?.nome], [tr("Cidade"), n.cidade], [tr("Ramo"), n.categoria], ["Instagram", n.instagram], [tr("Site"), n.site], [tr("Fechou por"), n.valorFechado ? dinheiro(n.valorFechado, n.moedaFechada ?? "BRL") : null]].filter((x): x is [string, string] => !!x[1]),
      cobrancas: n.cobrancas.map((x) => ({ id: x.id, titulo: x.titulo, valor: dinheiro(x.valor, x.moeda), status: x.status })),
    },
    espera: ultima ? { voce: !ultima.deMim, desde: ultima.criadoEm } : null,
    numeros: { enviadas: minhas.length, recebidas: deles.length, ligacoes: ligacoes.length, desde: bruto[0]?.criadoEm ?? null, costumaResponder: esperas.length >= 3 ? esperas[Math.floor(esperas.length / 2)] : null },
    trajetoria: trajetoria.slice(0, 80),
    fotos: midias.filter((m) => m.midia === "imagem" || m.midia === "video").slice(0, 60).map((m) => ({ id: m.id, video: m.midia === "video", url: urlMidia(m.midiaArquivo)! })),
    arquivos: midias.filter((m) => m.midia === "documento").slice(0, 40).map((m) => ({ id: m.id, nome: m.texto.match(/^\[documento: (.+)\]$/)?.[1] ?? tr("Documento"), url: urlMidia(m.midiaArquivo)! })),
    links: bruto.flatMap((m) => (m.texto.match(/https?:\/\/[^\s<>"]+/g) ?? []).map((url) => ({ id: m.id, url }))).reverse().slice(0, 40),
    favoritas: bruto.filter((m) => m.favorita).reverse().slice(0, 40).map((m) => ({ id: m.id, texto: m.texto, minha: m.deMim, em: m.criadoEm })),
  };
}

/** Fixar, arquivar e marcar como não lida valem só no Garimpo; bloquear vai para o WhatsApp. */
export async function marcarConversa(jid: string, m: { fixada?: boolean; arquivada?: boolean; naoLida?: boolean; bloqueada?: boolean }) {
  if (m.bloqueada !== undefined) {
    const c = await whatsapp();
    if (!c?.bloquear) throw new Error(tr("O provedor ligado não bloqueia contato. Bloqueie pelo celular."));
    await c.bloquear(jid, m.bloqueada);
  }
  const { fixada, ...resto } = m;
  const data = { ...resto, ...(fixada === undefined ? {} : { fixadaEm: fixada ? new Date() : null }), ...(m.arquivada ? { fixadaEm: null } : {}) };
  await db.marcaConversa.upsert({ where: { jid }, update: data, create: { jid, ...data } });
}
