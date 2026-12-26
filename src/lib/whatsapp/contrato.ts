import { tr } from "@/lib/i18n";
import type { TipoMidia } from "@/lib/midia";
import type { Cartao } from "../../../servicos/whatsapp/src/leitor";

/** O leitor de mensagem é um só, dividido com o serviço servicos/whatsapp. */
export { arquivoDa, contextoDe, copiaEmHd, ehVistaUnica, lerCartao, lerMensagem, lerVcard, MAX_TEXTO, resumoCartao, SO_NO_CELULAR, type Botao, type Cartao } from "../../../servicos/whatsapp/src/leitor";

/**
 * O contrato do WhatsApp. O resto do sistema só fala com isto e não sabe se do outro lado está
 * Baileys, Evolution, a API da Meta ou a Z-API. Cada provedor mora no seu arquivo e diz em `sabe`
 * o que faz: a tela mostra só o que o provedor ligado aguenta. Provedor novo = um arquivo novo
 * e uma linha em index.ts.
 */

export type Estado = "sem_configuracao" | "fora_do_ar" | "desconectado" | "aguardando_qr" | "reconectando" | "conectado";
export type Situacao = { provedor: string | null; estado: Estado; qr: string | null; numero: string | null; detalhe?: string; /** O serviço servicos/whatsapp é de antes deste painel: falta reiniciar. */ velho?: boolean; /** Conversas antigas chegando agora. */ historico?: { conversas: number; chegando: boolean } };

export type Perfil = { foto: Buffer | null; comercial: string | null; verificado: boolean; recado?: string | null };

/** O que um provedor pode saber fazer além de mandar texto e voz. */
export const RECURSOS = {
  responder: { get nome() { return tr("Responder citando"); }, metodo: null },
  midia: { get nome() { return tr("Mandar foto, vídeo e arquivo"); }, metodo: "enviarMidia" },
  reagir: { get nome() { return tr("Reagir"); }, metodo: "reagir" },
  editar: { get nome() { return tr("Editar o que mandou"); }, metodo: "editar" },
  apagar: { get nome() { return tr("Apagar para todos"); }, metodo: "apagar" },
  lida: { get nome() { return tr("Confirmar leitura"); }, metodo: "marcarLidas" },
  ligacao: { get nome() { return tr("Avisar ligação"); }, metodo: null },
  recusar: { get nome() { return tr("Recusar ligação"); }, metodo: "recusarLigacao" },
  presenca: { get nome() { return tr("Ver quem está digitando e online"); }, metodo: null },
  digitar: { get nome() { return tr("Aparecer digitando"); }, metodo: "digitar" },
  bloquear: { get nome() { return tr("Bloquear contato"); }, metodo: "bloquear" },
  contato: { get nome() { return tr("Salvar na agenda do celular"); }, metodo: "salvarContato" },
  antigas: { get nome() { return tr("Trazer o histórico"); }, metodo: "pedirAntigas" },
} as const satisfies Record<string, { nome: string; metodo: keyof ClienteWhatsapp | null }>;
export type Recurso = keyof typeof RECURSOS;

/** O que a pessoa está fazendo agora. `destinos`: a mesma pessoa pelo número e pelo código interno. */
export type Presenca = { destinos: string[]; estado: "online" | "offline" | Digitando; /** Visto por último (ISO), quando a pessoa deixa. */ visto: string | null };
export type Digitando = "digitando" | "gravando";

/** Uma mensagem que já existe, como o provedor a conhece. */
export type Ref = { id: string; deMim: boolean };
export type Citada = Ref & { texto: string };
export type OpcoesMensagem = { primeira?: boolean; citar?: Citada | null; /** Sai com a etiqueta "Encaminhada" (onde o provedor deixa). */ encaminhada?: boolean };
export type ArquivoEnviar = { tipo: "imagem" | "video" | "documento"; dados: Buffer; mime: string; nome: string; legenda: string };
export type Enviada = { id: string; em: Date };

