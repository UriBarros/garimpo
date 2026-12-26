"use server";

import { MOEDAS, dinheiro, lerDinheiro, paisAtual, tr } from "@/lib/i18n";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { Resultado } from "@/components/cliente";
import { cancelar, confirmarPagamento, criarCobranca, registrarDevolucao } from "@/lib/checkout";
import { EnvioBloqueado, enviarMensagem } from "@/lib/conversa";
import { aprenderComCorrecao } from "@/lib/ia/memoria";
import { db } from "@/lib/db";
import { ehEtapa, ehMotivo } from "@/lib/etapas";
import { criarNegocio, moverEtapa, pararConversa, registrarEvento } from "@/lib/negocios";
import { gerarPrevia, remisturarPrevia } from "@/lib/previas";
import { apagarBuscaDaMemoria, guardarBusca, ligarAchado } from "@/lib/achados";
import { buscarPorNome, buscarPorTipo, NOME_FONTE, type Lugar, type ResultadoRastro } from "@/lib/rastro";
import { temSiteProprio } from "@/lib/site";
import { exigirUsuario } from "@/lib/sessao";
import { normalizarNumero, paisDoNumero } from "@/lib/telefone";
import { whatsapp } from "@/lib/whatsapp";
import { apagarNegocio as apagar } from "@/lib/apagar";
import { publicarPrevia, tirarPreviaDoAr } from "@/lib/cloudflare-pages";

const eu = async () => {
  const u = await exigirUsuario();
  return { agente: "VOCE", agenteNome: u.nome };
};
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const falha = (e: unknown): Resultado => ({ ok: false, mensagem: e instanceof Error ? e.message : String(e) });

// ------------------------------------------------------------ Rastro

export type ResultadoBusca = { ok: boolean; mensagem?: string; /** A busca guardada: a tela abre filtrada nela. */ buscaId?: string; semSite?: boolean; avisos?: string[] } | null;

export async function buscarNoRastro(_: ResultadoBusca, f: FormData): Promise<ResultadoBusca> {
  const u = await exigirUsuario();
  const modo = texto(f, "modo") === "nome" ? "nome" : "tipo";
  const cidade = texto(f, "cidade");
  const termo = texto(f, "termo");
  if (termo.length < 2 || cidade.length < 2) return { ok: false, mensagem: tr("Diga o que buscar e a cidade.") };
  try {
    const semSite = f.get("semSite") === "1";
    const limite = Math.min(20, Math.max(1, Number(texto(f, "limite")) || 5));
    let res: ResultadoRastro;
    if (modo === "nome") res = await buscarPorNome(termo, cidade);
    else {
      const ja = await db.negocio.findMany({ where: { placeId: { not: null }, cidade, OR: [{ pais: paisAtual() }, { pais: null }] }, select: { placeId: true }, take: 20, orderBy: { criadoEm: "desc" } });
      // Só sem site: as fontes de API pedem mais (é barato); o Rastro já pula quem tem site na própria lista do Maps.
      res = await buscarPorTipo(termo, cidade, semSite ? Math.min(20, limite * 3) : limite, ja.map((x) => x.placeId!), { semSite });
    }
    const avisos: string[] = [];
    for (const [fonte, erro] of Object.entries(res.erros)) avisos.push(tr("{0} falhou: {1}", NOME_FONTE[fonte] ?? fonte, erro));
    if (res.parcial) avisos.push(tr("O Rastro passou do tempo: veio só o que deu para pegar."));
    if (!res.lugares.length) return { ok: true, mensagem: tr("Nada encontrado. Tente outro termo ou cidade."), avisos };
    // Tudo o que veio fica guardado, mesmo quem tem site: o filtro é só da tela.
    const memoria = await guardarBusca({ termo, cidade, modo, autor: u.nome, resultado: res });
    revalidatePath("/rastro");
    const servem = semSite ? res.lugares.filter((l) => !temSiteProprio(l.site)).length : res.lugares.length;
    const novos = memoria?.novos ?? 0;
    return {
      ok: true,
      buscaId: memoria?.buscaId,
      semSite: semSite && servem > 0,
      avisos,
      mensagem: `${res.lugares.length} ${res.lugares.length === 1 ? tr("lugar") : tr("lugares")}, ${novos} ${novos === 1 ? tr("novo") : tr("novos")}.${semSite && !servem ? tr(" Todos já têm site.") : ""}`,
    };
  } catch (e) {
    return { ok: false, mensagem: e instanceof Error ? e.message : String(e) };
  }
}

