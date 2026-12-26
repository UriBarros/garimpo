import { fusoDoCliente } from "@/lib/cliente-pais";
import { tr } from "@/lib/i18n";
import "server-only";

import { avisarTela } from "@/lib/ao-vivo";
import { configConversa, salvarConversa, type ConfigConversa } from "@/lib/config";
import { db } from "@/lib/db";
import { checarTexto, type Violacao } from "@/lib/lista-negra";
import { passadasParaVoce } from "@/lib/esperando";
import { avancarEtapa, extrasDe, registrarEvento, type Autor, type ExtrasMensagem } from "@/lib/negocios";
import { apagarMidia, salvarMidia } from "@/lib/midia";
import { comecarADigitar, pararDeDigitar, soltar } from "@/lib/presenca";
import { inicioDoDia, pareceAutomatica, pedidoExplicito, respostaAutomatica } from "@/lib/regras";
import { naoChamar, pediuParaParar } from "@/lib/nao-chamar";
import { mesmoNumero, variantes } from "@/lib/telefone";
import { ErroVoz, falar, transcrever } from "@/lib/voz";
import { lerCartao, MAX_TEXTO, resumoCartao, SO_NO_CELULAR, whatsapp, type ArquivoEnviar, type Citada, type Recebida } from "@/lib/whatsapp";

/**
 * Conversa: o único caminho de envio. Toda mensagem passa pelas travas, na
 * ordem: pausado, conversa parada, descartado, sem WhatsApp, modo teste,
 * limite diário, espaçamento entre primeiras mensagens, lista negra e conexão.
 */

export type Bloqueio =
  | "nao_encontrado"
  | "pausado"
  | "conversa_parada"
  | "descartado"
  | "sem_whatsapp"
  | "modo_teste"
  | "limite_diario"
  | "espacamento"
  | "lista_negra"
  | "sem_provedor"
  | "desconectado"
  | "sem_voz"
  | "fora_do_horario"
  | "aquecendo"
  | "nome_conferir";

export class EnvioBloqueado extends Error {
  constructor(
    readonly motivo: Bloqueio,
    mensagem: string,
    readonly extra: { liberaEm?: string | null; violacoes?: Violacao[] } = {},
  ) {
    super(mensagem);
  }
}

export const enviosDeHoje = () => db.evento.count({ where: { tipo: "MENSAGEM_ENVIADA", porAgente: true, criadoEm: { gte: inicioDoDia() } } });

/** Com quem se fala: um negócio da esteira ou uma conversa avulsa. */
export type Alvo = { negocioId: string } | { conversaId: string };

type AlvoNegocio = { id: string; nome: string; whatsapp: string | null; whatsappJid: string | null; semWhatsapp: boolean; conversaPausada: boolean; etapa: string; pais: string | null };

async function travas(c: ConfigConversa, n: AlvoNegocio, primeira: boolean, manual: boolean, espacar = !manual, entrega = false): Promise<EnvioBloqueado | null> {
  const { lerTravas, dentroDoHorario } = await import("@/lib/travas");
  const t = await lerTravas();
  if (c.pausado && !manual) return new EnvioBloqueado("pausado", tr("A conversa automática está pausada. Ligue em Travas."));
  if (await pediuParaParar(n.whatsapp)) return new EnvioBloqueado("conversa_parada", tr("Esta pessoa pediu para não receber mensagens. Só envie se ela voltar a falar com você: libere a conversa."));
  // Pagou depois que a IA passou a conversa para você: a entrega sai. Parada à mão, não.
  if (n.conversaPausada && !(entrega && (await passadasParaVoce([n.id])).size)) return new EnvioBloqueado("conversa_parada", tr("A conversa com este negócio está parada (pediu para parar, pediu uma pessoa ou foi parada à mão)."));
  if (n.etapa === "DESCARTADO") return new EnvioBloqueado("descartado", tr("Negócio descartado. Volte a etapa para conversar."));
  // Contato que veio do WhatsApp sem mostrar o número ainda dá para responder.
  if ((!n.whatsapp && !n.whatsappJid) || n.semWhatsapp) return new EnvioBloqueado("sem_whatsapp", tr("Este negócio não tem WhatsApp."));
  if (c.somenteTeste && !mesmoNumero(n.whatsapp, c.numerosTeste)) return new EnvioBloqueado("modo_teste", tr("Modo teste ligado: só envia para os números de teste."));
  if (!manual && !dentroDoHorario(t.horario, new Date(), fusoDoCliente(n))) return new EnvioBloqueado("fora_do_horario", tr("Fora do horário de envio ({0} às {1}). Mude em Travas.", t.horario.inicio, t.horario.fim));
  if (!manual && t.limiteDia.ligado && (await enviosDeHoje()) >= c.limiteDia) return new EnvioBloqueado("limite_diario", tr("Limite de {0} envios por dia atingido.", c.limiteDia));
  // Vale também para quem aperta enviar no painel: para o número novo, tanto faz quem disparou.
  if (primeira && t.aquecimento.ligado && !(await db.evento.count({ where: { negocioId: n.id, tipo: "RESPOSTA_RECEBIDA" } }))) {
    const { motivoAquecendo, nomeParaConferir, situacaoAquecimento } = await import("@/lib/aquecimento");
    const a = await situacaoAquecimento(t.aquecimento);
    if (a.restam <= 0) return new EnvioBloqueado("aquecendo", motivoAquecendo(a));
    if (!manual && nomeParaConferir(n.nome)) return new EnvioBloqueado("nome_conferir", tr("\"{0}\" não parece nome de pessoa nem de negócio. Confira e envie pelo painel.", n.nome));
  }
  if (primeira && espacar && t.espacamento.ligado && c.proximoEnvioEm && new Date(c.proximoEnvioEm) > new Date()) {
    return new EnvioBloqueado("espacamento", tr("Espaçamento entre primeiras mensagens: aguarde."), { liberaEm: c.proximoEnvioEm });
  }
  return null;
}

