import { dinheiro, regiao, tr } from "@/lib/i18n";
import "server-only";

import { createHmac } from "node:crypto";

import { pixCopiaCola } from "@/lib/checkout/pix";
import { ativo, enderecoPublico, integracao, type Valores } from "@/lib/config";
import { aleatorio, iguais } from "@/lib/cripto";
import { db } from "@/lib/db";
import { enviarEmailAdmin } from "@/lib/email";
import { moverEtapa, registrarEvento } from "@/lib/negocios";

/**
 * Cobranças: um link /pagar/{token} que abre o pagamento no provedor ligado.
 * Cada provedor sabe criar o pagamento e conferir se foi pago; o webhook
 * só acelera — a página /pagar também confere sozinha quando é aberta.
 */

export type NovaCobranca = {
  titulo: string;
  valor: number; // centavos
  /** Sem isso, a do produto; sem produto, a sua. */
  moeda?: string;
  descricao?: string | null;
  email?: string | null;
  nomeCliente?: string | null;
  negocioId?: string | null;
  validadeDias?: number;
  agenteNome?: string | null;
  produtoId?: string | null;
};

type Criado = { externoId: string | null; urlPagamento: string | null; pixCopiaCola: string | null };

async function json<T>(r: Response, quem: string): Promise<T> {
  const t = await r.text();
  if (!r.ok) throw new Error(`${quem} respondeu ${r.status}: ${t.slice(0, 300)}`);
  return JSON.parse(t) as T;
}

// ------------------------------------------------------------ Mercado Pago

async function criarMercadoPago(v: Valores, c: NovaCobranca, token: string, base: string): Promise<Criado> {
  const r = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: { authorization: `Bearer ${v.accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      items: [{ id: token, title: c.titulo.slice(0, 250), description: c.descricao ?? undefined, quantity: 1, unit_price: c.valor / 100, currency_id: c.moeda }],
      external_reference: token,
      notification_url: base.startsWith("https://") ? `${base}/api/webhooks/mercadopago` : undefined,
      back_urls: { success: `${base}/pagar/${token}`, pending: `${base}/pagar/${token}`, failure: `${base}/pagar/${token}` },
      auto_return: base.startsWith("https://") ? "approved" : undefined,
      payer: c.email ? { email: c.email } : undefined,
      statement_descriptor: undefined,
    }),
  });
  const p = await json<{ id: string; init_point: string }>(r, tr("Mercado Pago"));
  return { externoId: p.id, urlPagamento: p.init_point, pixCopiaCola: null };
}

/** Pix na própria página (QR na hora). */
export async function pixMercadoPago(cobrancaId: string, email: string) {
  const c = await db.cobranca.findUniqueOrThrow({ where: { id: cobrancaId } });
  const v = await integracao("checkout", "mercadopago");
  if (!v) throw new Error(tr("Mercado Pago não configurado."));
  const base = await enderecoPublico();
  const r = await fetch("https://api.mercadopago.com/v1/payments", {
    method: "POST",
    headers: { authorization: `Bearer ${v.accessToken}`, "content-type": "application/json", "x-idempotency-key": `${c.token}-pix-${email}` },
    body: JSON.stringify({
      transaction_amount: c.valor / 100,
      description: c.titulo.slice(0, 250),
      payment_method_id: "pix",
      payer: { email },
      external_reference: c.token,
      notification_url: base.startsWith("https://") ? `${base}/api/webhooks/mercadopago` : undefined,
    }),
  });
  const p = await json<{ id: number; point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } } }>(r, tr("Mercado Pago"));
  const qr = p.point_of_interaction?.transaction_data?.qr_code ?? null;
  await db.cobranca.updateMany({ where: { id: c.id, status: { in: ["ABERTA", "PENDENTE"] } }, data: { pixCopiaCola: qr, email: c.email ?? email, status: "PENDENTE" } });
  return { copiaCola: qr, imagem: p.point_of_interaction?.transaction_data?.qr_code_base64 ?? null, pagamentoId: String(p.id) };
}

async function conferirMercadoPago(v: Valores, token: string, pagamentoId?: string): Promise<boolean> {
  const h = { authorization: `Bearer ${v.accessToken}` };
  if (pagamentoId) {
    const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(pagamentoId)}`, { headers: h, cache: "no-store" });
    const p = r.ok ? ((await r.json()) as { status?: string; external_reference?: string }) : null;
    if (p?.status === "approved" && p.external_reference === token) return true;
    // Cartão recusado e depois Pix: este id não vale, mas outro pagamento pode ter entrado.
  }
  const r = await fetch(`https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(token)}&status=approved`, { headers: h, cache: "no-store" });
  if (!r.ok) throw new Error(tr("Mercado Pago respondeu {0}", r.status));
  const d = (await r.json()) as { results?: unknown[] };
  return (d.results?.length ?? 0) > 0;
}