export type PedidoRaio = { termo: string; lat: number; lng: number; raioKm: number; limite: number; semSite?: boolean; cidade: string; origem: string };
export type ResultadoRaio = { ok: boolean; mensagem?: string; buscaId?: string; encontrados?: number; novos?: number; avisos?: string[] };

/**
 * Garimpa um nicho em volta de um ponto (ex.: "pet shop" a 20 km de um negócio clicado no mapa).
 * Tudo que vier fica guardado no Rastro, como qualquer busca. A tela chama uma vez por nicho para mostrar o andamento.
 */
export async function garimparAoRedor(p: PedidoRaio): Promise<ResultadoRaio> {
  const u = await exigirUsuario();
  const termo = String(p.termo ?? "").trim().slice(0, 100);
  const raioKm = Math.min(100, Math.max(1, Number(p.raioKm) || 10));
  const lat = Number(p.lat);
  const lng = Number(p.lng);
  if (termo.length < 2) return { ok: false, mensagem: tr("Diga o nicho.") };
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { ok: false, mensagem: tr("Ponto do mapa inválido.") };
  const limite = Math.min(40, Math.max(1, Number(p.limite) || 20));
  const cidade = String(p.cidade ?? "").trim().slice(0, 120) || tr("perto do alvo");
  const origem = String(p.origem ?? "").trim().slice(0, 80) || tr("ponto no mapa");
  try {
    const ja = await db.negocio.findMany({ where: { placeId: { not: null } }, select: { placeId: true }, take: 20, orderBy: { criadoEm: "desc" } });
    const res = await buscarPorTipo(termo, cidade, limite, ja.map((x) => x.placeId!), { semSite: !!p.semSite, perto: { lat, lng, raioKm } });
    const memoria = res.lugares.length ? await guardarBusca({ termo, cidade: tr("{0} km de {1}", raioKm, origem), modo: "raio", autor: u.nome, resultado: res }) : null;
    const avisos = Object.entries(res.erros).map(([f, e]) => tr("{0} falhou: {1}", NOME_FONTE[f] ?? f, e));
    if (res.parcial) avisos.push(tr("O Rastro passou do tempo: veio só o que deu para pegar."));
    revalidatePath("/rastro");
    return { ok: true, buscaId: memoria?.buscaId, encontrados: res.lugares.length, novos: memoria?.novos ?? 0, avisos };
  } catch (e) {
    return { ok: false, mensagem: e instanceof Error ? e.message : String(e) };
  }
}

/** Apaga uma busca da memória. Os lugares que só ela tinha achado vão junto; os achados por outras buscas ficam. */
export async function apagarBusca(id: string): Promise<Resultado> {
  await exigirUsuario();
  await apagarBuscaDaMemoria(id);
  revalidatePath("/rastro");
  return { ok: true, mensagem: tr("Busca apagada.") };
}

export async function adicionarLugar(lugar: Lugar, cidade: string): Promise<Resultado> {
  await exigirUsuario();
  const u = await eu();
  const r = await criarNegocio(
    {
      nome: lugar.nome,
      telefone: lugar.telefone,
      whatsapp: normalizarNumero(lugar.telefone, lugar.pais),
      cidade,
      pais: lugar.pais,
      categoria: lugar.categoria,
      endereco: lugar.endereco,
      site: lugar.site,
      nota: lugar.nota,
      avaliacoes: lugar.totalAvaliacoes,
      linkMaps: lugar.linkMaps,
      placeId: lugar.placeId,
      origem: "rastro",
    },
    { agente: "RASTRO", agenteNome: u.agenteNome },
  );
  await ligarAchado(lugar, cidade, r.negocio.id);
  revalidatePath("/esteira");
  revalidatePath("/rastro");
  return { ok: true, mensagem: r.novo ? tr("Entrou na esteira.") : tr("Já estava na esteira."), dados: { id: r.negocio.id, etapa: "ENCONTRADO" } };
}