export type ClienteWhatsapp = {
  id: string;
  sabe: readonly Recurso[];
  situacao(): Promise<Situacao>;
  /** Pede o QR (Baileys, Evolution, Z-API). */
  conectar?(): Promise<Situacao>;
  desconectar?(): Promise<Situacao>;
  /** Destino aceito pelo WhatsApp (JID ou número); null = o número não tem WhatsApp. */
  verificar(numero: string): Promise<string | null>;
  enviar(destino: string, texto: string, opcoes: OpcoesMensagem): Promise<Enviada>;
  /** Nota de voz (ogg/opus), como se tivesse gravado no celular. */
  enviarAudio(destino: string, audio: Buffer, mime: string, opcoes?: OpcoesMensagem): Promise<Enviada>;
  enviarMidia?(destino: string, arquivo: ArquivoEnviar, opcoes: OpcoesMensagem): Promise<Enviada>;
  /** Emoji vazio tira a reação. */
  reagir?(destino: string, ref: Ref, emoji: string): Promise<void>;
  editar?(destino: string, ref: Ref, texto: string): Promise<void>;
  apagar?(destino: string, ref: Ref): Promise<void>;
  /** O tique azul para quem escreveu. */
  marcarLidas?(destino: string, ids: string[]): Promise<void>;
  /** Aparece "digitando" para a pessoa. Devolve por quantos ms vale: quem chamou renova. `ultima` = id da última mensagem dela. */
  digitar?(destino: string, oque: Digitando | "parou", ultima: string | null): Promise<number>;
  /** Neste provedor, aparecer digitando também manda o tique azul. */
  digitarMarcaLida?: boolean;
  /** Passa a receber a presença da pessoa. A tela renova; sem renovar, o número volta a offline. */
  acompanhar?(destino: string): Promise<void>;
  /** Volta a offline, onde o provedor não faz isso sozinho. */
  largar?(): Promise<void>;
  recusarLigacao?(ligacao: { id: string; de: string }): Promise<void>;
  bloquear?(destino: string, bloquear: boolean): Promise<void>;
  /** Entra num grupo pelo código do convite (só Baileys). */
  entrarGrupo?(codigo: string): Promise<"entrou" | "ja_estava" | "aguardando">;
  /** Foto (null = não tem ou esconde) e, no Baileys, se a conta é comercial e verificada. */
  perfil?(destino: string): Promise<Perfil>;
  /** Põe na agenda do WhatsApp do celular. */
  salvarContato?(destino: string, nome: string): Promise<void>;
  /** Pede ao celular as mensagens anteriores a esta: elas voltam com foto e vídeo. */
  pedirAntigas?(ref: { jid: string; id: string; deMim: boolean; em: string; quantas: number }): Promise<void>;
};

type Bytes = { base64?: string; buscar?: () => Promise<Buffer>; mime?: string | null };

/** Mensagem que chegou, já no formato comum. */
export type Recebida = {
  id: string;
  /** JID ou número do outro lado. */
  destino: string;
  telefone: string | null;
  deMim: boolean;
  texto: string;
  em: Date;
  /** Nome que a pessoa pôs no WhatsApp (quando o provedor manda). */
  nome?: string | null;
  /** Áudio da mensagem: os bytes, ou como buscá-los. Vira arquivo + transcrição. */
  audio?: Bytes | null;
  /** A mensagem que esta responde. */
  citada?: { id: string; texto: string; deMim: boolean } | null;
  encaminhada?: boolean;
  /** Cobrança, Pix, botões, lista, contato, local, enquete… */
  cartao?: Cartao | null;
  /** Visualização única: só avisamos que chegou; abrir é no celular. */
  vistaUnica?: boolean;
  /** Foto, vídeo, figurinha ou documento. */
  midia?: (Bytes & { tipo: Exclude<TipoMidia, "audio"> }) | null;
};

/** Algo mudou numa mensagem que já existe. */
export type Mudanca = { id: string } & (
  | { tipo: "entrega"; entrega: Entrega }
  | { tipo: "reacao"; emoji: string; deMim: boolean }
  | { tipo: "edicao"; texto: string }
  | { tipo: "apagada" }
);
export type Entrega = "FALHOU" | "ENVIADA" | "ENTREGUE" | "LIDA";

export type LigacaoRecebida = {
  id: string;
  /** Como o provedor chama quem ligou (volta no recusar). */
  de: string;
  destino: string;
  telefone: string | null;
  nome?: string | null;
  video: boolean;
  grupo: boolean;
  estado: "TOCANDO" | "ATENDIDA" | "RECUSADA" | "PERDIDA";
  em: Date;
};