/** Assinatura do webhook do Mercado Pago (x-signature: ts=..,v1=..). */
export function assinaturaMercadoPagoValida(segredo: string, cabecalho: string | null, requestId: string | null, dataId: string | null) {
  if (!cabecalho) return false;
  const partes = Object.fromEntries(cabecalho.split(",").map((p) => p.trim().split("=") as [string, string]));
  if (!partes.ts || !partes.v1) return false;
  const manifesto = `${dataId ? `id:${dataId.toLowerCase()};` : ""}${requestId ? `request-id:${requestId};` : ""}ts:${partes.ts};`;
  return iguais(createHmac("sha256", segredo).update(manifesto).digest("hex"), partes.v1);
}

// ------------------------------------------------------------ Stripe

const formulario = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)])).toString();

/** Moedas sem centavos (iene, won…): a Stripe quer o número inteiro. */
const SEM_CENTAVOS = new Set(["BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF"]);

async function criarStripe(v: Valores, c: NovaCobranca, token: string, base: string): Promise<Criado> {
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${v.secretKey}`, "content-type": "application/x-www-form-urlencoded" },
    body: formulario({
      mode: "payment",
      "line_items[0][quantity]": 1,
      "line_items[0][price_data][currency]": c.moeda!.toLowerCase(),
      "line_items[0][price_data][unit_amount]": SEM_CENTAVOS.has(c.moeda!) ? Math.round(c.valor / 100) : c.valor,
      "line_items[0][price_data][product_data][name]": c.titulo.slice(0, 250),
      "line_items[0][price_data][product_data][description]": c.descricao ?? undefined,
      client_reference_id: token,
      customer_email: c.email ?? undefined,
      success_url: `${base}/pagar/${token}?pronto=1`,
      cancel_url: `${base}/pagar/${token}`,
      "metadata[token]": token,
    }),
  });
  const s = await json<{ id: string; url: string }>(r, "Stripe");
  return { externoId: s.id, urlPagamento: s.url, pixCopiaCola: null };
}

async function conferirStripe(v: Valores, sessaoId: string | null): Promise<boolean> {
  if (!sessaoId) return false;
  const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessaoId)}`, { headers: { authorization: `Bearer ${v.secretKey}` }, cache: "no-store" });
  if (!r.ok) throw new Error(tr("Stripe respondeu {0}", r.status));
  return ((await r.json()) as { payment_status?: string }).payment_status === "paid";
}