export async function marcarStatusNoMapa(
  lugar: Lugar,
  cidade: string,
  etapa: "ENCONTRADO" | "CONTATADO" | "RESPONDEU" | "FECHADO" | "DESCARTADO",
  negocioIdExistente?: string,
): Promise<Resultado> {
  await exigirUsuario();
  const autor = await eu();
  if (!ehEtapa(etapa)) return { ok: false, mensagem: tr("Etapa inválida.") };

  let id = negocioIdExistente;
  let etapaAtual: string | null = null;

  if (id) {
    const ex = await db.negocio.findUnique({ where: { id }, select: { id: true, etapa: true } });
    if (ex) {
      id = ex.id;
      etapaAtual = ex.etapa;
    } else {
      id = undefined;
    }
  }

  if (!id) {
    const r = await criarNegocio(
      {
        nome: lugar.nome,
        telefone: lugar.telefone,
        whatsapp: normalizarNumero(lugar.telefone, lugar.pais),
        cidade,
        pais: lugar.pais,
        categoria: lugar.categoria,
        endereco: lugar.endereco,
        site: lugar.site,
        nota: lugar.nota,
        avaliacoes: lugar.totalAvaliacoes,
        linkMaps: lugar.linkMaps,
        placeId: lugar.placeId,
        origem: "rastro",
      },
      { agente: "RASTRO", agenteNome: autor.agenteNome },
    );
    id = r.negocio.id;
    await ligarAchado(lugar, cidade, id);
    const recem = await db.negocio.findUnique({ where: { id }, select: { etapa: true } });
    etapaAtual = recem?.etapa ?? "ENCONTRADO";
  }

  const agora = new Date();
  if (etapaAtual !== etapa) {
    await moverEtapa(id, etapa, autor);
  }
  if (etapa === "CONTATADO" || etapa === "RESPONDEU" || etapa === "FECHADO") {
    await db.negocio.updateMany({
      where: { id, contatadoEm: null },
      data: { contatadoEm: agora },
    });
  }

  const atualizado = await db.negocio.findUnique({
    where: { id },
    select: { id: true, etapa: true, contatadoEm: true, etapaEm: true },
  });

  revalidatePath("/esteira");
  revalidatePath("/rastro");
  return {
    ok: true,
    dados: {
      id: atualizado?.id ?? id,
      etapa: atualizado?.etapa ?? etapa,
      contatadoEm: atualizado?.contatadoEm ? atualizado.contatadoEm.toISOString() : null,
      etapaEm: atualizado?.etapaEm ? atualizado.etapaEm.toISOString() : agora.toISOString(),
    },
  };
}

// ------------------------------------------------------------ Negócios

const esquemaNegocio = z.object({
  nome: z.string().trim().min(2, { error: () => tr("Nome do negócio.") }).max(200),
  whatsapp: z.string().trim().max(30).optional(),
  cidade: z.string().trim().max(120).optional(),
  categoria: z.string().trim().max(120).optional(),
  endereco: z.string().trim().max(300).optional(),
  site: z.string().trim().max(300).optional(),
  instagram: z.string().trim().max(120).optional(),
  observacoes: z.string().trim().max(4000).optional(),
});

export async function novoNegocio(_: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const r = esquemaNegocio.safeParse(Object.fromEntries(f));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  const vazio = (s?: string) => s || null;
  const n = await criarNegocio({ ...r.data, whatsapp: vazio(r.data.whatsapp), cidade: vazio(r.data.cidade), categoria: vazio(r.data.categoria), endereco: vazio(r.data.endereco), site: vazio(r.data.site), instagram: vazio(r.data.instagram), observacoes: vazio(r.data.observacoes), origem: "manual" }, autor);
  return { ok: true, ir: `/negocios/${n.negocio.id}`, mensagem: n.novo ? undefined : tr("Esse negócio já existia.") };
}

