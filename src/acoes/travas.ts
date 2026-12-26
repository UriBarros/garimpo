"use server";

import { tr } from "@/lib/i18n";
import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { lerPrecos, PRECOS_PADRAO, salvarPrecos, type Precos } from "@/lib/custos";
import { exigirUsuario } from "@/lib/sessao";
import { codigoDoGrupo, GRUPOS_AQUECIMENTO, passoDoGrupo, TAREFAS } from "@/lib/aquecimento";
import { marcarPassoAquecimento, salvarTrava, type IdTrava, type Travas } from "@/lib/travas";
import { whatsapp, WhatsappIndisponivel } from "@/lib/whatsapp";

const IDS: IdTrava[] = ["aquecimento", "pausa", "modoTeste", "limiteDia", "espacamento", "horario", "iaPorConversa", "iaPorDia", "iaAtraso", "teto"];

export async function ligarTrava(id: IdTrava, ligado: boolean) {
  await exigirUsuario();
  if (!IDS.includes(id)) throw new Error(tr("Trava desconhecida."));
  await salvarTrava(id, { ligado } as Partial<Travas[typeof id]>);
  revalidatePath("/", "layout");
}

export async function marcarPasso(tarefa: string, feito: boolean) {
  await exigirUsuario();
  if (!TAREFAS.has(tarefa)) throw new Error(tr("Passo desconhecido."));
  await marcarPassoAquecimento(tarefa, feito);
  revalidatePath("/aquecedor");
}

/** Entra no grupo com o número conectado. Só aceita os grupos da lista. */
export async function entrarNoGrupo(link: string, _: Resultado, _f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const g = GRUPOS_AQUECIMENTO.find((x) => x.link === link);
  if (!g) return { ok: false, mensagem: tr("Grupo desconhecido.") };
  const cliente = await whatsapp();
  if (!cliente?.entrarGrupo) return { ok: false, mensagem: tr("Entrar com um clique só funciona pelo QR code. Use o convite.") };
  try {
    const r = await cliente.entrarGrupo(codigoDoGrupo(link));
    if (r === "aguardando") return { ok: true, mensagem: tr("Pedido enviado. Falta o dono do grupo aceitar.") };
    await marcarPassoAquecimento(passoDoGrupo(link), true);
    revalidatePath("/aquecedor");
    return { ok: true, mensagem: r === "entrou" ? tr("Você entrou.") : tr("Você já estava nele.") };
  } catch (e) {
    return { ok: false, mensagem: e instanceof WhatsappIndisponivel ? tr("O WhatsApp não está conectado.") : tr("O WhatsApp recusou o convite. Tente abrir pelo link.") };
  }
}

/** Salva só os valores de uma trava (o interruptor fica como está). */
export async function ajustarTrava(id: IdTrava, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  if (!IDS.includes(id)) return { ok: false, mensagem: tr("Trava desconhecida.") };
  const n = (k: string) => Number(String(f.get(k) ?? "").replace(",", "."));
  const dados: Record<string, unknown> = {};
  if (id === "modoTeste") dados.numeros = String(f.get("numeros") ?? "").split(/[\s,;]+/).filter(Boolean);
  if (id === "limiteDia" || id === "iaPorConversa" || id === "iaPorDia") dados.valor = n("valor");
  if (id === "espacamento" || id === "iaAtraso") Object.assign(dados, { minSeg: n("minSeg"), maxSeg: n("maxSeg") });
  if (id === "horario") Object.assign(dados, { inicio: String(f.get("inicio")), fim: String(f.get("fim")), dias: f.getAll("dias").map(Number) });
  if (id === "aquecimento") dados.inicio = String(f.get("inicio") ?? "");
  if (id === "teto") dados.reaisDia = n("reaisDia");
  await salvarTrava(id, dados as Partial<Travas[typeof id]>);
  revalidatePath("/", "layout");
  return { ok: true, mensagem: tr("Salvo.") };
}

export async function salvarPrecosAcao(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const atual = await lerPrecos();
  const num = (v: FormDataEntryValue | null) => {
    const x = Number(String(v ?? "").replace(",", "."));
    return Number.isFinite(x) && x >= 0 ? x : null;
  };
  const novo: Precos = { dolar: num(f.get("dolar")) ?? atual.dolar, ia: {}, transcricao: { ...atual.transcricao }, voz: { ...atual.voz } };
  const modelos = f.getAll("ia_modelo").map(String);
  const entradas = f.getAll("ia_entrada");
  const saidas = f.getAll("ia_saida");
  modelos.forEach((m, i) => {
    const e = num(entradas[i]);
    const s = num(saidas[i]);
    if (m.trim() && e !== null && s !== null) novo.ia[m.trim()] = { entrada: e, saida: s };
  });
  for (const [k] of Object.entries(atual.transcricao)) {
    const v = num(f.get(`tr_${k}`));
    if (v !== null) novo.transcricao[k] = v;
  }
  for (const [k] of Object.entries(atual.voz)) {
    const v = num(f.get(`vz_${k}`));
    if (v !== null) novo.voz[k] = v;
  }
  await salvarPrecos(novo);
  revalidatePath("/custos");
  return { ok: true, mensagem: tr("Preços salvos. Valem para os próximos gastos.") };
}

export async function restaurarPrecos() {
  await exigirUsuario();
  await salvarPrecos(PRECOS_PADRAO);
  revalidatePath("/custos");
}
