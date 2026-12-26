import { tr } from "@/lib/i18n";
/** Colunas da esteira, na ordem. Compartilhado entre servidor e tela. */
export const ETAPAS = [
  { id: "ENCONTRADO", get nome() { return tr("Encontrado"); }, get dica() { return tr("Veio do Rastro, da API ou foi cadastrado"); } },
  { id: "PREVIA_PRONTA", get nome() { return tr("Prévia pronta"); }, get dica() { return tr("Tem página gerada esperando envio"); } },
  { id: "CONTATADO", get nome() { return tr("Contatado"); }, get dica() { return tr("Recebeu a primeira mensagem"); } },
  { id: "RESPONDEU", get nome() { return tr("Respondeu"); }, get dica() { return tr("Uma pessoa respondeu"); } },
  { id: "FECHADO", get nome() { return tr("Fechado"); }, get dica() { return tr("Pagou ou fechou negócio"); } },
  { id: "DESCARTADO", get nome() { return tr("Descartado"); }, get dica() { return tr("Saiu da esteira"); } },
] as const;

export type Etapa = (typeof ETAPAS)[number]["id"];
export const NOME_ETAPA = Object.defineProperties({}, Object.fromEntries(ETAPAS.map((e) => [e.id, { enumerable: true, get: () => e.nome }]))) as Record<Etapa, string>;
export const ehEtapa = (v: unknown): v is Etapa => typeof v === "string" && ETAPAS.some((e) => e.id === v);
export const ordemEtapa = (e: string) => ETAPAS.findIndex((x) => x.id === e);

export const MOTIVOS = [
  { id: "nao_respondeu", get nome() { return tr("Não respondeu"); } },
  { id: "sem_interesse", get nome() { return tr("Sem interesse"); } },
  { id: "sem_whatsapp", get nome() { return tr("Sem WhatsApp"); } },
  { id: "fora_do_perfil", get nome() { return tr("Fora do perfil"); } },
  { id: "outro", get nome() { return tr("Outro"); } },
] as const;
export type Motivo = (typeof MOTIVOS)[number]["id"];
export const NOME_MOTIVO = Object.defineProperties({}, Object.fromEntries(MOTIVOS.map((m) => [m.id, { enumerable: true, get: () => m.nome }]))) as Record<Motivo, string>;
export const ehMotivo = (v: unknown): v is Motivo => typeof v === "string" && MOTIVOS.some((m) => m.id === v);

export const AGENTES: Record<string, string> = {
  RASTRO: "Rastro",
  get PREVIAS() { return tr("Prévias"); },
  get CONVERSA() { return tr("Conversa"); },
  get CHECKOUT() { return tr("Checkout"); },
  get VOCE() { return tr("Você"); },
  get AGENTE() { return tr("Agente"); },
  IA: "IA",
  get PILOTO() { return tr("Piloto"); },
};