/** A sessão da Stripe vale 24 h; a cobrança, dias. Venceu: abre outra na hora do clique. */
export async function linkStripe(cobrancaId: string): Promise<string | null> {
  const c = await db.cobranca.findUnique({ where: { id: cobrancaId } });
  const v = c?.provedor === "stripe" && ["ABERTA", "PENDENTE"].includes(c.status) && c.expiraEm > new Date() ? await integracao("checkout", "stripe") : null;
  if (!c || !v) return null;
  const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(c.externoId ?? "")}`, { headers: { authorization: `Bearer ${v.secretKey}` }, cache: "no-store" });
  if (!r.ok) throw new Error(tr("Stripe respondeu {0}", r.status));
  if (((await r.json()) as { status?: string }).status !== "expired") return c.urlPagamento;
  const nova = await criarStripe(v, c, c.token, await enderecoPublico());
  await db.cobranca.update({ where: { id: c.id }, data: { externoId: nova.externoId, urlPagamento: nova.urlPagamento } });
  return nova.urlPagamento;
}

export function assinaturaStripeValida(segredo: string, cabecalho: string | null, corpo: string) {
  if (!cabecalho) return false;
  const partes = cabecalho.split(",").map((p) => p.split("=") as [string, string]);
  const t = partes.find(([k]) => k === "t")?.[1];
  const v1s = partes.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !v1s.length || Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  const esperado = createHmac("sha256", segredo).update(`${t}.${corpo}`).digest("hex");
  return v1s.some((v) => iguais(v, esperado));
}

// ------------------------------------------------------------ Asaas

const baseAsaas = (v: Valores) => (v.sandbox === true ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3");

async function criarAsaas(v: Valores, c: NovaCobranca, token: string, base: string): Promise<Criado> {
  const r = await fetch(`${baseAsaas(v)}/paymentLinks`, {
    method: "POST",
    headers: { access_token: String(v.apiKey), "content-type": "application/json", "user-agent": "garimpo" },
    body: JSON.stringify({
      name: c.titulo.slice(0, 250),
      description: c.descricao ?? undefined,
      value: c.valor / 100,
      billingType: "UNDEFINED",
      chargeType: "DETACHED",
      dueDateLimitDays: 5,
      externalReference: token,
      callback: base.startsWith("https://") ? { successUrl: `${base}/pagar/${token}`, autoRedirect: true } : undefined,
    }),
  });
  const l = await json<{ id: string; url: string }>(r, "Asaas");
  return { externoId: l.id, urlPagamento: l.url, pixCopiaCola: null };
}

async function conferirAsaas(v: Valores, linkId: string | null): Promise<boolean> {
  if (!linkId) return false;
  const r = await fetch(`${baseAsaas(v)}/payments?paymentLink=${encodeURIComponent(linkId)}&limit=10`, { headers: { access_token: String(v.apiKey), "user-agent": "garimpo" }, cache: "no-store" });
  if (!r.ok) throw new Error(tr("Asaas respondeu {0}", r.status));
  const d = (await r.json()) as { data?: { status?: string }[] };
  return (d.data ?? []).some((p) => ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"].includes(p.status ?? ""));
}

// ------------------------------------------------------------ devolução

/** O dinheiro voltou? Só vale devolução inteira e contestação já perdida: disputa aberta ainda é venda. */
async function devolvido(provedor: string, v: Valores, c: { token: string; externoId: string | null }): Promise<boolean> {
  const ler = async <T>(url: string, headers: Record<string, string>) => json<T>(await fetch(url, { headers, cache: "no-store" }), provedor);
  if (provedor === "mercadopago") {
    const d = await ler<{ results?: { status?: string }[] }>(`https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(c.token)}`, { authorization: `Bearer ${v.accessToken}` });
    const st = (d.results ?? []).map((p) => p.status);
    return !st.some((s) => s === "approved" || s === "in_mediation") && st.some((s) => s === "refunded" || s === "charged_back");
  }
  if (!c.externoId) return false;
  if (provedor === "stripe") {
    const h = { authorization: `Bearer ${v.secretKey}` };
    const s = await ler<{ payment_intent?: { latest_charge?: { id: string; refunded?: boolean; disputed?: boolean } | null } | null }>(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(c.externoId)}?expand[]=payment_intent.latest_charge`, h);
    const ch = s.payment_intent?.latest_charge;
    if (!ch) return false;
    if (ch.refunded) return true;
    return !!ch.disputed && ((await ler<{ data?: { status?: string }[] }>(`https://api.stripe.com/v1/disputes?charge=${encodeURIComponent(ch.id)}`, h)).data ?? []).some((d) => d.status === "lost");
  }
  if (provedor === "asaas") {
    const d = await ler<{ data?: { status?: string }[] }>(`${baseAsaas(v)}/payments?paymentLink=${encodeURIComponent(c.externoId)}&limit=10`, { access_token: String(v.apiKey), "user-agent": "garimpo" });
    const st = (d.data ?? []).map((p) => p.status ?? "");
    return st.includes("REFUNDED") && !st.some((s) => ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"].includes(s) || s.includes("CHARGEBACK"));
  }
  return false;
}