export async function editarNegocio(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const r = esquemaNegocio.safeParse(Object.fromEntries(f));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  const whatsappNovo = r.data.whatsapp ? normalizarNumero(r.data.whatsapp) : null;
  if (r.data.whatsapp && !whatsappNovo) return { ok: false, mensagem: tr("WhatsApp inválido. Use DDD + número (ou +código do país).") };
  const antes = await db.negocio.findUnique({ where: { id }, select: { whatsapp: true } });
  await db.negocio.update({
    where: { id },
    data: {
      nome: r.data.nome,
      whatsapp: whatsappNovo,
      ...(antes?.whatsapp !== whatsappNovo ? { whatsappJid: null, semWhatsapp: false, ...(whatsappNovo ? { pais: paisDoNumero(whatsappNovo) } : {}) } : {}),
      cidade: r.data.cidade || null,
      categoria: r.data.categoria || null,
      endereco: r.data.endereco || null,
      site: r.data.site || null,
      instagram: r.data.instagram || null,
      observacoes: r.data.observacoes || null,
    },
  });
  revalidatePath(`/negocios/${id}`);
  return { ok: true, mensagem: tr("Salvo.") };
}

export async function mudarEtapa(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const etapa = texto(f, "etapa");
  if (!ehEtapa(etapa)) return { ok: false, mensagem: tr("Etapa inválida.") };
  const motivo = texto(f, "motivo");
  const valor = texto(f, "valor");
  const centavos = valor ? Math.round(Number(valor.replace(/\./g, "").replace(",", ".")) * 100) : undefined;
  if (centavos !== undefined && !Number.isFinite(centavos)) return { ok: false, mensagem: tr("Valor inválido.") };
  await moverEtapa(id, etapa, autor, { valorFechado: etapa === "FECHADO" ? (centavos ?? null) : undefined, motivo: ehMotivo(motivo) ? motivo : null });
  revalidatePath("/esteira");
  revalidatePath(`/negocios/${id}`);
  return { ok: true };
}

/** Arrastar na esteira. */
export async function moverCartao(id: string, etapa: string) {
  const autor = await eu();
  if (!ehEtapa(etapa)) return;
  await moverEtapa(id, etapa, autor, etapa === "DESCARTADO" ? { motivo: "outro" } : {});
  revalidatePath("/esteira");
}

export async function anotar(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const t = texto(f, "texto");
  if (!t) return { ok: false, mensagem: tr("Escreva a nota.") };
  await registrarEvento({ negocioId: id, ...autor, tipo: "NOTA", texto: t });
  revalidatePath(`/negocios/${id}`);
  return { ok: true };
}

export async function pausarConversa(id: string, pausar: boolean) {
  const autor = await eu();
  await pararConversa(id, pausar, autor);
  revalidatePath(`/negocios/${id}`);
}

export async function apagarNegocio(id: string) {
  await exigirUsuario();
  await apagar(id);
  revalidatePath("/esteira");
  redirect("/esteira");
}

// ------------------------------------------------------------ Conversa

export async function enviarDoPainel(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const t = texto(f, "texto");
  if (!t) return { ok: false, mensagem: tr("Escreva a mensagem.") };
  try {
    await enviarMensagem(id, t, autor, { manual: true, ignorarListaNegra: f.get("forcar") === "1", emAudio: f.get("audio") === "1", citar: texto(f, "citar") || null });
    const sugerido = texto(f, "sugerido");
    if (sugerido) await aprenderComCorrecao(id, sugerido, t);
    revalidatePath(`/negocios/${id}`);
    return { ok: true, mensagem: f.get("audio") === "1" ? tr("Áudio enviado.") : tr("Enviada.") };
  } catch (e) {
    if (e instanceof EnvioBloqueado && e.motivo === "lista_negra") return { ok: false, mensagem: tr("{0} Reescreva, ou marque \"enviar mesmo assim\".", e.message) };
    return falha(e);
  }
}