export type SituacaoEnvio = { pode: boolean; primeira: boolean; motivo?: Bloqueio; mensagem?: string; liberaEm?: string | null };

export async function situacaoEnvio(negocioId: string): Promise<SituacaoEnvio> {
  const [c, n] = await Promise.all([configConversa(), carregar(negocioId)]);
  if (!n) return { pode: false, primeira: false, motivo: "nao_encontrado", mensagem: tr("Negócio não encontrado.") };
  const primeira = n._count.eventos === 0;
  const b = await travas(c, n, primeira, false);
  return b ? { pode: false, primeira, motivo: b.motivo, mensagem: b.message, liberaEm: b.extra.liberaEm ?? null } : { pode: true, primeira };
}

const carregar = (id: string) =>
  db.negocio.findUnique({
    where: { id },
    select: { id: true, nome: true, whatsapp: true, whatsappJid: true, semWhatsapp: true, conversaPausada: true, etapa: true, pais: true, _count: { select: { eventos: { where: { tipo: "MENSAGEM_ENVIADA" } } } } },
  });

/**
 * Envia. `manual` = uma pessoa no painel apertou enviar: ignora pausa, limite
 * diário e espaçamento (as travas de robô), mas nunca a lista negra, o modo
 * teste nem o pedido de parar.
 */
export type OpcoesEnvio = {
  manual?: boolean;
  /** Mesmo manual, respeita o espaçamento entre primeiras mensagens (aprovar vários rascunhos do piloto de uma vez). */
  espacar?: boolean;
  ignorarListaNegra?: boolean;
  /** Mensagem de depois da venda: a pausa para uma pessoa atender não segura a entrega. */
  entrega?: boolean;
  /** Vira nota de voz com a Voz ligada em Conexões (o texto fica como transcrição). */
  emAudio?: boolean;
  /** Escrita pela IA: aparece marcada e conta os tokens. */
  porIa?: boolean;
  tokens?: number | null;
  /** Áudio gravado no navegador (já em ogg/opus): vai como nota de voz, sem gerar voz. */
  audioPronto?: { audio: Buffer; mime: string; ptt?: boolean; transcricao?: string | null } | null;
} & OpcoesDaMensagem;

type OpcoesDaMensagem = {
  /** Foto, vídeo ou documento; o texto vira a legenda. */
  arquivo?: Omit<ArquivoEnviar, "legenda"> | null;
  /** Id (daqui) da mensagem que esta responde. */
  citar?: string | null;
  encaminhada?: boolean;
};

