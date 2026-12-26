"use server";

import { NOVIDADE_ATUAL } from "@/lib/novidades";
import { gravarComeco, lerComeco } from "@/lib/comeco";
import { tr } from "@/lib/i18n";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { Resultado } from "@/components/cliente";
import { enderecoConfigurado, instalado } from "@/lib/config";
import { aleatorio, conferirSenha, hashSenha, sha256 } from "@/lib/cripto";
import { db } from "@/lib/db";
import { EmailIndisponivel, enviarEmail } from "@/lib/email";
import { semear } from "@/lib/semente";
import { abrirSessao } from "@/lib/sessao";

const senhaForte = z.string().min(8, { error: () => tr("A senha precisa de 8 caracteres ou mais.") }).max(200);

const tentativas = new Map<string, { n: number; ate: number }>();
function freio(chave: string, limite = 8) {
  const agora = Date.now();
  const t = tentativas.get(chave);
  if (t && t.ate > agora && t.n >= limite) return false;
  tentativas.set(chave, t && t.ate > agora ? { n: t.n + 1, ate: t.ate } : { n: 1, ate: agora + 15 * 60_000 });
  return true;
}

export async function instalar(_: Resultado, f: FormData): Promise<Resultado> {
  if (await instalado()) return { ok: false, mensagem: tr("Este sistema já foi instalado. Entre com a sua conta.") , ir: "/entrar" };
  if (!(await lerComeco()).seguiuEm) return { ok: false, mensagem: tr("Falta seguir no X."), ir: "/instalar" };
  const r = z
    .object({
      nome: z.string().trim().min(2, tr("Diga seu nome.")).max(80),
      email: z.string().trim().toLowerCase().email(tr("E-mail inválido.")),
      senha: senhaForte,
    })
    .safeParse(Object.fromEntries(f));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  const u = await db.usuario.create({ data: { nome: r.data.nome, email: r.data.email, senhaHash: await hashSenha(r.data.senha) } });
  // Quem começa agora já está na versão nova: não passa pelo quadro.
  await gravarComeco({ versao: NOVIDADE_ATUAL });
  await semear();
  await abrirSessao(u.id, u.versaoSessao);
  redirect("/instalar/pais");
}

export async function entrar(_: Resultado, f: FormData): Promise<Resultado> {
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const senha = String(f.get("senha") ?? "");
  // Por endereço e e-mail: quem erra de fora não tranca o dono. O limite largo por e-mail segura quem troca de endereço.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  if (!freio(`login:${email}:${ip}`) || !freio(`login:${email}`, 60)) return { ok: false, mensagem: tr("Muitas tentativas. Espere 15 minutos.") };
  const u = await db.usuario.findUnique({ where: { email } });
  if (!u || !(await conferirSenha(senha, u.senhaHash))) return { ok: false, mensagem: tr("E-mail ou senha não conferem.") };
  await abrirSessao(u.id, u.versaoSessao);
  tentativas.delete(`login:${email}`);
  tentativas.delete(`login:${email}:${ip}`);
  redirect("/");
}

export async function pedirNovaSenha(_: Resultado, f: FormData): Promise<Resultado> {
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const neutro: Resultado = { ok: true, mensagem: tr("Se esse e-mail tem conta, o link chegou. Vale por 1 hora.") };
  if (!freio(`senha:${email}`)) return neutro;
  const u = await db.usuario.findUnique({ where: { email } });
  if (!u) return neutro;
  const token = aleatorio(32);
  await db.tokenSenha.create({ data: { usuarioId: u.id, hash: sha256(token), expiraEm: new Date(Date.now() + 3_600_000) } });
  // O endereço vem do que você configurou, nunca do pedido: quem forja o pedido não escolhe para onde o link aponta.
  const base = await enderecoConfigurado();
  const link = `${base ?? "http://localhost:3000"}/redefinir/${token}`;
  try {
    if (!base) throw new EmailIndisponivel(tr("Sem endereço configurado."));
    await enviarEmail(u.email, tr("Trocar a senha"), `<p>${tr("Para criar uma senha nova, abra o link (vale por 1 hora):")}</p><p><a href="${link}">${link}</a></p><p>${tr("Se não foi você, ignore este e-mail.")}</p>`);
  } catch (e) {
    if (e instanceof EmailIndisponivel) {
      // Sem e-mail configurado: o link vai para o terminal de quem roda o sistema.
      console.log(`\n[senha] E-mail ou endereço público não configurado. Link para ${u.email}:\n${link}\n`);
      return { ok: true, mensagem: tr("O e-mail ou o endereço público ainda não está configurado: o link apareceu no terminal onde o sistema roda. Ou rode npm run senha.") };
    }
    console.error("[senha]", e);
    return { ok: false, mensagem: tr("Não consegui enviar o e-mail. Confira o Resend em Conexões.") };
  }
  return neutro;
}

export async function redefinirSenha(_: Resultado, f: FormData): Promise<Resultado> {
  const token = String(f.get("token") ?? "");
  const r = senhaForte.safeParse(String(f.get("senha") ?? ""));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  const t = await db.tokenSenha.findUnique({ where: { hash: sha256(token) } });
  if (!t || t.usadoEm || t.expiraEm < new Date()) return { ok: false, mensagem: tr("Link vencido ou já usado. Peça outro.") };
  const u = await db.usuario.update({ where: { id: t.usuarioId }, data: { senhaHash: await hashSenha(r.data), versaoSessao: { increment: 1 } } });
  await db.tokenSenha.update({ where: { id: t.id }, data: { usadoEm: new Date() } });
  await abrirSessao(u.id, u.versaoSessao);
  redirect("/");
}
