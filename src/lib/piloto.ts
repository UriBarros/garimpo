import { fusoDoCliente, idiomaDoCliente } from "@/lib/cliente-pais";
import { comecos, fusoDoPais, relogio, tr, tradutor } from "@/lib/i18n";
import "server-only";

import { guardarBusca, ligarAchado } from "@/lib/achados";
import { nomeParaConferir } from "@/lib/aquecimento";
import { escolher, oQueFunciona } from "@/lib/aprendido";
import { EnvioBloqueado, enviarMensagem, situacaoEnvio, type Bloqueio } from "@/lib/conversa";
import { configConversa } from "@/lib/config";
import { db } from "@/lib/db";
import { linkDaPrevia } from "@/lib/ia/agente";
import { checarTexto } from "@/lib/lista-negra";
import { criarNegocio, registrarEvento } from "@/lib/negocios";
import type { Produto } from "@/generated/prisma/client";
import { gerarPrevia } from "@/lib/previas";
import { acabou, modeloDoProduto, precoDe, produtoDo, produtoEmFoco } from "@/lib/produtos";
import { buscarPorTipo, fontesLigadas, type Lugar } from "@/lib/rastro";
import { inicioDoDia } from "@/lib/regras";
import { temSiteProprio } from "@/lib/site";
import { normalizarNumero, variantes } from "@/lib/telefone";
import { pareceCelular } from "@/lib/telefone-celular";
import { dentroDoHorario, lerTravas } from "@/lib/travas";

/**
 * Piloto automático: acha, prepara a prévia, chama e retoma, com os textos do dono.
 *
 * - Cada passo com cada negócio existe uma vez só no banco (negócio + número do
 *   passo): reiniciar no meio não manda em dobro.
 * - Todo envio passa por enviarMensagem, então vale tudo de Travas e do Aquecedor.
 * - Respondeu, pediu para parar, fechou ou você assumiu a conversa: ele sai de cena.
 * - Quase ninguém responde, ou muita gente pede para parar: ele se desliga e avisa.
 */

export type ConfigPiloto = {
  ligado: boolean;
  modo: "rascunho" | "automatico";
  nichos: string[];
  cidades: string[];
  /** De que país são essas cidades. */
  pais: string;
  porDia: number;
  notaMin: number;
  semSite: boolean;
  modeloId: string | null;
  /** O que ele vende. Vazio = o produto em foco. */
  produtoId: string | null;
  aberturas: string[];
  retomadas: { dias: number; texto: string }[];
  /** Quando foi ligado: o freio só olha daqui para a frente. */
  desde: string | null;
  /** Por que se desligou sozinho. */
  parada: string | null;
  busca: { dia: string; vezes: number; em: string | null; vez: number; aviso: string | null };
};

const PADRAO: ConfigPiloto = {
  ligado: false, modo: "rascunho", nichos: [], cidades: [], pais: "BR", porDia: 5, notaMin: 0, semSite: false, modeloId: null, produtoId: null,
  aberturas: [], retomadas: [], desde: null, parada: null, busca: { dia: "", vezes: 0, em: null, vez: 0, aviso: null },
};
const AUTOR = { agente: "PILOTO", agenteNome: "Piloto" };
const DIA = 86_400_000;
const BUSCAS_POR_DIA = 4;
const ENTRE_BUSCAS_MS = 10 * 60_000;
const ESPERA_MS = 10 * 60_000;
const PRESO_MS = 10 * 60_000;
const MARCAS = ["nome", "cidade", "ramo", "link", "produto", "preco"] as const;

export async function lerPiloto(): Promise<ConfigPiloto> {
  const v = (await db.config.findUnique({ where: { chave: "piloto" } }))?.valor;
  try {
    const x = v ? (JSON.parse(v) as Partial<ConfigPiloto>) : {};
    return { ...PADRAO, ...x, busca: { ...PADRAO.busca, ...x.busca } };
  } catch {
    return PADRAO;
  }
}

export async function gravarPiloto(parte: Partial<ConfigPiloto>) {
  const valor = JSON.stringify({ ...(await lerPiloto()), ...parte });
  await db.config.upsert({ where: { chave: "piloto" }, update: { valor }, create: { chave: "piloto", valor } });
}

