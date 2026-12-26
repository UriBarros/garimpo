import { comecos, local, relogio, tr } from "@/lib/i18n";
import "server-only";

import { configConversa } from "@/lib/config";
import { db } from "@/lib/db";
import { inicioDoDia } from "@/lib/regras";

/**
 * Aquecedor de número: segura o PRIMEIRO contato com quem nunca falou com você.
 * Responder quem escreveu continua livre. Não finge conversa nem entra em grupo:
 * o histórico do número é o uso de verdade do dono.
 *
 * Os números da rampa são um ponto de partida prudente, não uma regra publicada
 * pelo WhatsApp.
 */

export type ConfigAquecimento = { ligado: boolean; inicio: string; numero: string | null; feitos: string[] };

export const DIAS_QUIETO = 3;
export const DIAS_CONVERSA = 10;
const PRIMEIRO_LIMITE = 3;
const DIA_MS = 86_400_000;

/** Quantos primeiros contatos cabem no dia N (1 = dia em que o número foi ativado). */
export function limiteDoDia(dia: number, teto: number) {
  if (dia <= DIAS_CONVERSA) return 0;
  return Math.min(teto, PRIMEIRO_LIMITE + (dia - DIAS_CONVERSA - 1));
}

/** A jornada, adaptada do guia do Otto Ferreira. `de` é o primeiro dia da etapa. */
export const JORNADA = [
  { id: "quieto", de: 1, get nome() { return tr("Ficar quieto"); }, get dias() { return tr("Dias 1 a 3"); }, get resumo() { return tr("O número só precisa existir, como o de quem acabou de trocar de chip."); }, tarefas: [{ id: "criar", get texto() { return tr("Criar o WhatsApp só com nome e sobrenome"); } }, { id: "sem-foto", get texto() { return tr("Deixar sem foto por enquanto"); } }, { id: "silencio", get texto() { return tr("Não mandar mensagem nesses 3 dias"); } }] },
  { id: "foto", de: 4, get nome() { return tr("Pôr a foto"); }, get dias() { return tr("Dia 4"); }, get resumo() { return tr("O perfil é seu, então mostre você. Logo tem cara de disparo."); }, tarefas: [{ id: "foto", get texto() { return tr("Colocar uma foto sua, sem logo"); } }] },
  { id: "conversa", de: 5, get nome() { return tr("Conversar"); }, get dias() { return tr("Dias 5 a 10"); }, get resumo() { return tr("Mandar e receber: é a conversa de ida e volta que cria histórico."); }, tarefas: [{ id: "conhecidos", get texto() { return tr("Conversar com gente que você conhece"); } }, { id: "grupos", get texto() { return tr("Participar dos grupos, você mesmo"); } }, { id: "todo-dia", get texto() { return tr("Usar o número um pouco todo dia"); } }] },
  { id: "leve", de: 11, get nome() { return tr("Começar leve"); }, get dias() { return tr("Dia 11 em diante"); }, get resumo() { return tr("Três primeiros contatos no dia 11 e um a mais por dia."); }, tarefas: [{ id: "tres", get texto() { return tr("Fazer os 3 primeiros contatos"); } }, { id: "respostas", get texto() { return tr("Responder rápido quem responder"); } }] },
  { id: "lista", de: 11, get nome() { return tr("Lista certa"); }, get dias() { return tr("Sempre"); }, get resumo() { return tr("Mensagem com o nome parece conversa. Sem o nome, parece disparo."); }, tarefas: [{ id: "nome", get texto() { return tr("Chamar sempre pelo nome"); } }, { id: "conferir", get texto() { return tr("Conferir nome que parece frase"); } }] },
] as const;

export const TAREFAS = new Set<string>(JORNADA.flatMap((e) => e.tarefas.map((t) => t.id)));

export const GRUPOS_AQUECIMENTO = [
  { get nome() { return tr("Aquecer chip 1"); }, link: "https://chat.whatsapp.com/CNdZH2S1cmk7Lp22ycIQdS" },
  { get nome() { return tr("Aquecer chip 2"); }, link: "https://chat.whatsapp.com/L6ZUhrdKwHXKMUn9rOxOSY" },
  { get nome() { return tr("Aquecer chip 3"); }, link: "https://chat.whatsapp.com/HkWRN3anDIRKF3iN9EbeFi" },
];

export const codigoDoGrupo = (link: string) => link.split("/").pop()!;
export const passoDoGrupo = (link: string) => `grupo-${codigoDoGrupo(link)}`;

