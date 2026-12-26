import { traduzirPagina } from "@/lib/pagina-idioma";
import { idiomaDoCliente } from "@/lib/cliente-pais";
import { tr } from "@/lib/i18n";
import "server-only";

import { aleatorio } from "@/lib/cripto";
import { configGeral, enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { aplicarTrocas, preencher, valoresDoNegocio, type Troca } from "@/lib/modelos";
import { montarVitrine } from "@/lib/vitrine";
import { EXEMPLOS_RAMO, lerReceita, montar, ramoDe, sortear, type Receita } from "@/lib/mistura";
import { avancarEtapa, registrarEvento, type Autor } from "@/lib/negocios";

const slugDe = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "previa";

/** O modelo que não é uma página fixa: sorteia uma combinação nova para cada negócio. */
export const SLUG_MISTURA = "misturado";
const semente = () => Math.floor(Math.random() * 2 ** 31);

/** Uma página só deste negócio, no ramo dele. Compara com as últimas para o topo e a cor não repetirem em seguida. */
async function misturarPara(n: { nome: string; categoria: string | null }, evitar: string[] = []) {
  const ramo = ramoDe(n.categoria, n.nome).id;
  const ultimas = (await db.previa.findMany({ where: { html: { not: null } }, orderBy: { criadoEm: "desc" }, take: 3, select: { html: true } })).map((p) => assinatura(p.html!));
  const usadas = new Set([...ultimas, ...evitar.map(assinatura)]);
  let html = "";
  for (let i = 0; i < 12; i++) {
    html = montar(sortear(ramo, semente()));
    if (!usadas.has(assinatura(html))) break;
  }
  return html;
}
/** Topo + cor de fundo: é o que faz duas páginas parecerem a mesma. */
const assinatura = (html: string) => `${html.match(/class="topo ([\w-]+)/)?.[1]}|${html.match(/--bg:(#\w+)/)?.[1]}`;

/** "Gerar outra": troca a mistura de uma prévia que ninguém recebeu ainda. */
export async function remisturarPrevia(id: string) {
  const p = await db.previa.findUnique({ where: { id }, include: { modelo: { select: { slug: true } }, negocio: { select: { nome: true, categoria: true } }, _count: { select: { eventos: true } } } });
  if (!p?.html) throw new Error(tr("Esta prévia usa um modelo fixo."));
  if (p.status !== "RASCUNHO" || p.visitas || p._count.eventos || p.publicadaEm) throw new Error(tr("Esta já foi enviada, aberta ou publicada. Gere uma nova, para não mudar o que o cliente viu."));
  let html = p.html;
  if (p.modelo.slug === "vitrine") while (html === p.html) html = montarVitrine(semente());
  else html = await misturarPara(p.negocio, [p.html]);
  await db.previa.update({ where: { id }, data: { html } });
  return p.negocioId;
}

/** Modelo criado na tela "Criar modelo": guarda a receita, para dar para mexer depois. */
export async function salvarMistura(nome: string, receita: Receita, id?: string | null) {
  const rc = lerReceita(receita);
  if (!rc) throw new Error(tr("Combinação inválida."));
  const [negocio, categoria] = EXEMPLOS_RAMO[rc.ramo] ?? EXEMPLOS_RAMO.geral;
  const dados = { nome, html: montar(rc), receita: JSON.stringify(rc), exemplo: JSON.stringify({ nome: negocio, categoria }) };
  if (id) {
    const r = await db.modelo.updateMany({ where: { id, receita: { not: null } }, data: dados });
    if (!r.count) throw new Error(tr("Este modelo não existe mais."));
    return id;
  }
  return (await db.modelo.create({ data: { ...dados, slug: `${slugDe(nome)}-${Date.now().toString(36).slice(-5)}` }, select: { id: true } })).id;
}

/** Sem modelo escolhido, usa a página do produto que está sendo vendido para o negócio. */
export async function gerarPrevia(negocioId: string, modeloEscolhido: string | null, valores: Record<string, string>, autor: Autor) {
  const { descobrirMeuWhatsapp, modeloDoProduto, produtoDo, produtoEmFoco } = await import("@/lib/produtos");
  const alvo = await db.negocio.findUnique({ where: { id: negocioId }, select: { produtoId: true } });
  const produto = alvo ? ((await produtoDo(alvo)) ?? (await produtoEmFoco())) : null;
  const modeloId = modeloEscolhido || (await modeloDoProduto(produto)) || "";
  const [n, m, geral] = await Promise.all([
    db.negocio.findUnique({ where: { id: negocioId }, select: { id: true, nome: true, categoria: true } }),
    db.modelo.findUnique({ where: { id: modeloId }, select: { id: true, nome: true, slug: true } }),
    configGeral(),
  ]);
  if (!n) throw new Error(tr("Negócio não encontrado."));
  if (!m) throw new Error(tr("Modelo não encontrado."));
  if (m.slug === "vitrine") {
    if (!produto) throw new Error(tr("Cadastre o que você vende antes: a página mostra o produto."));
    await descobrirMeuWhatsapp();
  }
  const slug = `${slugDe(n.nome)}-${aleatorio(4).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "x"}`;
  const previa = await db.previa.create({
    data: {
      slug,
      modeloId: m.id,
      negocioId: n.id,
      valores: JSON.stringify(valores ?? {}),
      produtoId: produto?.id ?? null,
      ...(m.slug === SLUG_MISTURA ? { html: await misturarPara(n) } : m.slug === "vitrine" ? { html: montarVitrine(semente()) } : {}),
      expiraEm: new Date(Date.now() + Math.max(1, geral.validadePreviaDias) * 86_400_000),
    },
  });
  await registrarEvento({ negocioId: n.id, ...autor, tipo: "PREVIA_GERADA", texto: tr("Prévia gerada com o modelo \"{0}\"", m.nome) });
  await avancarEtapa(n.id, "PREVIA_PRONTA", autor);
  // Cloudflare Pages com "publicar sozinho": a prévia já nasce no ar lá (falha não impede a prévia local).
  try {
    const cf = await import("@/lib/cloudflare-pages");
    if ((await cf.configPages())?.automatico) {
      const { link } = await cf.publicarPrevia(previa.id);
      return { ...previa, linkPublico: link };
    }
  } catch (e) {
    await registrarEvento({ negocioId: n.id, ...autor, tipo: "NOTA", texto: tr("Não publiquei a prévia no Cloudflare: {0}", e instanceof Error ? e.message : String(e)) }).catch(() => null);
  }
  return previa;
}

export async function linkDaPrevia(slug: string, req?: Request) {
  // Publicada no Cloudflare Pages: o cliente recebe o link de lá.
  const p = await db.previa.findUnique({ where: { slug }, select: { linkPublico: true } });
  return p?.linkPublico || `${await enderecoPublico(req)}/p/${slug}`;
}

/** HTML final da prévia (null se não existe; "expirada" depois do prazo). */
export async function renderizarPrevia(slug: string, contarVisita = false): Promise<string | null | "expirada"> {
  const p = await db.previa.findUnique({ where: { slug }, include: { modelo: true, negocio: true } });
  if (!p || p.status === "DESCARTADA") return null;
  if (p.expiraEm < new Date()) return "expirada";
  if (contarVisita) await db.previa.update({ where: { id: p.id }, data: { visitas: { increment: 1 }, vistaEm: new Date() } }).catch(() => null);
  let extra: Record<string, string> = {};
  try {
    extra = JSON.parse(p.valores);
  } catch {
    /* valores inválidos: só os do negócio */
  }
  let trocas: Troca[] = [];
  try {
    trocas = JSON.parse(p.modelo.trocas);
  } catch {
    /* sem trocas */
  }
  const { valoresDoProduto } = await import("@/lib/produtos");
  const produto = p.produtoId ? await db.produto.findUnique({ where: { id: p.produtoId } }) : null;
  const idioma = idiomaDoCliente(p.negocio);
  const base = { ...valoresDoNegocio(p.negocio), ...(await valoresDoProduto(produto, idioma)) };
  const valores = { ...base, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== "")) };
  return preencher(traduzirPagina(p.html ?? aplicarTrocas(p.modelo.html, trocas), idioma), valores);
}