const marcasDe = (t: string) => [...t.matchAll(/\{\s*([\p{L}_]+)\s*\}/gu)].map((m) => m[1].toLowerCase());

/** O cliente consegue abrir o link da prévia? (endereço público, ou Cloudflare publicando sozinho) */
export async function temLinkPublico() {
  const { configPages } = await import("@/lib/cloudflare-pages");
  if ((await configPages())?.automatico) return true;
  return !!(await linkDaPrevia({ slug: "x", linkPublico: null, expiraEm: new Date(Date.now() + DIA) }));
}

/** O que falta para ligar. Lista vazia = pode. */
export async function oQueFalta(c: ConfigPiloto): Promise<string[]> {
  const f: string[] = [];
  if (process.env.VERCEL) f.push(tr("Na Vercel não há programa rodando o tempo todo, e o piloto precisa de um. Use no seu computador ou numa VPS."));
  const produto = await produtoDoPiloto(c);
  if (!produto) f.push(c.produtoId ? tr("O produto escolhido foi desligado ou apagado. Escolha outro.") : tr("Cadastre o que você vende em Produtos."));
  else if (acabou(produto)) f.push(tr("{0} está sem estoque.", produto.nome));
  if (!c.nichos.length || !c.cidades.length) f.push(tr("Diga quem procurar e em qual cidade."));
  if (!c.aberturas.length) f.push(tr("Escreva a primeira mensagem."));
  if (!(await fontesLigadas()).length) f.push(tr("Ligue uma fonte de busca em Conexões → Rastro."));
  const textos = [...c.aberturas, ...c.retomadas.map((r) => r.texto)];
  const estranhas = [...new Set(textos.flatMap(marcasDe))].filter((m) => !(MARCAS as readonly string[]).includes(m));
  if (estranhas.length) f.push(tr("Não conheço {0}. Use {1}.", estranhas.map((m) => `{${m}}`).join(", "), MARCAS.map((m) => `{${m}}`).join(", ")));
  if (produto && !produto.preco && textos.some((t) => marcasDe(t).includes("preco"))) f.push(tr("Sua mensagem usa {preco}, mas {0} está sem preço.", produto.nome));
  if (textos.some((t) => marcasDe(t).includes("link")) && !(await temLinkPublico())) f.push(tr("Sua mensagem usa {link}, mas a prévia só abre no seu computador. Ligue o Cloudflare em Conexões → Publicação, com “publicar sozinho”."));
  for (const t of textos) {
    const r = await checarTexto(t);
    if (!r.ok) {
      f.push(tr("Tem termo da lista negra: {0}.", r.violacoes.map((v) => `“${v.trecho}”`).join(", ")));
      break;
    }
  }
  return f;
}

export function escrever(base: string, n: { nome: string; cidade: string | null; categoria: string | null; pais?: string | null; whatsapp?: string | null }, link: string | null, produto: Produto | null = null) {
  const idioma = idiomaDoCliente(n);
  const dele = tradutor(idioma);
  const v: Record<string, string> = { produto: produto?.nome ?? "", preco: produto ? precoDe(produto, idioma) : "", nome: n.nome, cidade: n.cidade && !/^(\d+ km de |perto do alvo)/.test(n.cidade) ? n.cidade.split(",")[0] : dele("sua cidade"), ramo: n.categoria?.toLowerCase() ?? dele("seu ramo"), link: link ?? "" };
  return base.replace(/\{\s*([\p{L}_]+)\s*\}/gu, (tudo, k: string) => v[k.toLowerCase()] ?? tudo).trim();
}

// ------------------------------------------------------------ uma volta

const global = globalThis as unknown as { voltaPiloto?: Promise<void> };

/** Roda a cada minuto. Duas voltas ao mesmo tempo viram uma só. */
export function voltaDoPiloto(agora = new Date()): Promise<void> {
  global.voltaPiloto ??= volta(agora).finally(() => {
    global.voltaPiloto = undefined;
  });
  return global.voltaPiloto;
}