export async function conectarWhatsapp(): Promise<Resultado> {
  await exigirUsuario();
  const c = await whatsapp();
  if (!c) return { ok: false, mensagem: tr("Escolha um provedor em Conexões → WhatsApp.") };
  if (!c.conectar) return { ok: true, mensagem: tr("Este provedor não usa QR code.") };
  try {
    await c.conectar();
    revalidatePath("/conversas");
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function desconectarWhatsapp() {
  await exigirUsuario();
  const c = await whatsapp();
  await c?.desconectar?.().catch(() => null);
  revalidatePath("/conversas");
}

// ------------------------------------------------------------ Prévias

export async function criarPrevia(negocioId: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const modeloId = texto(f, "modeloId");
  const valores: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (k.startsWith("v_") && String(v).trim()) valores[k.slice(2)] = String(v).trim();
  try {
    await gerarPrevia(negocioId, modeloId, valores, autor);
    revalidatePath(`/negocios/${negocioId}`);
    return { ok: true, mensagem: tr("Página pronta.") };
  } catch (e) {
    return falha(e);
  }
}

export async function gerarOutraMistura(id: string, _: Resultado, __: FormData): Promise<Resultado> {
  await exigirUsuario();
  try {
    revalidatePath(`/negocios/${await remisturarPrevia(id)}`);
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function statusPrevia(id: string, status: string) {
  await exigirUsuario();
  if (!["RASCUNHO", "ENVIADA", "APROVADA", "DESCARTADA"].includes(status)) return;
  const p = await db.previa.update({ where: { id }, data: { status } });
  // Descartada sai do ar no Cloudflare também.
  if (status === "DESCARTADA" && p.linkPublico) await tirarPreviaDoAr(id).catch(() => null);
  revalidatePath(`/negocios/${p.negocioId}`);
  revalidatePath("/previas");
}

/** Publica (ou republica) a prévia no Cloudflare Pages. */
export async function publicarPreviaNoPages(id: string, _?: Resultado, __?: FormData): Promise<Resultado> {
  await exigirUsuario();
  try {
    const { link } = await publicarPrevia(id);
    const p = await db.previa.findUnique({ where: { id }, select: { negocioId: true } });
    if (p) revalidatePath(`/negocios/${p.negocioId}`);
    revalidatePath("/previas");
    return { ok: true, mensagem: tr("No ar: {0}", link) };
  } catch (e) {
    return falha(e);
  }
}

// ------------------------------------------------------------ Cobranças

export async function novaCobranca(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const valor = lerDinheiro(texto(f, "valor"));
  const moeda = MOEDAS.includes(texto(f, "moeda")) ? texto(f, "moeda") : undefined;
  const titulo = texto(f, "titulo");
  if (!titulo) return { ok: false, mensagem: tr("Diga o que está sendo cobrado.") };
  if (!Number.isFinite(valor) || valor < 100) return { ok: false, mensagem: tr("Valor mínimo: {0}.", dinheiro(100, moeda)) };
  try {
    const c = await criarCobranca({
      titulo,
      valor,
      moeda,
      descricao: texto(f, "descricao") || null,
      email: texto(f, "email") || null,
      nomeCliente: texto(f, "nomeCliente") || null,
      negocioId: texto(f, "negocioId") || null,
      produtoId: texto(f, "produtoId") || null,
      validadeDias: Number(texto(f, "validade")) || 7,
    });
    revalidatePath("/cobrancas");
    if (c.negocioId) revalidatePath(`/negocios/${c.negocioId}`);
    return { ok: true, mensagem: tr("Link criado: {0}", c.link), dados: { link: c.link } };
  } catch (e) {
    return falha(e);
  }
}

export async function marcarPaga(id: string) {
  await exigirUsuario();
  await confirmarPagamento(id, "manual");
  revalidatePath("/cobrancas");
}

export async function cancelarCobranca(id: string) {
  await exigirUsuario();
  await cancelar(id);
  revalidatePath("/cobrancas");
}

/** Você devolveu o dinheiro por fora (Pix direto, por exemplo). */
export async function marcarDevolvida(id: string) {
  await exigirUsuario();
  await registrarDevolucao(id, "manual");
  revalidatePath("/cobrancas");
}

export async function viDevolucao(id: string) {
  await exigirUsuario();
  await db.cobranca.updateMany({ where: { id, status: "DEVOLVIDA", devolucaoVistaEm: null }, data: { devolucaoVistaEm: new Date() } });
  revalidatePath("/");
}
