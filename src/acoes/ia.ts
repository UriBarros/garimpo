"use server";

import { tr } from "@/lib/i18n";
import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { db } from "@/lib/db";
import { simularResposta } from "@/lib/ia/agente";
import { executarAcao, lerAcao, perguntar } from "@/lib/ia/conselheiro";
import { ehTipoMemoria, guardarMemoria } from "@/lib/ia/memoria";
import { exigirUsuario } from "@/lib/sessao";

const falha = (e: unknown): NonNullable<Resultado> => ({ ok: false, mensagem: e instanceof Error ? e.message : String(e) });
const JANELA = 16;

export async function perguntarIa(texto: string): Promise<NonNullable<Resultado>> {
  await exigirUsuario();
  const t = String(texto).trim().slice(0, 2000);
  if (!t) return { ok: false, mensagem: tr("Escreva alguma coisa.") };
  try {
    const antes = (await db.mensagemIa.findMany({ orderBy: { criadoEm: "desc" }, take: JANELA })).reverse();
    // A conversa precisa começar pelo dono para todos os provedores aceitarem.
    const inicio = antes.findIndex((m) => m.papel === "dono");
    const historico = (inicio < 0 ? [] : antes.slice(inicio)).map((m) => ({ papel: m.papel === "dono" ? ("usuario" as const) : ("assistente" as const), texto: m.papel === "dono" ? m.texto : JSON.stringify({ texto: m.texto, acao: lerAcao(m.acao) }) + (m.acaoEstado ? `\n[a ação acima: ${m.acaoEstado}]` : "") }));
    const r = await perguntar(t, historico);
    // Só grava quando deu certo: pergunta sem resposta não suja o histórico.
    const agora = Date.now();
    await db.mensagemIa.create({ data: { papel: "dono", texto: t, criadoEm: new Date(agora) } });
    await db.mensagemIa.create({ data: { papel: "ia", texto: r.texto, acao: r.acao ? JSON.stringify(r.acao) : null, acaoEstado: r.acao ? "PENDENTE" : null, criadoEm: new Date(agora + 1) } });
    revalidatePath("/ia");
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/** O ok do dono. A trava no estado garante que dois cliques não rodam duas vezes. */
export async function decidirAcao(id: string, fazer: boolean): Promise<NonNullable<Resultado>> {
  const u = await exigirUsuario();
  const pegou = await db.mensagemIa.updateMany({ where: { id, acaoEstado: "PENDENTE" }, data: { acaoEstado: fazer ? "RODANDO" : "RECUSADA" } });
  if (!pegou.count) return { ok: false, mensagem: tr("Essa ação já foi decidida.") };
  if (fazer) {
    try {
      const a = lerAcao((await db.mensagemIa.findUnique({ where: { id } }))?.acao ?? null);
      if (!a) throw new Error(tr("A ação se perdeu."));
      const resultado = await executarAcao(a, { agente: "VOCE", agenteNome: `${u.nome} (pela IA)` });
      await db.mensagemIa.update({ where: { id }, data: { acaoEstado: "FEITA", resultado } });
    } catch (e) {
      await db.mensagemIa.update({ where: { id }, data: { acaoEstado: "FALHOU", resultado: e instanceof Error ? e.message : String(e) } });
    }
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function limparConversaIa() {
  await exigirUsuario();
  await db.mensagemIa.deleteMany();
  revalidatePath("/ia");
}

// ------------------------------------------------------------------ treino

export async function treinar(conversa: { de: "lead" | "nos"; texto: string }[], negocioId: string | null): Promise<NonNullable<Resultado>> {
  await exigirUsuario();
  const limpa = (Array.isArray(conversa) ? conversa : []).slice(-20).map((m) => ({ de: m.de === "nos" ? ("nos" as const) : ("lead" as const), texto: String(m.texto).trim().slice(0, 800) })).filter((m) => m.texto);
  if (limpa.at(-1)?.de !== "lead") return { ok: false, mensagem: tr("Escreva como se fosse o cliente.") };
  try {
    return { ok: true, dados: await simularResposta(limpa, negocioId ? String(negocioId) : null) };
  } catch (e) {
    return falha(e);
  }
}

// ------------------------------------------------------------------ memória

export async function ensinar(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const tipo = f.get("tipo");
  if (!ehTipoMemoria(tipo)) return { ok: false, mensagem: tr("Escolha o tipo.") };
  try {
    await guardarMemoria({ tipo, texto: String(f.get("texto") ?? ""), contexto: String(f.get("contexto") ?? ""), origem: f.get("origem") === "treino" ? "treino" : "painel" });
    revalidatePath("/ia");
    return { ok: true, mensagem: tr("Aprendido. Já vale na próxima resposta.") };
  } catch (e) {
    return falha(e);
  }
}

export async function editarMemoria(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const texto = String(f.get("texto") ?? "").replace(/\s+/g, " ").trim().slice(0, 600);
  if (texto.length < 3) return { ok: false, mensagem: tr("Escreva o que a IA deve lembrar.") };
  await db.memoriaIa.updateMany({ where: { id }, data: { texto } });
  revalidatePath("/ia");
  return { ok: true, mensagem: tr("Salvo.") };
}

export async function estadoMemoria(id: string, ativa: boolean) {
  await exigirUsuario();
  await db.memoriaIa.updateMany({ where: { id }, data: { estado: ativa ? "ATIVA" : "PAUSADA" } });
  revalidatePath("/ia");
}

export async function apagarMemoria(id: string) {
  await exigirUsuario();
  await db.memoriaIa.deleteMany({ where: { id } });
  revalidatePath("/ia");
}