async function volta(agora: Date) {
  // Parou no meio de um envio: a mensagem pode ter saído, então não repete.
  await db.passoPiloto.updateMany({ where: { estado: "ENVIANDO", atualizadoEm: { lt: new Date(agora.getTime() - PRESO_MS) } }, data: { estado: "FALHOU", motivo: tr("O sistema parou durante o envio. Confira se saiu.") } });
  await limparRascunhos();
  const cfg = await lerPiloto();
  if (await mandarAprovadas(cfg, agora)) return;
  if (!cfg.ligado) return;
  const freio = await freou(cfg, agora);
  if (freio) return gravarPiloto({ ligado: false, parada: freio });
  if (!dentroDoHorario((await lerTravas()).horario, agora, fusoDoPais(cfg.pais))) return;
  await garimpar(cfg, agora);
  // A busca pode demorar: se você desligou no meio, nada mais sai.
  const depois = await lerPiloto();
  if (depois.ligado) await andar(depois, agora);
}

async function freou(cfg: ConfigPiloto, agora: Date): Promise<string | null> {
  const desde = cfg.desde ? new Date(cfg.desde) : new Date(0);
  const ids = (await db.passoPiloto.findMany({ where: { passo: 0, estado: "ENVIADA", enviadoEm: { gte: desde } }, orderBy: { enviadoEm: "desc" }, take: 900, select: { negocioId: true, enviadoEm: true } }));
  if (ids.length < 3) return null;
  const todos = ids.map((x) => x.negocioId);
  const maduros = ids.filter((x) => x.enviadoEm!.getTime() < agora.getTime() - DIA).map((x) => x.negocioId);
  const [responderam, pararam] = await Promise.all([
    db.negocio.count({ where: { id: { in: maduros }, eventos: { some: { tipo: "RESPOSTA_RECEBIDA", automatica: false } } } }),
    db.negocio.count({ where: { id: { in: todos }, eventos: { some: { tipo: "NOTA", agente: "CONVERSA", OR: comecos("Pediu para não receber").map((p) => ({ texto: { startsWith: p } })) } } } }),
  ]);
  if (pararam >= 3 && pararam / todos.length >= 0.1) return tr("{0} de {1} pediram para parar. Reveja a mensagem ou o público antes de ligar de novo.", pararam, todos.length);
  if (maduros.length >= 20 && responderam / maduros.length < 0.05) return tr("Só {0} de {1} responderam. Insistir assim arrisca seu número: troque a mensagem ou o público.", responderam, maduros.length);
  return null;
}

const diaDe = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: relogio() }).format(d);