/** Pergunta ao provedor se uma cobrança paga voltou para o cliente. */
export async function conferirDevolucao(cobrancaId: string) {
  const c = await db.cobranca.findUnique({ where: { id: cobrancaId } });
  const v = c?.status === "PAGA" ? await integracao("checkout", c.provedor) : null;
  if (!c || !v || !(await devolvido(c.provedor, v, c))) return false;
  return registrarDevolucao(c.id, "provedor");
}

/** Tira do faturado, devolve ao estoque o que não saiu e deixa em Hoje até você ver. */
export async function registrarDevolucao(cobrancaId: string, como: "provedor" | "manual") {
  const agora = new Date();
  const c = await db.$transaction(async (tx) => {
    // À mão foi você quem devolveu: já está visto.
    const r = await tx.cobranca.updateMany({ where: { id: cobrancaId, status: "PAGA" }, data: { status: "DEVOLVIDA", devolvidaEm: agora, devolucaoVistaEm: como === "manual" ? agora : null } });
    if (!r.count) return null;
    const c = await tx.cobranca.findUniqueOrThrow({ where: { id: cobrancaId }, include: { negocio: { select: { valorFechado: true } } } });
    if (c.negocioId) {
      await tx.negocio.update({ where: { id: c.negocioId }, data: { valorFechado: Math.max(0, (c.negocio?.valorFechado ?? 0) - c.valor) || null } });
      await registrarEvento({ negocioId: c.negocioId, agente: "CHECKOUT", tipo: "NOTA", texto: tr("Devolvido {0} ({1}){2}", dinheiro(c.valor, c.moeda), c.titulo, c.entregueEm ? tr(" · já tinha sido entregue") : "") }, tx);
    }
    if (c.produtoId && !c.entregueEm) await tx.produto.updateMany({ where: { id: c.produtoId, estoque: { not: null } }, data: { estoque: { increment: 1 } } });
    return c;
  });
  if (!c) return false;
  if (como === "provedor") await enviarEmailAdmin(tr("Pagamento devolvido: {0}", dinheiro(c.valor, c.moeda)), `<p><b>${escapar(c.titulo)}</b> foi devolvido${c.nomeCliente ? ` para ${escapar(c.nomeCliente)}` : ""}.</p>`).catch(() => null);
  return true;
}

/** Contestação de cartão chega meses depois: cada venda é conferida duas vezes por dia, por 180 dias. */
export async function conferirDevolucoes(agora = new Date()) {
  const pagas = await db.cobranca.findMany({
    where: { status: "PAGA", provedor: { not: "pix_manual" }, pagaEm: { gt: new Date(agora.getTime() - 180 * 86_400_000) }, OR: [{ conferidaEm: null }, { conferidaEm: { lt: new Date(agora.getTime() - 12 * 3_600_000) } }] },
    orderBy: { pagaEm: "desc" },
    take: 15,
    select: { id: true },
  });
  for (const c of pagas) {
    await db.cobranca.updateMany({ where: { id: c.id }, data: { conferidaEm: agora } });
    await conferirDevolucao(c.id).catch((e) => console.error("[devolução]", e instanceof Error ? e.message : e));
  }
}

/** O aviso de estorno da Stripe traz o pagamento, não a sessão: acha a cobrança por ele. */
export async function cobrancaDoPagamentoStripe(v: Valores, pagamento: string) {
  const d = await json<{ data?: { id: string }[] }>(await fetch(`https://api.stripe.com/v1/checkout/sessions?payment_intent=${encodeURIComponent(pagamento)}`, { headers: { authorization: `Bearer ${v.secretKey}` }, cache: "no-store" }), "Stripe");
  return d.data?.[0] ? db.cobranca.findFirst({ where: { provedor: "stripe", externoId: d.data[0].id } }) : null;
}

// ------------------------------------------------------------ comum

/** Só dá para cancelar o que ainda não foi pago. */
export const cancelar = (id: string) => db.cobranca.updateMany({ where: { id, status: { in: ["ABERTA", "PENDENTE"] } }, data: { status: "CANCELADA" } });

/** Em que moeda cada um recebe. Fora da lista, aceita qualquer uma. */
const MOEDAS_DO_CHECKOUT: Record<string, string[]> = { asaas: ["BRL"], pix_manual: ["BRL"], mercadopago: ["BRL", "ARS", "CLP", "COP", "MXN", "PEN", "UYU"] };