/** A mensagem citada tem que ser da mesma conversa. */
async function citada(id: string | null | undefined, alvo: Alvo): Promise<Citada | null> {
  if (!id) return null;
  const m = "negocioId" in alvo ? await db.evento.findFirst({ where: { id, negocioId: alvo.negocioId, tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"] } } }) : await db.mensagemAvulsa.findFirst({ where: { id, conversaId: alvo.conversaId } });
  if (!m?.externoId || m.apagadaEm) return null;
  return { id: m.externoId, deMim: "tipo" in m ? m.tipo === "MENSAGEM_ENVIADA" : m.deMim, texto: (m.midia === "audio" && m.transcricao) || m.texto };
}

const NOME_ARQUIVO = { imagem: "[imagem]", video: "[vídeo]" };
const textoDoArquivo = (a: NonNullable<OpcoesDaMensagem["arquivo"]>, legenda: string) => legenda || (a.tipo === "documento" ? `[documento: ${a.nome}]` : NOME_ARQUIVO[a.tipo]);

type Fala = { audio: Buffer; mime: string; arquivo: string } | null;
type Cliente = NonNullable<Awaited<ReturnType<typeof whatsapp>>>;

/** O envio em si, igual para a esteira e para as avulsas. Devolve o que gravar na mensagem. */
async function entregar(cliente: Cliente, destino: string, texto: string, primeira: boolean, fala: Fala, o: OpcoesDaMensagem & Pick<OpcoesEnvio, "audioPronto">, alvo: Alvo) {
  const c = await citada(o.citar, alvo);
  const opcoes = { primeira, citar: cliente.sabe.includes("responder") ? c : null, encaminhada: o.encaminhada };
  const extras: ExtrasMensagem = { entrega: "ENVIADA", encaminhada: !!o.encaminhada, ...(opcoes.citar ? { citaId: opcoes.citar.id, citaTexto: opcoes.citar.texto, citaDeMim: opcoes.citar.deMim } : {}) };
  soltar(destino);
  if (o.arquivo) {
    if (!cliente.enviarMidia) throw new EnvioBloqueado("sem_provedor", tr("O provedor ligado não manda arquivo."));
    const midiaArquivo = await salvarMidia(o.arquivo.dados, o.arquivo.mime, o.arquivo.tipo);
    try {
      const r = await cliente.enviarMidia(destino, { ...o.arquivo, legenda: texto }, opcoes);
      return { r, campos: { ...extras, texto: textoDoArquivo(o.arquivo, texto), midia: o.arquivo.tipo as string, midiaArquivo } };
    } catch (e) {
      await apagarMidia(midiaArquivo);
      throw e;
    }
  }
  if (fala) return { r: await cliente.enviarAudio(destino, fala.audio, fala.mime, opcoes), campos: { ...extras, texto: "[áudio]", midia: "audio", midiaArquivo: fala.arquivo, transcricao: o.audioPronto ? (o.audioPronto.transcricao ?? null) : texto } };
  return { r: await cliente.enviar(destino, texto, opcoes), campos: { ...extras, texto } };
}

const global = globalThis as unknown as { envioGarimpo?: Promise<unknown> };

/** Um envio por vez: vários pedidos juntos leriam as travas antes de o primeiro contar, e passariam todos. */
function umPorVez<T>(fazer: () => Promise<T>): Promise<T> {
  const vez = (global.envioGarimpo ?? Promise.resolve()).then(fazer, fazer);
  global.envioGarimpo = vez.catch(() => null);
  return vez;
}

export const enviarMensagem = (negocioId: string, texto: string, autor: Autor, opcoes: OpcoesEnvio = {}) => umPorVez(() => enviarAgora(negocioId, texto, autor, opcoes));

async function enviarAgora(negocioId: string, texto: string, autor: Autor, opcoes: OpcoesEnvio) {
  const manual = !!opcoes.manual;
  const [c, n] = await Promise.all([configConversa(), carregar(negocioId)]);
  if (!n) throw new EnvioBloqueado("nao_encontrado", tr("Negócio não encontrado."));
  const primeira = n._count.eventos === 0;
  const espacar = opcoes.espacar ?? !manual;
  const b = await travas(c, n, primeira, manual, espacar, opcoes.entrega);
  if (b) throw b;

  if (!opcoes.ignorarListaNegra && texto) {
    const lista = await checarTexto(texto);
    if (!lista.ok) {
      throw new EnvioBloqueado("lista_negra", tr("O texto tem {0} da lista negra: {1}.", lista.violacoes.length === 1 ? tr("um termo") : `${lista.violacoes.length} termos`, lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")), { violacoes: lista.violacoes });
    }
  }

  const cliente = await whatsapp();
  if (!cliente) throw new EnvioBloqueado("sem_provedor", tr("Nenhum WhatsApp ligado. Escolha um em Conexões."));
  const situacao = await cliente.situacao();
  if (situacao.estado !== "conectado") throw new EnvioBloqueado("desconectado", tr("O WhatsApp não está conectado."));
  if (primeira && (await import("@/lib/travas").then((m) => m.conferirNumeroAquecido(situacao.numero)))) {
    throw new EnvioBloqueado("aquecendo", tr("O número conectado mudou: o aquecedor recomeçou do dia 1. Ajuste a data no Aquecedor se ele já é antigo."));
  }

  let destino = n.whatsappJid;
  if (!destino) {
    destino = await cliente.verificar(n.whatsapp!);
    if (!destino) {
      await db.negocio.update({ where: { id: n.id }, data: { semWhatsapp: true } });
      throw new EnvioBloqueado("sem_whatsapp", tr("Este número não tem WhatsApp."));
    }
    await db.negocio.update({ where: { id: n.id }, data: { whatsappJid: destino } });
  }

  // A voz é gerada antes de reservar a vaga: se a voz falhar, nada foi gasto.
  let fala: { audio: Buffer; mime: string; arquivo: string } | null = null;
  if (opcoes.audioPronto) fala = { ...opcoes.audioPronto, arquivo: await salvarMidia(opcoes.audioPronto.audio, opcoes.audioPronto.mime) };
  else if (opcoes.emAudio) {
    await comecarADigitar({ negocioId }, destino, "gravando");
    try {
      const f = await falar(texto, { tipo: "voz", negocioId });
      fala = { ...f, arquivo: await salvarMidia(f.audio, f.mime) };
    } catch (e) {
      await pararDeDigitar(destino);
      throw new EnvioBloqueado("sem_voz", e instanceof ErroVoz ? e.message : tr("Não deu para gerar a voz: {0}", e instanceof Error ? e.message : String(e)));
    }
  }

  // Reserva a vaga da primeira mensagem antes de enviar.
  if (primeira && espacar && (await import("@/lib/travas").then((m) => m.lerTravas())).espacamento.ligado) {
    const min = Math.max(30, c.intervaloMinSeg);
    const max = Math.max(min, c.intervaloMaxSeg);
    await salvarConversa({ proximoEnvioEm: new Date(Date.now() + (min + Math.random() * (max - min)) * 1000).toISOString() });
  }

  const { r, campos } = await entregar(cliente, destino, texto, primeira, fala, opcoes, { negocioId });
  const evento = await db.$transaction(async (tx) => {
    // O aviso do provedor pode chegar antes da resposta dele: vale este registro, que sabe quem mandou.
    await tx.evento.deleteMany({ where: { externoId: r.id, tipo: "MENSAGEM_ENVIADA" } });
    const e = await registrarEvento(
      {
        negocioId: n.id,
        ...autor,
        tipo: "MENSAGEM_ENVIADA",
        externoId: r.id,
        porAgente: !manual,
        criadoEm: r.em,
        porIa: opcoes.porIa,
        tokens: opcoes.tokens ?? null,
        ...campos,
      },
      tx,
    );
    await tx.negocio.updateMany({ where: { id: n.id, contatadoEm: null }, data: { contatadoEm: new Date() } });
    await avancarEtapa(n.id, "CONTATADO", autor, tx);
    await marcarEnviada(n.id, texto, tx);
    return e;
  });
  avisarTela({ tipo: "mensagem" });
  return { eventoId: evento.id, externoId: r.id, enviadaEm: evento.criadoEm, primeira };
}

/** O link foi na mensagem: a página não pode mais mudar para o cliente. */
async function marcarEnviada(negocioId: string, texto: string, c: Parameters<typeof registrarEvento>[1] & object) {
  if (!/https?:\/\//.test(texto)) return;
  const ps = await c.previa.findMany({ where: { negocioId, status: "RASCUNHO" }, select: { id: true, slug: true, linkPublico: true } });
  const foram = ps.filter((p) => texto.includes(`/p/${p.slug}`) || (p.linkPublico && texto.includes(p.linkPublico))).map((p) => p.id);
  if (foram.length) await c.previa.updateMany({ where: { id: { in: foram } }, data: { status: "ENVIADA" } });
}

/** Foto, vídeo ou documento que chegou. Não baixou: a mensagem entra do mesmo jeito, só com o texto. */
async function guardarMidia(m: NonNullable<Recebida["midia"]>) {
  try {
    const dados = m.base64 ? Buffer.from(m.base64, "base64") : await m.buscar?.();
    return dados?.length ? { midia: m.tipo as string, midiaArquivo: await salvarMidia(dados, m.mime, m.tipo) } : {};
  } catch (e) {
    console.error("[conversa] mídia não baixou:", e instanceof Error ? e.message : e);
    return {};
  }
}

/** Áudio que chegou: guarda o arquivo e transcreve (se houver Transcrição ligada). */
async function processarAudio(a: NonNullable<Recebida["audio"]>, negocioId: string | null = null): Promise<{ arquivo: string | null; transcricao: string | null }> {
  let dados: Buffer | null = null;
  try {
    dados = a.base64 ? Buffer.from(a.base64, "base64") : a.buscar ? await a.buscar() : null;
  } catch (e) {
    console.error("[conversa] áudio não baixou:", e instanceof Error ? e.message : e);
  }
  if (!dados?.length) return { arquivo: null, transcricao: null };
  const arquivo = await salvarMidia(dados, a.mime).catch(() => null);
  let transcricao: string | null = null;
  try {
    transcricao = (await transcrever(dados, a.mime, { tipo: "transcricao", negocioId }))?.trim() || null;
  } catch (e) {
    console.error("[conversa] transcrição falhou:", e instanceof Error ? e.message : e);
  }
  return { arquivo, transcricao };
}

/** Transcreve de novo um áudio já guardado (botão "Transcrever" e API). */
export async function retranscrever(eventoId: string) {
  const { lerMidia } = await import("@/lib/midia");
  const e = await db.evento.findUnique({ where: { id: eventoId }, select: { midiaArquivo: true, negocioId: true } });
  const m = e?.midiaArquivo ? await lerMidia(e.midiaArquivo) : null;
  if (!m) throw new Error(tr("Este evento não tem áudio guardado."));
  const t = await transcrever(m.dados, m.mime, { tipo: "transcricao", negocioId: e!.negocioId });
  if (t === null) throw new Error(tr("Nenhuma Transcrição ligada. Conecte uma em Conexões → Transcrição."));
  await db.evento.update({ where: { id: eventoId }, data: { transcricao: t } });
  return t;
}

/** Quem não está na agenda às vezes vem com o número mascarado no lugar do nome ("+55∙∙∙∙24"). */
export const nomeReal = (n: string | null | undefined) => (n?.trim() && !/[∙•·*]{3,}/.test(n) ? n.trim().slice(0, 120) : null);

/** A mesma pessoa chega ora pelo número, ora pelo código interno do WhatsApp (@lid): é uma conversa só. */
export async function avulsaDe(jid: string, telefone: string | null, c: Pick<typeof db, "conversaAvulsa"> = db) {
  const vs = variantes(telefone);
  return (await c.conversaAvulsa.findUnique({ where: { jid } })) ?? (vs.length ? c.conversaAvulsa.findFirst({ where: { telefone: { in: vs } } }) : null);
}

/** Quem mandou mensagem e não está na esteira: vai para "Todas as conversas". */
async function gravarAvulsa(m: Recebida, conteudo: { texto: string; midia: string | null; midiaArquivo: string | null; transcricao: string | null } & ExtrasMensagem, quando: Date) {
  if (await db.mensagemAvulsa.findUnique({ where: { externoId: m.id }, select: { id: true } })) return "repetida" as const;
  const telefone = m.telefone ?? (m.destino.includes("@s.whatsapp.net") || /^\d+$/.test(m.destino) ? m.destino.split("@")[0] : null);
  const ja = await avulsaDe(m.destino, telefone);
  const nome = nomeReal(m.nome);
  const conversa = await db.conversaAvulsa.upsert({
    where: { jid: ja?.jid ?? m.destino },
    update: { ultimaEm: quando, ...(nome && !m.deMim && !ja?.nome ? { nome } : {}), ...(telefone ? { telefone } : {}), ...(m.deMim ? { naoLidas: 0 } : { naoLidas: { increment: 1 } }) },
    create: { jid: m.destino, telefone, nome: m.deMim ? null : nome, ultimaEm: quando, naoLidas: m.deMim ? 0 : 1 },
  });
  if (!m.deMim && pedidoDe(conteudo.transcricao ?? conteudo.texto) === "parar") await naoChamar(telefone);
  await db.mensagemAvulsa.create({
    data: {
      conversaId: conversa.id,
      externoId: m.id,
      deMim: m.deMim,
      texto: conteudo.texto.slice(0, MAX_TEXTO),
      midia: conteudo.midia,
      midiaArquivo: conteudo.midiaArquivo,
      transcricao: conteudo.transcricao,
      ...extrasDe(conteudo),
      automatica: !m.deMim && (deRobo(m) || pareceAutomatica(conteudo.texto)),
      criadoEm: quando,
    },
  });
  return "avulsa" as const;
}

/** Nem todo provedor diz o texto ou de quem é a mensagem citada: se ela está aqui, vale a daqui. */
async function deQuem(c: NonNullable<Recebida["citada"]>): Promise<ExtrasMensagem> {
  const [e, a] = await Promise.all([db.evento.findUnique({ where: { externoId: c.id }, select: { texto: true, tipo: true, transcricao: true } }), db.mensagemAvulsa.findUnique({ where: { externoId: c.id }, select: { texto: true, deMim: true, transcricao: true } })]);
  const x = e ?? a;
  return { citaId: c.id, citaTexto: x ? (x.texto === "[áudio]" && x.transcricao) || x.texto : c.texto, citaDeMim: e ? e.tipo === "MENSAGEM_ENVIADA" : (a?.deMim ?? c.deMim) };
}

/** Botão de resposta e menu só saem de sistema: o aplicativo não deixa uma pessoa mandar. */
const deRobo = (m: Recebida) => !!(m.cartao?.lista || m.cartao?.cartoes || m.cartao?.botoes?.some((b) => b.tipo === "resposta"));

/** Menu automático ("digite 1", "não envie áudio") não é pedido de ninguém. */
export const pedidoDe = (texto: string) => (pareceAutomatica(texto) ? null : pedidoExplicito(texto));

/** Grava a mensagem que chegou no negócio certo e move a etapa. Número fora da esteira vira conversa avulsa. */
export async function receberMensagem(m: Recebida) {
  const r = (await completarAviso(m)) ? "gravada" : await gravarRecebida(m);
  if (r === "gravada" || r === "avulsa") await db.marcaConversa.updateMany({ where: { jid: m.destino, arquivada: true }, data: { arquivada: false } });
  if (r !== "repetida") avisarTela({ tipo: "mensagem" });
  return r;
}

/** O aviso "só no celular" chegou antes e agora veio a mensagem de verdade: ela toma o lugar. */
async function completarAviso(m: Recebida) {
  if (m.texto === SO_NO_CELULAR) return false;
  const onde = { externoId: m.id, texto: SO_NO_CELULAR };
  const [e, a] = await Promise.all([db.evento.findFirst({ where: onde, select: { id: true } }), db.mensagemAvulsa.findFirst({ where: onde, select: { id: true } })]);
  if (!e && !a) return false;
  const audio = m.audio ? await processarAudio(m.audio, null) : null;
  const midia = audio ? { midia: "audio", midiaArquivo: audio.arquivo, transcricao: audio.transcricao } : m.midia ? await guardarMidia(m.midia) : {};
  const data = { texto: m.texto.slice(0, MAX_TEXTO), cartao: m.cartao ? JSON.stringify(m.cartao) : null, encaminhada: !!m.encaminhada, vistaUnica: !!m.vistaUnica, ...midia };
  if (e) await db.evento.update({ where: { id: e.id }, data });
  else await db.mensagemAvulsa.update({ where: { id: a!.id }, data });
  return true;
}

/** O texto e, junto, o que o cartão mostra: é o que a IA e a API leem. */
export const comCartao = (m: { texto: string; cartao: string | null }) => {
  const c = lerCartao(m.cartao);
  const r = c && resumoCartao(c);
  return r ? `${m.texto.startsWith("[") ? "" : `${m.texto}\n`}[${r}]` : m.texto;
};

async function gravarRecebida(m: Recebida): Promise<"gravada" | "repetida" | "avulsa"> {
  if ((await db.evento.count({ where: { externoId: m.id } })) || (await db.mensagemAvulsa.count({ where: { externoId: m.id } }))) return "repetida";
  const vs = variantes(m.telefone ?? m.destino.split("@")[0]);
  const n = await db.negocio.findFirst({
    where: { OR: [{ whatsappJid: m.destino }, ...(vs.length ? [{ whatsapp: { in: vs } }] : [])] },
    orderBy: { criadoEm: "asc" },
    select: { id: true, whatsapp: true, whatsappJid: true },
  });
  const quando = Number.isFinite(m.em.getTime()) && m.em.getTime() <= Date.now() ? m.em : new Date();

  // Áudio: arquivo + transcrição. As regras (automática, parar, humano) rodam sobre o texto transcrito.
  const audio = m.audio ? await processarAudio(m.audio, n?.id ?? null) : null;
  const midia = audio ? { midia: "audio", midiaArquivo: audio.arquivo, transcricao: audio.transcricao } : m.midia ? await guardarMidia(m.midia) : {};
  const texto = audio?.transcricao ?? m.texto;
  const extras: ExtrasMensagem = { encaminhada: m.encaminhada, vistaUnica: m.vistaUnica, cartao: m.cartao ? JSON.stringify(m.cartao) : null, ...(m.deMim ? { entrega: "ENVIADA" } : {}), ...(m.citada ? await deQuem(m.citada) : {}) };

  if (!n) return gravarAvulsa(m, { texto: audio ? "[áudio]" : m.texto, midia: null, midiaArquivo: null, transcricao: null, ...midia, ...extras }, quando);
  const jid = n.whatsappJid ? {} : { whatsappJid: m.destino };

  if (m.deMim) {
    await db.$transaction(async (tx) => {
      await registrarEvento({ negocioId: n.id, agente: "VOCE", tipo: "MENSAGEM_ENVIADA", texto: audio ? "[áudio]" : m.texto, externoId: m.id, criadoEm: quando, ...midia, ...extras }, tx);
      if (!n.whatsappJid) await tx.negocio.update({ where: { id: n.id }, data: jid });
      await tx.negocio.updateMany({ where: { id: n.id, contatadoEm: null }, data: { contatadoEm: quando } });
      await avancarEtapa(n.id, "CONTATADO", { agente: "CONVERSA" }, tx);
      await marcarEnviada(n.id, m.texto, tx);
    });
    return "gravada";
  }

  const [anteriores, nossa] = await Promise.all([
    db.evento.count({ where: { negocioId: n.id, tipo: "RESPOSTA_RECEBIDA" } }),
    db.evento.findFirst({ where: { negocioId: n.id, tipo: "MENSAGEM_ENVIADA" }, orderBy: { criadoEm: "desc" }, select: { criadoEm: true } }),
  ]);
  // O pedido vem antes: um "não quero" digitado em 5 segundos é de gente, não de robô.
  const pedido = pedidoDe(texto);
  const automatica = !audio && !pedido && (deRobo(m) || respostaAutomatica({ texto, primeiraResposta: anteriores === 0, recebidaEm: quando, nossaUltimaEm: nossa?.criadoEm ?? null }));
  if (pedido === "parar") await naoChamar(n.whatsapp ?? m.telefone);

  const evento = await db.$transaction(async (tx) => {
    const e = await registrarEvento({ negocioId: n.id, agente: "CONVERSA", tipo: "RESPOSTA_RECEBIDA", texto: audio ? (audio.transcricao ?? "[áudio]") : m.texto, externoId: m.id, automatica, criadoEm: quando, ...midia, ...extras }, tx);
    await tx.negocio.update({
      where: { id: n.id },
      data: { ...jid, ...(automatica ? { respostaAutomatica: true } : {}), ...(pedido ? { conversaPausada: true } : {}) },
    });
    if (!automatica) await avancarEtapa(n.id, "RESPONDEU", { agente: "CONVERSA" }, tx);
    if (pedido) {
      await registrarEvento({ negocioId: n.id, agente: "CONVERSA", tipo: "NOTA", texto: pedido === "parar" ? tr("Pediu para não receber mais mensagens. Conversa parada.") : tr("Pediu para falar com uma pessoa. Conversa parada.") }, tx);
    }
    return e;
  });

  // Resposta humana: a IA (se ligada) responde depois de um atraso, sem segurar o webhook.
  if (!automatica && !pedido && m.texto !== SO_NO_CELULAR) {
    const { agendarResposta } = await import("@/lib/ia/agente");
    await agendarResposta(n.id, evento.id, !!audio).catch((e) => console.error("[ia]", e instanceof Error ? e.message : e));
  }
  return "gravada";
}

// ------------------------------------------------------------------ conversas avulsas

/** Envio numa conversa avulsa (fora da esteira). `robo` = pela API: valem também a pausa, o horário e o pedido de parar. */
export const enviarAvulsa = (conversaId: string, texto: string, opcoes: OpcoesAvulsa = {}) => umPorVez(() => enviarAvulsaAgora(conversaId, texto, opcoes));

type OpcoesAvulsa = { ignorarListaNegra?: boolean; robo?: boolean; emAudio?: boolean; audioPronto?: OpcoesEnvio["audioPronto"] } & OpcoesDaMensagem;

async function travasAvulsa(c: ConfigConversa, conv: { jid: string; telefone: string | null }, robo: boolean) {
  if (robo) {
    const { lerTravas, dentroDoHorario } = await import("@/lib/travas");
    const { horario } = await lerTravas();
    if (c.pausado) throw new EnvioBloqueado("pausado", tr("A conversa automática está pausada."));
    if (await pediuParaParar(conv.telefone)) throw new EnvioBloqueado("conversa_parada", tr("Esta pessoa pediu para não receber mensagens."));
    if (!dentroDoHorario(horario, new Date(), fusoDoCliente({ whatsapp: conv.telefone }))) throw new EnvioBloqueado("fora_do_horario", tr("Fora do horário de envio ({0} às {1}).", horario.inicio, horario.fim));
  }
  if (c.somenteTeste && !mesmoNumero(conv.telefone ?? conv.jid.split("@")[0], c.numerosTeste)) throw new EnvioBloqueado("modo_teste", tr("Modo teste ligado: só envia para os números de teste."));
}

/** Reagir, editar e apagar também chegam na pessoa: passam pelas mesmas travas de quem fala. */
export async function conferirAlvo(alvo: Alvo, robo: boolean) {
  const c = await configConversa();
  if ("conversaId" in alvo) {
    const conv = await db.conversaAvulsa.findUnique({ where: { id: alvo.conversaId } });
    if (!conv) throw new EnvioBloqueado("nao_encontrado", tr("Conversa não encontrada."));
    return travasAvulsa(c, conv, robo);
  }
  const n = await carregar(alvo.negocioId);
  if (!n) throw new EnvioBloqueado("nao_encontrado", tr("Negócio não encontrado."));
  const b = await travas(c, n, false, !robo);
  if (b) throw b;
}

async function enviarAvulsaAgora(conversaId: string, texto: string, opcoes: OpcoesAvulsa) {
  const [c, conv] = await Promise.all([configConversa(), db.conversaAvulsa.findUnique({ where: { id: conversaId } })]);
  if (!conv) throw new EnvioBloqueado("nao_encontrado", tr("Conversa não encontrada."));
  await travasAvulsa(c, conv, !!opcoes.robo);
  if (!opcoes.ignorarListaNegra && texto) {
    const lista = await checarTexto(texto);
    if (!lista.ok) throw new EnvioBloqueado("lista_negra", tr("O texto tem termo da lista negra: {0}.", lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")), { violacoes: lista.violacoes });
  }
  const cliente = await whatsapp();
  if (!cliente) throw new EnvioBloqueado("sem_provedor", tr("Nenhum WhatsApp ligado. Escolha um em Conexões."));
  if ((await cliente.situacao()).estado !== "conectado") throw new EnvioBloqueado("desconectado", tr("O WhatsApp não está conectado."));
  let fala: { audio: Buffer; mime: string; arquivo: string } | null = null;
  if (opcoes.audioPronto) fala = { ...opcoes.audioPronto, arquivo: await salvarMidia(opcoes.audioPronto.audio, opcoes.audioPronto.mime) };
  else if (opcoes.emAudio) {
    await comecarADigitar({ conversaId }, conv.jid, "gravando");
    try {
      const f = await falar(texto, { tipo: "voz" });
      fala = { ...f, arquivo: await salvarMidia(f.audio, f.mime) };
    } catch (e) {
      await pararDeDigitar(conv.jid);
      throw new EnvioBloqueado("sem_voz", e instanceof Error ? e.message : String(e));
    }
  }
  const { r, campos } = await entregar(cliente, conv.jid, texto, false, fala, opcoes, { conversaId });
  await db.$transaction([
    // Mesmo caso de enviarMensagem: o aviso pode ter chegado antes.
    db.mensagemAvulsa.deleteMany({ where: { externoId: r.id, deMim: true } }),
    db.mensagemAvulsa.create({ data: { conversaId: conv.id, externoId: r.id, deMim: true, ...campos, criadoEm: r.em } }),
    db.conversaAvulsa.update({ where: { id: conv.id }, data: { ultimaEm: r.em, naoLidas: 0 } }),
  ]);
  avisarTela({ tipo: "mensagem" });
  return { externoId: r.id };
}

/** Põe a conversa avulsa na esteira: cria o negócio e leva as mensagens junto. */
export async function avulsaParaNegocio(conversaId: string, nome: string | null, autor: Autor) {
  const conv = await db.conversaAvulsa.findUnique({ where: { id: conversaId }, include: { mensagens: { orderBy: { criadoEm: "asc" } } } });
  if (!conv) throw new Error(tr("Conversa não encontrada."));
  const { criarNegocio } = await import("@/lib/negocios");
  const numero = conv.telefone?.replace(/^55(?=\d{10,11}$)/, "") ?? null;
  const r = await criarNegocio({ nome: (nome || conv.nome || numero || tr("Contato do WhatsApp")).slice(0, 120), whatsapp: numero, origem: "whatsapp" }, autor);
  await db.$transaction(async (tx) => {
    await tx.negocio.update({ where: { id: r.negocio.id }, data: { whatsappJid: conv.jid } });
    const primeira = conv.mensagens.find((x) => x.deMim)?.criadoEm;
    if (primeira) await tx.negocio.updateMany({ where: { id: r.negocio.id, contatadoEm: null }, data: { contatadoEm: primeira } });
    for (const x of conv.mensagens) {
      if (x.externoId && (await tx.evento.findUnique({ where: { externoId: x.externoId }, select: { id: true } }))) continue;
      await registrarEvento(
        { negocioId: r.negocio.id, agente: x.deMim ? "VOCE" : "CONVERSA", tipo: x.deMim ? "MENSAGEM_ENVIADA" : "RESPOSTA_RECEBIDA", texto: x.texto, externoId: x.externoId, automatica: x.automatica, criadoEm: x.criadoEm, midia: x.midia, midiaArquivo: x.midiaArquivo, transcricao: x.transcricao, ...extrasDe(x), lidaEm: new Date() },
        tx,
      );
    }
    if (conv.mensagens.some((x) => !x.deMim && !x.automatica)) await avancarEtapa(r.negocio.id, "RESPONDEU", { agente: "CONVERSA" }, tx);
    else if (conv.mensagens.some((x) => x.deMim)) await avancarEtapa(r.negocio.id, "CONTATADO", { agente: "CONVERSA" }, tx);
    await tx.conversaAvulsa.delete({ where: { id: conv.id } });
  });
  return r.negocio.id;
}