async function garimpar(cfg: ConfigPiloto, agora: Date) {
  const hoje = await db.negocio.count({ where: { origem: "piloto", criadoEm: { gte: inicioDoDia(agora) } } });
  // Poucos por volta: gerar e publicar prévia leva um tempo, e o próximo minuto continua.
  let falta = Math.min(3, cfg.porDia - hoje);
  if (falta <= 0) return;
  const produto = await produtoDoPiloto(cfg);
  if (!produto || acabou(produto)) return gravarPiloto({ busca: { ...cfg.busca, aviso: produto ? tr("{0} acabou: não procuro gente nova até repor o estoque.", produto.nome) : tr("Sem produto para oferecer: escolha um no piloto.") } });
  let lista = await candidatos(cfg);
  if (lista.length < falta) {
    if (!(await buscarMais(cfg, agora))) return;
    lista = await candidatos(cfg);
  }
  const modeloId = await modeloDoPiloto(cfg, produto);
  if (!modeloId) return gravarPiloto({ busca: { ...(await lerPiloto()).busca, aviso: tr("O modelo escolhido não existe mais. Escolha outro.") } });
  const aprendido = (await oQueFunciona(agora)).mensagem;
  for (const a of lista) {
    if (falta <= 0) break;
    const lugar: Lugar = { placeId: a.placeId, nome: a.nome, endereco: a.endereco, nota: a.nota, totalAvaliacoes: a.avaliacoes, site: a.site, telefone: a.telefone, linkMaps: a.linkMaps, categoria: a.categoria, latitude: a.latitude, longitude: a.longitude };
    const r = await criarNegocio({ nome: a.nome, telefone: a.telefone, whatsapp: normalizarNumero(a.telefone, a.pais), cidade: a.cidade, pais: a.pais, categoria: a.categoria, endereco: a.endereco, site: a.site, nota: a.nota, avaliacoes: a.avaliacoes, linkMaps: a.linkMaps, placeId: a.placeId, origem: "piloto", produtoId: produto.id }, AUTOR);
    await ligarAchado(lugar, a.cidade ?? "", r.negocio.id);
    if (!r.novo) continue;
    falta--;
    try {
      await gerarPrevia(r.negocio.id, modeloId, {}, AUTOR);
    } catch (e) {
      await registrarEvento({ negocioId: r.negocio.id, ...AUTOR, tipo: "NOTA", texto: tr("Não consegui gerar a prévia: {0}", e instanceof Error ? e.message : String(e)) });
      continue;
    }
    // Conta o que já está na fila, senão uma leva inteira sairia com a mesma mensagem.
    const naFila = await db.passoPiloto.groupBy({ by: ["base"], where: { passo: 0, estado: { in: ["PRONTO", "RASCUNHO"] } }, _count: { _all: true } });
    const linhas = cfg.aberturas.map((chave) => {
      const l = aprendido.find((x) => x.chave === chave) ?? { chave, contatados: 0, responderam: 0, fecharam: 0 };
      const extra = naFila.find((x) => x.base === chave)?._count._all ?? 0;
      return l.contatados < 15 ? { ...l, contatados: l.contatados + extra } : l;
    });
    await db.passoPiloto.create({ data: { negocioId: r.negocio.id, passo: 0, base: escolher(cfg.aberturas, linhas), texto: "", rodarEm: agora } });
  }
}

/** Lugares das buscas do piloto que ainda ninguém chamou, do mais promissor para o menos. */
async function candidatos(cfg: ConfigPiloto) {
  const achados = await db.achado.findMany({
    where: { negocioId: null, pais: cfg.pais, telefone: { not: null }, buscas: { some: { busca: { termo: { in: cfg.nichos }, cidade: { in: cfg.cidades } } } } },
    orderBy: { ultimaVez: "desc" },
    take: 400,
  });
  const avulsas = new Set((await db.conversaAvulsa.findMany({ where: { telefone: { not: null } }, select: { telefone: true } })).flatMap((c) => variantes(c.telefone)));
  const pontos = (a: (typeof achados)[number]) => (temSiteProprio(a.site) ? 0 : cfg.semSite ? 40 : 0) + Math.min(30, Math.log10((a.avaliacoes ?? 0) + 1) * 15) + (a.nota ?? 3) * 5;
  return achados
    .filter((a) => pareceCelular(a.telefone, a.pais) && (!cfg.semSite || !temSiteProprio(a.site)) && (!cfg.notaMin || (a.nota ?? 0) >= cfg.notaMin) && !nomeParaConferir(a.nome) && !variantes(normalizarNumero(a.telefone, a.pais)).some((v) => avulsas.has(v)))
    .sort((x, y) => pontos(y) - pontos(x));
}