export async function criarCobranca(c: NovaCobranca, req?: Request) {
  const a = await ativo("checkout");
  if (!a) throw new Error(tr("Nenhum checkout ligado. Escolha um em Conexões → Checkout."));
  if (!Number.isInteger(c.valor) || c.valor < 100) throw new Error(tr("Valor mínimo: {0} (em centavos: 100).", dinheiro(100)));
  // Confere antes de criar no provedor: senão sobraria um link pagável sem registro aqui.
  const alvo = c.negocioId ? await db.negocio.findUnique({ where: { id: c.negocioId }, select: { produtoId: true, pais: true } }) : null;
  if (c.negocioId && !alvo) throw new Error(tr("Negócio não encontrado."));
  // Não disse o produto: é o que está sendo vendido para o negócio. null = nenhum, de propósito.
  const produtoId = c.produtoId === undefined ? (alvo?.produtoId ?? null) : c.produtoId;
  const produto = produtoId ? await db.produto.findUnique({ where: { id: produtoId }, select: { moeda: true } }) : null;
  if (c.produtoId && !produto) throw new Error(tr("Produto não encontrado."));
  const moeda = c.moeda ?? produto?.moeda ?? regiao().moeda;
  const aceitas = MOEDAS_DO_CHECKOUT[a.id];
  if (aceitas && !aceitas.includes(moeda)) throw new Error(tr("Este checkout não cobra em {0}. Ligue a Stripe em Conexões → Checkout.", moeda));
  c = { ...c, moeda };
  const token = aleatorio(12).replace(/[^A-Za-z0-9]/g, "").slice(0, 14) + aleatorio(3).replace(/[^A-Za-z0-9]/g, "");
  const base = await enderecoPublico(req);
  let criado: Criado;
  if (a.id === "mercadopago") criado = await criarMercadoPago(a.valores, c, token, base);
  else if (a.id === "stripe") criado = await criarStripe(a.valores, c, token, base);
  else if (a.id === "asaas") criado = await criarAsaas(a.valores, c, token, base);
  else if (a.id === "pix_manual")
    criado = { externoId: null, urlPagamento: null, pixCopiaCola: pixCopiaCola({ chave: String(a.valores.chave), nome: String(a.valores.nome), cidade: String(a.valores.cidade), valorCentavos: c.valor, txid: token }) };
  else throw new Error(tr("Checkout desconhecido."));

  const cobranca = await db.cobranca.create({
    data: {
      token,
      titulo: c.titulo.slice(0, 200),
      descricao: c.descricao ?? null,
      valor: c.valor,
      moeda,
      email: c.email ?? null,
      nomeCliente: c.nomeCliente ?? null,
      provedor: a.id,
      negocioId: c.negocioId ?? null,
      agenteNome: c.agenteNome ?? null,
      produtoId,
      expiraEm: new Date(Date.now() + (c.validadeDias ?? 7) * 86_400_000),
      ...criado,
    },
  });
  if (c.negocioId) {
    await registrarEvento({ negocioId: c.negocioId, agente: c.agenteNome ? "AGENTE" : "CHECKOUT", agenteNome: c.agenteNome, tipo: "COBRANCA", texto: tr("Link de pagamento: {0} ({1})", c.titulo, dinheiro(c.valor, moeda)) });
  }
  return { ...cobranca, link: `${base}/pagar/${token}` };
}

/** Pergunta ao provedor se já foi pago; se sim, confirma. `estrito`: provedor fora do ar vira erro, para o webhook ser reenviado. */
export async function conferirPagamento(cobrancaId: string, pista?: { pagamentoId?: string; estrito?: boolean }) {
  const c = await db.cobranca.findUnique({ where: { id: cobrancaId } });
  if (!c || c.status === "PAGA" || c.status === "DEVOLVIDA") return c?.status === "PAGA";
  const v = await integracao("checkout", c.provedor);
  if (!v) return false;
  let pago = false;
  try {
    if (c.provedor === "mercadopago") pago = await conferirMercadoPago(v, c.token, pista?.pagamentoId);
    else if (c.provedor === "stripe") pago = await conferirStripe(v, c.externoId);
    else if (c.provedor === "asaas") pago = await conferirAsaas(v, c.externoId);
  } catch (e) {
    if (pista?.estrito) throw e;
  }
  if (pago) await confirmarPagamento(c.id, "provedor");
  return pago;
}