/** "2026-12-25" + 3 → "28/12". */
export function dataDoDia(inicio: string, dia: number) {
  const d = new Date(Date.parse(`${inicio}T12:00:00Z`) + (dia - 1) * DIA_MS);
  return new Intl.DateTimeFormat(local(), { timeZone: "UTC", day: "2-digit", month: "2-digit" }).format(d);
}

const diaLocal = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: relogio() }).format(d);
export const hojeLocal = () => diaLocal(new Date());

export function diaDoNumero(inicio: string, agora = new Date()) {
  const dias = Math.round((Date.parse(`${diaLocal(agora)}T12:00:00Z`) - Date.parse(`${inicio}T12:00:00Z`)) / DIA_MS);
  return Number.isFinite(dias) ? Math.max(1, dias + 1) : 1;
}

export type Freio = "nenhum" | "metade" | "parado";

/** Pouca resposta corta o volume pela metade; gente pedindo para parar segura tudo. */
export function calcularFreio(c: { contatados: number; responderam: number; pararam: number }): Freio {
  if (c.pararam >= 3 && c.pararam / Math.max(1, c.contatados) >= 0.1) return "parado";
  if (c.contatados >= 10 && c.responderam / c.contatados < 0.1) return "metade";
  return "nenhum";
}

export async function situacaoAquecimento(cfg: ConfigAquecimento, agora = new Date()) {
  const teto = (await configConversa()).limiteDia;
  const dia = diaDoNumero(cfg.inicio, agora);
  const semana = new Date(agora.getTime() - 7 * DIA_MS);
  const ontem = new Date(agora.getTime() - DIA_MS);
  const recentes = await db.negocio.findMany({
    where: { contatadoEm: { gte: semana }, eventos: { some: { tipo: "MENSAGEM_ENVIADA" } } },
    select: { contatadoEm: true, eventos: { where: { OR: [{ tipo: "RESPOSTA_RECEBIDA" }, { tipo: "NOTA", agente: "CONVERSA" }] }, select: { tipo: true, automatica: true, texto: true, criadoEm: true } } },
  });
  // Quem escreveu primeiro não é contato frio: responder não gasta a cota nem entra na conta.
  const frios = recentes.filter((n) => !n.eventos.some((e) => e.tipo === "RESPOSTA_RECEBIDA" && e.criadoEm < n.contatadoEm!));
  const inicioHoje = inicioDoDia(agora);
  const hoje = frios.filter((n) => n.contatadoEm! >= inicioHoje).length;
  // Quem recebeu há menos de 24 h ainda pode responder: não conta contra.
  const maduros = frios.filter((n) => n.contatadoEm! <= ontem);
  const contatados = maduros.length;
  const responderam = maduros.filter((n) => n.eventos.some((e) => e.tipo === "RESPOSTA_RECEBIDA" && !e.automatica)).length;
  const parou = comecos("Pediu para não receber");
  const pararam = frios.filter((n) => n.eventos.some((e) => e.tipo === "NOTA" && parou.some((p) => e.texto.startsWith(p)))).length;
  const freio = calcularFreio({ contatados, responderam, pararam });
  const rampa = limiteDoDia(dia, teto);
  const limite = freio === "parado" ? 0 : freio === "metade" && rampa ? Math.max(1, Math.floor(rampa / 2)) : rampa;
  return { dia, teto, limite, hoje, restam: Math.max(0, limite - hoje), freio, contatados, responderam, pararam, fase: dia <= DIAS_QUIETO ? ("quieto" as const) : dia <= DIAS_CONVERSA ? ("conversa" as const) : rampa < teto ? ("subindo" as const) : ("pronto" as const) };
}

export function motivoAquecendo(s: Awaited<ReturnType<typeof situacaoAquecimento>>) {
  if (s.freio === "parado") return tr("Aquecedor: muita gente pediu para parar nesta semana. Primeiros contatos seguros até isso baixar.");
  if (s.fase === "quieto") return tr("Aquecedor: o número está no dia {0}. Até o dia {1}, nada de primeiro contato.", s.dia, DIAS_QUIETO);
  if (s.fase === "conversa") return tr("Aquecedor: o número está no dia {0}. Até o dia {1}, só conversa e resposta.", s.dia, DIAS_CONVERSA);
  return tr("Aquecedor: os {0} primeiros contatos de hoje já saíram.", s.limite);
}

/** Nome que parece frase, e não nome de pessoa ou de negócio: o dono confere antes. */
export function nomeParaConferir(nome: string) {
  const t = nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (!/\p{L}{2}/u.test(t)) return true;
  return /\b(jesus (e|te|me)|deus (e|te|no|acima)|te amo|meu amor|minha vida|gratidao|so deus|fe em deus)\b/.test(t);
}