/** Uma busca por vez, alternando nicho e cidade, no máximo 4 por dia e com intervalo. */
async function buscarMais(cfg: ConfigPiloto, agora: Date): Promise<boolean> {
  const dia = diaDe(agora);
  const b = cfg.busca.dia === dia ? cfg.busca : { ...cfg.busca, dia, vezes: 0, em: null };
  if (b.vezes >= BUSCAS_POR_DIA || (b.em && agora.getTime() - Date.parse(b.em) < ENTRE_BUSCAS_MS)) return false;
  const alvos = cfg.nichos.flatMap((nicho) => cfg.cidades.map((cidade) => ({ nicho, cidade })));
  const alvo = alvos[b.vez % alvos.length];
  // Grava antes: se a busca travar ou cair, não fica tentando sem parar.
  const busca = { ...b, vezes: b.vezes + 1, em: agora.toISOString(), vez: b.vez + 1, aviso: null as string | null };
  await gravarPiloto({ busca });
  try {
    const ja = await db.achado.findMany({ where: { cidade: alvo.cidade, pais: cfg.pais, placeId: { not: null } }, select: { placeId: true }, take: 20, orderBy: { ultimaVez: "desc" } });
    const r = await buscarPorTipo(alvo.nicho, alvo.cidade, 20, ja.map((x) => x.placeId!), { semSite: cfg.semSite, pais: cfg.pais });
    if (r.lugares.length) await guardarBusca({ termo: alvo.nicho, cidade: alvo.cidade, pais: cfg.pais, modo: "tipo", autor: "Piloto", resultado: r });
    else await gravarPiloto({ busca: { ...busca, aviso: tr("Nada novo de {0} em {1}.", alvo.nicho, alvo.cidade) } });
    return r.lugares.length > 0;
  } catch (e) {
    await gravarPiloto({ busca: { ...busca, aviso: tr("A busca falhou: {0}", e instanceof Error ? e.message : String(e)) } });
    return false;
  }
}

async function modeloDoPiloto(cfg: ConfigPiloto, produto: Produto) {
  if (!cfg.modeloId) return modeloDoProduto(produto);
  return (await db.modelo.findUnique({ where: { id: cfg.modeloId }, select: { id: true } }))?.id ?? null;
}

export async function produtoDoPiloto(cfg: Pick<ConfigPiloto, "produtoId">): Promise<Produto | null> {
  // Escolheu um e ele saiu do catálogo: melhor parar do que vender outro com a mensagem errada.
  return cfg.produtoId ? db.produto.findFirst({ where: { id: cfg.produtoId, ativo: true } }) : produtoEmFoco();
}

// ------------------------------------------------------------ os passos

type Passo = { id: string; negocioId: string; passo: number; base: string };