/** Tudo que o pagamento muda no banco entra junto ou não entra: queda no meio não perde venda nem baixa de estoque. */
export async function confirmarPagamento(cobrancaId: string, como: "provedor" | "manual") {
  const antes = await db.cobranca.findUnique({ where: { id: cobrancaId } });
  if (!antes) return false;
  // O provedor diz que o dinheiro entrou: vale mesmo se você já tinha cancelado o link.
  const fora = como === "provedor" ? ["PAGA", "DEVOLVIDA"] : ["PAGA", "DEVOLVIDA", "CANCELADA"];
  const confirmou = await db.$transaction(async (tx) => {
    const r = await tx.cobranca.updateMany({ where: { id: cobrancaId, status: { notIn: fora } }, data: { status: "PAGA", pagaEm: new Date() } });
    if (!r.count) return false;
    const n = antes.negocioId ? await tx.negocio.findUnique({ where: { id: antes.negocioId }, select: { etapa: true, valorFechado: true } }) : null;
    if (antes.negocioId && n) {
      const obs = `${como === "manual" ? tr(" · confirmado à mão") : ""}${antes.status === "CANCELADA" ? tr(" · o link já estava cancelado") : ""}`;
      await registrarEvento({ negocioId: antes.negocioId, agente: "CHECKOUT", tipo: "PAGAMENTO", texto: tr("Pagou {0} ({1}){2}", dinheiro(antes.valor, antes.moeda), antes.titulo, obs) }, tx);
      // Fechou à mão por um valor e depois recebeu o link: é a mesma venda, não soma duas vezes.
      const pago = (await tx.cobranca.aggregate({ where: { negocioId: antes.negocioId, status: "PAGA" }, _sum: { valor: true } }))._sum.valor ?? 0;
      const valorFechado = Math.max(n.valorFechado ?? 0, pago);
      if (n.etapa === "FECHADO") await tx.negocio.update({ where: { id: antes.negocioId }, data: { valorFechado, moedaFechada: antes.moeda } });
      else await moverEtapa(antes.negocioId, "FECHADO", { agente: "CHECKOUT" }, { valorFechado, moeda: antes.moeda }, tx);
    }
    const p = antes.produtoId ? await tx.produto.findUnique({ where: { id: antes.produtoId }, select: { nome: true, estoque: true } }) : null;
    if (p && p.estoque !== null) {
      const baixou = await tx.produto.updateMany({ where: { id: antes.produtoId!, estoque: { gt: 0 } }, data: { estoque: { decrement: 1 } } });
      if (!baixou.count && antes.negocioId && n) await registrarEvento({ negocioId: antes.negocioId, agente: "CHECKOUT", tipo: "NOTA", texto: tr("{0} foi pago com o estoque zerado. Confira se dá para entregar.", p.nome) }, tx);
    }
    return true;
  });
  if (!confirmou) return false;
  await import("@/lib/produtos").then((m) => m.depoisDePagar(cobrancaId)).catch((e) => console.error("[depois da venda]", e instanceof Error ? e.message : e));
  await enviarEmailAdmin(tr("Pagamento recebido: {0}", dinheiro(antes.valor, antes.moeda)), `<p><b>${escapar(antes.titulo)}</b> foi pago${antes.nomeCliente ? ` por ${escapar(antes.nomeCliente)}` : ""}${antes.email ? ` (${escapar(antes.email)})` : ""}.</p>`).catch(() => null);
  return true;
}

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Webhook não chegou (computador desligado, provedor fora): pergunta de tempos em tempos pelas cobranças abertas. */
export async function conferirAbertas(agora = new Date()) {
  const abertas = await db.cobranca.findMany({
    where: { status: { in: ["ABERTA", "PENDENTE"] }, provedor: { not: "pix_manual" }, expiraEm: { gt: new Date(agora.getTime() - 2 * 86_400_000) } },
    orderBy: { criadoEm: "desc" },
    take: 30,
    select: { id: true },
  });
  for (const c of abertas) await conferirPagamento(c.id);
}
