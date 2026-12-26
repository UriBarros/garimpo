"use server";

import { MOEDAS, dinheiro, lerDinheiro, regiao, tr } from "@/lib/i18n";
import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { salvarGeral } from "@/lib/config";
import { db } from "@/lib/db";
import { ehTipoOferta } from "@/lib/oferta";
import { apagarProduto, focar } from "@/lib/produtos";
import { exigirUsuario } from "@/lib/sessao";
import { normalizarNumero } from "@/lib/telefone";

const t = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const tudo = () => revalidatePath("/", "layout");

export async function salvarProduto(id: string | null, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const nome = t(f, "nome", 120);
  const tipo = t(f, "tipo", 20);
  if (nome.length < 2) return { ok: false, mensagem: tr("Dê um nome ao que você vende.") };
  if (!ehTipoOferta(tipo)) return { ok: false, mensagem: tr("Escolha o tipo.") };
  const moeda = MOEDAS.includes(t(f, "moeda", 3)) ? t(f, "moeda", 3) : regiao().moeda;
  const precoTexto = t(f, "preco", 20);
  const preco = precoTexto ? lerDinheiro(precoTexto) : null;
  if (preco !== null && (!Number.isFinite(preco) || preco < 100)) return { ok: false, mensagem: tr("Preço mínimo: {0}. Deixe vazio para combinar.", dinheiro(100, moeda)) };
  const link = t(f, "link", 400);
  if (link && !/^https?:\/\/[^\s"'<>]+$/.test(link)) return { ok: false, mensagem: tr("O link precisa começar com https://") };
  const foto = String(f.get("foto") ?? "");
  if (foto && (!/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(foto) || foto.length > 900_000)) return { ok: false, mensagem: tr("Não consegui usar essa foto. Tente outra.") };
  const estoqueTexto = t(f, "estoque", 8);
  const zap = t(f, "meuWhatsapp", 30);
  const numero = normalizarNumero(zap);
  if (zap && !numero) return { ok: false, mensagem: tr("WhatsApp inválido. Use DDD e número.") };
  const dados = {
    nome, tipo, preco, moeda, link: link || null, foto: foto || null,
    descricao: t(f, "descricao", 1500), publico: t(f, "publico", 400), ramos: t(f, "ramos", 800), posVenda: t(f, "posVenda", 1500),
    mensal: f.get("mensal") === "on", semSite: f.get("semSite") === "on",
    modeloId: t(f, "modeloId", 60) || null,
    estoque: tipo === "produto" && estoqueTexto !== "" ? Math.max(0, Math.floor(Number(estoqueTexto) || 0)) : null,
  };
  if (id) {
    if (!(await db.produto.updateMany({ where: { id }, data: dados })).count) return { ok: false, mensagem: tr("Este produto não existe mais.") };
  } else {
    const p = await db.produto.create({ data: dados, select: { id: true } });
    // O primeiro produto vale para quem já estava na esteira esperando você dizer o que vende.
    if ((await db.produto.count()) === 1) await db.negocio.updateMany({ where: { produtoId: null }, data: { produtoId: p.id } });
  }
  if (numero) await salvarGeral({ meuWhatsapp: numero });
  tudo();
  return { ok: true, mensagem: tr("Salvo."), ...(f.get("primeira") ? { ir: "/instalar/whatsapp" } : {}) };
}

export async function garimparPara(id: string) {
  await exigirUsuario();
  await focar(id);
  tudo();
}

export async function ligarProduto(id: string, ativo: boolean) {
  await exigirUsuario();
  await db.produto.updateMany({ where: { id }, data: { ativo } });
  tudo();
}

export async function tirarProduto(id: string) {
  await exigirUsuario();
  await apagarProduto(id);
  tudo();
}

/** Troca o que está sendo vendido para um negócio. */
export async function venderPara(negocioId: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const id = t(f, "produtoId", 60);
  if (id && !(await db.produto.count({ where: { id } }))) return { ok: false, mensagem: tr("Este produto não existe mais.") };
  await db.negocio.updateMany({ where: { id: negocioId }, data: { produtoId: id || null } });
  revalidatePath(`/negocios/${negocioId}`);
  return { ok: true, mensagem: tr("Trocado.") };
}

export async function marcarEntregue(cobrancaId: string) {
  await exigirUsuario();
  await db.cobranca.updateMany({ where: { id: cobrancaId, status: "PAGA", entregueEm: null }, data: { entregueEm: new Date() } });
  revalidatePath("/");
  revalidatePath("/cobrancas");
  revalidatePath("/negocios/[id]", "page");
}