/** Motivo para o piloto sair de cena com este negócio (null = segue). */
async function sair(p: Passo): Promise<string | null> {
  const n = await db.negocio.findUnique({
    where: { id: p.negocioId },
    select: { etapa: true, conversaPausada: true, eventos: { where: { tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"] } }, select: { tipo: true, automatica: true, criadoEm: true } } },
  });
  if (!n) return tr("Negócio apagado.");
  if (n.conversaPausada) return tr("Conversa parada.");
  if (["RESPONDEU", "FECHADO", "DESCARTADO"].includes(n.etapa)) return n.etapa === "RESPONDEU" ? tr("Respondeu. Agora é com você.") : tr("Saiu da prospecção.");
  if (n.eventos.some((e) => e.tipo === "RESPOSTA_RECEBIDA" && !e.automatica)) return tr("Respondeu. Agora é com você.");
  if (p.passo === 0) return n.eventos.some((e) => e.tipo === "MENSAGEM_ENVIADA") ? tr("Você já chamou.") : null;
  const antes = await db.passoPiloto.findUnique({ where: { negocioId_passo: { negocioId: p.negocioId, passo: p.passo - 1 } }, select: { enviadoEm: true } });
  return n.eventos.some((e) => e.tipo === "MENSAGEM_ENVIADA" && antes?.enviadoEm && e.criadoEm > antes.enviadoEm) ? tr("Você assumiu a conversa.") : null;
}

/** Bloqueio que não passa sozinho: esperar não adianta. */
const SEM_VOLTA: Bloqueio[] = ["nao_encontrado", "conversa_parada", "descartado", "sem_whatsapp"];
const PRECISA_OLHAR: Bloqueio[] = ["lista_negra", "nome_conferir"];

async function andar(cfg: ConfigPiloto, agora: Date) {
  const passos = await db.passoPiloto.findMany({ where: { estado: "PRONTO", rodarEm: { lte: agora } }, orderBy: [{ passo: "desc" }, { rodarEm: "asc" }], take: 15 });
  for (const p of passos) {
    const fim = await sair(p);
    if (fim) {
      await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "CANCELADA", motivo: fim } });
      continue;
    }
    const n = await db.negocio.findUniqueOrThrow({ where: { id: p.negocioId }, select: { nome: true, cidade: true, categoria: true, produtoId: true, previas: { where: { status: { not: "DESCARTADA" } }, orderBy: { criadoEm: "desc" }, take: 1, select: { id: true, slug: true, linkPublico: true, expiraEm: true } } } });
    const link = await linkDaPrevia(n.previas[0]);
    const adiar = (motivo: string) => db.passoPiloto.update({ where: { id: p.id }, data: { motivo, rodarEm: new Date(agora.getTime() + ESPERA_MS) } });
    if (marcasDe(p.base).includes("link") && !link) {
      const previa = n.previas[0];
      // Prévia que venceu não volta sozinha: tentar de novo a cada 10 minutos não adianta.
      if (!previa || previa.expiraEm <= agora) await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "CANCELADA", motivo: "A prévia venceu antes deste passo." } });
      else await adiar(tr("A prévia só abre no seu computador. Confira Conexões → Publicação."));
      continue;
    }
    const produto = await produtoDo(n);
    const semValor = marcasDe(p.base).find((m) => (m === "produto" && !produto) || (m === "preco" && (!produto || !precoDe(produto))));
    if (semValor) {
      await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "CANCELADA", motivo: semValor === "preco" ? tr("O produto ficou sem preço, e a mensagem fala dele.") : tr("O negócio ficou sem produto, e a mensagem fala dele.") } });
      continue;
    }
    const texto = escrever(p.base, n, link, produto);
    if (cfg.modo === "rascunho") {
      await deixarRascunho(p, texto, p.passo ? tr("Retomada {0} do piloto. Confira e envie.", p.passo) : tr("Primeira mensagem do piloto. Confira e envie."));
      continue;
    }
    const s = await situacaoEnvio(p.negocioId);
    if (!s.pode) {
      await tratarBloqueio(p, texto, s.motivo!, s.mensagem ?? "", adiar);
      continue;
    }
    const peguei = await db.passoPiloto.updateMany({ where: { id: p.id, estado: "PRONTO" }, data: { estado: "ENVIANDO", texto } });
    if (!peguei.count) continue;
    try {
      await enviarMensagem(p.negocioId, texto, AUTOR);
    } catch (e) {
      if (e instanceof EnvioBloqueado) {
        // Barrado antes de sair: volta para a fila sem risco de repetir.
        await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "PRONTO" } });
        await tratarBloqueio(p, texto, e.motivo, e.message, adiar);
      } else await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "FALHOU", motivo: tr("Pode não ter saído: {0}", e instanceof Error ? e.message : String(e)).slice(0, 400) } });
      continue;
    }
    await enviado(p, texto, cfg);
    return; // Um envio por volta: ninguém manda dez mensagens no mesmo minuto.
  }
}

async function tratarBloqueio(p: Passo, texto: string, motivo: Bloqueio, mensagem: string, adiar: (m: string) => Promise<unknown>) {
  if (SEM_VOLTA.includes(motivo)) await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "CANCELADA", motivo: mensagem } });
  else if (PRECISA_OLHAR.includes(motivo)) await deixarRascunho(p, texto, mensagem);
  else await adiar(mensagem);
}

async function deixarRascunho(p: Passo, texto: string, motivo: string) {
  // Já tem um rascunho esperando você: não apaga nem empilha.
  if (await db.evento.count({ where: { negocioId: p.negocioId, tipo: "RASCUNHO_IA" } })) return;
  const peguei = await db.passoPiloto.updateMany({ where: { id: p.id, estado: "PRONTO" }, data: { estado: "RASCUNHO", texto, motivo } });
  if (peguei.count) await registrarEvento({ negocioId: p.negocioId, ...AUTOR, tipo: "RASCUNHO_IA", texto, transcricao: motivo });
}

