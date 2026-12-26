import { tr } from "@/lib/i18n";
import "server-only";

import type { GrupoId } from "@/lib/catalogo";
import { integracao } from "@/lib/config";
import { enviarEmail } from "@/lib/email";
import { testarProvedorRastro } from "@/lib/rastro";
import { testarIa } from "@/lib/ia/modelo";
import { testarVoz } from "@/lib/voz";
import { clienteDe } from "@/lib/whatsapp";
import { testarPages } from "@/lib/cloudflare-pages";

/** Confere se as chaves salvas funcionam, sem cobrar nem enviar nada para cliente. */
export async function testarIntegracao(g: GrupoId, p: string, emailDoUsuario: string): Promise<{ ok: boolean; mensagem: string }> {
  if (g === "ia") return testarIa(p);
  if (g === "transcricao" || g === "voz") return testarVoz(g, p);
  if (g === "publicacao") return testarPages();
  const v = await integracao(g, p);
  if (!v) return { ok: false, mensagem: tr("Salve as chaves antes de testar.") };
  const pedir = async (url: string, headers: Record<string, string>) => {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(10_000), cache: "no-store" });
    return { ok: r.ok, status: r.status, dados: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  };
  try {
    if (g === "checkout" && p === "mercadopago") {
      const r = await pedir("https://api.mercadopago.com/users/me", { authorization: `Bearer ${v.accessToken}` });
      return r.ok ? { ok: true, mensagem: `Conectado à conta ${r.dados.nickname ?? r.dados.email ?? ""}.` } : { ok: false, mensagem: tr("O Mercado Pago recusou o token ({0}).", r.status) };
    }
    if (g === "checkout" && p === "stripe") {
      const r = await pedir("https://api.stripe.com/v1/balance", { authorization: `Bearer ${v.secretKey}` });
      return r.ok ? { ok: true, mensagem: tr("Chave válida ({0}).", String(v.secretKey).startsWith("sk_test") ? tr("modo teste") : tr("produção")) } : { ok: false, mensagem: tr("A Stripe recusou a chave ({0}).", r.status) };
    }
    if (g === "checkout" && p === "asaas") {
      const base = v.sandbox === true ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3";
      const r = await pedir(`${base}/finance/balance`, { access_token: String(v.apiKey), "user-agent": "garimpo" });
      return r.ok ? { ok: true, mensagem: tr("Chave do Asaas válida.") } : { ok: false, mensagem: tr("O Asaas recusou a chave ({0}).", r.status) };
    }
    if (g === "checkout" && p === "pix_manual") {
      return v.chave && v.nome && v.cidade ? { ok: true, mensagem: tr("Pronto: o QR do Pix sai com a sua chave.") } : { ok: false, mensagem: tr("Preencha chave, nome e cidade.") };
    }
    if (g === "whatsapp") {
      const s = await clienteDe(p, v).situacao();
      if (s.estado === "conectado") return { ok: true, mensagem: tr("Conectado{0}.", s.numero ? ` (${s.numero})` : "") };
      if (s.estado === "fora_do_ar") return { ok: false, mensagem: s.detalhe ?? tr("Não respondeu.") };
      return { ok: true, mensagem: tr("Chegou ao serviço. Falta conectar o número (QR code em Conversas).") };
    }
    if (g === "rastro") return testarProvedorRastro(p, v);
    if (g === "email") {
      await enviarEmail(emailDoUsuario, tr("Teste do Garimpo"), `<p>${tr("Se você recebeu isto, o e-mail está funcionando.")}</p>`);
      return { ok: true, mensagem: tr("E-mail de teste enviado para {0}.", emailDoUsuario) };
    }
  } catch (e) {
    return { ok: false, mensagem: e instanceof Error ? e.message : String(e) };
  }
  return { ok: false, mensagem: tr("Sem teste para este provedor.") };
}