async function enviado(p: Passo, texto: string, cfg: ConfigPiloto) {
  const agora = new Date();
  await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "ENVIADA", texto, motivo: null, enviadoEm: agora } });
  await db.previa.updateMany({ where: { negocioId: p.negocioId, status: "RASCUNHO" }, data: { status: "ENVIADA" } });
  const prox = cfg.retomadas[p.passo];
  if (!prox) return;
  const rodarEm = new Date(agora.getTime() + prox.dias * DIA);
  await db.passoPiloto.upsert({ where: { negocioId_passo: { negocioId: p.negocioId, passo: p.passo + 1 } }, update: {}, create: { negocioId: p.negocioId, passo: p.passo + 1, base: prox.texto, texto: "", rodarEm } });
}

/** Você descartou um rascunho do piloto: ele não chama nem retoma este negócio. */
export async function descartarRascunhoDoPiloto(negocioId: string) {
  await db.passoPiloto.updateMany({ where: { negocioId, estado: "RASCUNHO" }, data: { estado: "CANCELADA", motivo: tr("Você descartou.") } });
}

/**
 * Você aprovou: a primeira sai na hora e as outras esperam o espaçamento, senão
 * aprovar cinco seguidas mandaria cinco mensagens frias em segundos.
 */
export async function aprovarRascunhoDoPiloto(r: { id: string; negocioId: string }, texto: string, autor: { agente: string; agenteNome: string }, manual = true): Promise<"enviada" | "fila"> {
  const p = await db.passoPiloto.findFirst({ where: { negocioId: r.negocioId, estado: "RASCUNHO" }, orderBy: { passo: "desc" } });
  const peguei = p && (await db.passoPiloto.updateMany({ where: { id: p.id, estado: "RASCUNHO" }, data: { estado: "ENVIANDO", texto } })).count;
  if (!p || !peguei) throw new Error(tr("Rascunho não existe mais."));
  try {
    const lista = await checarTexto(texto);
    if (!lista.ok) throw new EnvioBloqueado("lista_negra", tr("Tem termo da lista negra: {0}.", lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")));
    await enviarMensagem(r.negocioId, texto, autor, { manual, espacar: true });
  } catch (e) {
    if (!(e instanceof EnvioBloqueado)) {
      // Pode ter saído (ex.: demorou demais para responder): não volta a ser rascunho, senão aprovar de novo repetiria.
      await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "FALHOU", motivo: tr("Pode não ter saído: {0}", e instanceof Error ? e.message : String(e)).slice(0, 400) } });
      await db.evento.deleteMany({ where: { id: r.id } });
      throw new Error(tr("Não sei se a mensagem saiu. Confira no WhatsApp antes de repetir."));
    }
    const espera = e.motivo === "espacamento";
    await db.passoPiloto.update({ where: { id: p.id }, data: espera ? { estado: "APROVADA", motivo: "Aprovada. Espera o espaçamento.", rodarEm: new Date(e.extra.liberaEm ?? Date.now()) } : { estado: "RASCUNHO" } });
    if (!espera) throw e;
    await db.evento.deleteMany({ where: { id: r.id } });
    return "fila";
  }
  await db.evento.deleteMany({ where: { id: r.id } });
  await enviado(p, texto, await lerPiloto());
  return "enviada";
}

/** As aprovadas que ficaram na fila saem mesmo com o piloto desligado: você já disse sim. A pausa geral segura. */
async function mandarAprovadas(cfg: ConfigPiloto, agora: Date): Promise<boolean> {
  if ((await configConversa()).pausado ) return false;
  const p = await db.passoPiloto.findFirst({ where: { estado: "APROVADA", rodarEm: { lte: agora } }, orderBy: { rodarEm: "asc" } });
  if (!p) return false;
  const cliente = await db.negocio.findUnique({ where: { id: p.negocioId }, select: { pais: true, whatsapp: true } });
  if (!dentroDoHorario((await lerTravas()).horario, agora, fusoDoCliente(cliente))) {
    // De madrugada lá não segura quem está acordado: volta para a fila mais tarde.
    await db.passoPiloto.update({ where: { id: p.id }, data: { rodarEm: new Date(agora.getTime() + ESPERA_MS) } });
    return false;
  }
  const fim = await sair(p);
  if (fim) {
    await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "CANCELADA", motivo: fim } });
    return false;
  }
  if (!(await db.passoPiloto.updateMany({ where: { id: p.id, estado: "APROVADA" }, data: { estado: "ENVIANDO" } })).count) return false;
  try {
    await enviarMensagem(p.negocioId, p.texto, { agente: "PILOTO", agenteNome: tr("Piloto (aprovada por você)") }, { manual: true, espacar: true });
  } catch (e) {
    if (!(e instanceof EnvioBloqueado)) await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "FALHOU", motivo: tr("Pode não ter saído: {0}", e instanceof Error ? e.message : String(e)).slice(0, 400) } });
    else if (SEM_VOLTA.includes(e.motivo)) await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "CANCELADA", motivo: e.message } });
    else await db.passoPiloto.update({ where: { id: p.id }, data: { estado: "APROVADA", motivo: e.message, rodarEm: e.motivo === "espacamento" && e.extra.liberaEm ? new Date(e.extra.liberaEm) : new Date(agora.getTime() + ESPERA_MS) } });
    return false;
  }
  await enviado(p, p.texto, cfg);
  return true;
}

/** Rascunho que perdeu o sentido (a pessoa respondeu, você já chamou) sai da frente. */
async function limparRascunhos() {
  // Sobrou o rascunho de um passo que já terminou (queda no meio da aprovação): aprovar de novo repetiria.
  const soltos = await db.evento.findMany({ where: { tipo: "RASCUNHO_IA", agente: "PILOTO", criadoEm: { lt: new Date(Date.now() - 60_000) } }, select: { id: true, negocioId: true } });
  for (const e of soltos) if (!(await db.passoPiloto.count({ where: { negocioId: e.negocioId, estado: { in: ["RASCUNHO", "ENVIANDO"] } } }))) await db.evento.delete({ where: { id: e.id } });
  for (const p of await db.passoPiloto.findMany({ where: { estado: "RASCUNHO" }, take: 100 })) {
    const vivo = await db.evento.count({ where: { negocioId: p.negocioId, tipo: "RASCUNHO_IA", agente: "PILOTO" } });
    const fim = vivo ? await sair(p) : tr("O rascunho foi trocado ou apagado.");
    if (!fim) continue;
    await db.evento.deleteMany({ where: { negocioId: p.negocioId, tipo: "RASCUNHO_IA", agente: "PILOTO" } });
    await db.passoPiloto.updateMany({ where: { id: p.id, estado: "RASCUNHO" }, data: { estado: "CANCELADA", motivo: fim } });
  }
}

/** Números e próximos passos para a tela. */
export async function situacaoPiloto(agora = new Date()) {
  const hoje = inicioDoDia(agora);
  const [achadosHoje, rascunhos, enviadasHoje, proximos, total] = await Promise.all([
    db.negocio.count({ where: { origem: "piloto", criadoEm: { gte: hoje } } }),
    db.passoPiloto.count({ where: { estado: "RASCUNHO" } }),
    db.passoPiloto.count({ where: { estado: "ENVIADA", enviadoEm: { gte: hoje } } }),
    db.passoPiloto.findMany({ where: { OR: [{ estado: { in: ["PRONTO", "APROVADA", "ENVIANDO"] } }, { estado: "FALHOU", atualizadoEm: { gte: new Date(agora.getTime() - 2 * DIA) } }] }, orderBy: { rodarEm: "asc" }, take: 8 }),
    db.negocio.findMany({ where: { origem: "piloto" }, select: { etapa: true } }),
  ]);
  const nomes = new Map((await db.negocio.findMany({ where: { id: { in: proximos.map((p) => p.negocioId) } }, select: { id: true, nome: true } })).map((n) => [n.id, n.nome]));
  return {
    achadosHoje, rascunhos, enviadasHoje,
    responderam: total.filter((n) => n.etapa === "RESPONDEU" || n.etapa === "FECHADO").length,
    total: total.length,
    proximos: proximos.filter((p) => nomes.has(p.negocioId)).map((p) => ({ id: p.id, negocioId: p.negocioId, nome: nomes.get(p.negocioId)!, passo: p.passo, rodarEm: p.rodarEm, motivo: p.motivo, falhou: p.estado === "FALHOU" })),
  };
}

