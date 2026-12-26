import { tr } from "@/lib/i18n";
/**
 * Tipos do que dá para vender no Garimpo. O tipo muda o que conta como lead quente,
 * a página que o cliente recebe e o que acontece depois do pagamento.
 */

export type TipoOferta = "site" | "digital" | "produto" | "servico" | "sistema" | "marketing" | "social" | "outro";

export type Oferta = {
  tipo: TipoOferta;
  /** O que você vende, nas suas palavras (vai para a IA). */
  descricao: string;
  /** Para quem (vai para a IA). */
  publico: string;
};

export const OFERTA_PADRAO: Oferta = { tipo: "outro", descricao: "", publico: "" };

export const TIPOS_OFERTA: { id: TipoOferta; nome: string; exemplo: string; quente: string }[] = [
  { id: "produto", get nome() { return tr("Produto físico"); }, get exemplo() { return tr("Embalagens, insumos, equipamentos"); }, get quente() { return tr("movimento e contato direto pesam mais"); } },
  { id: "digital", get nome() { return tr("Produto digital"); }, get exemplo() { return tr("Curso, planilha, e-book, acesso"); }, get quente() { return tr("contato direto e movimento pesam mais"); } },
  { id: "servico", get nome() { return tr("Serviço"); }, get exemplo() { return tr("Contabilidade, manutenção, consultoria"); }, get quente() { return tr("contato direto e movimento pesam mais"); } },
  { id: "sistema", get nome() { return tr("Sistema ou app"); }, get exemplo() { return tr("Agenda online, cardápio digital"); }, get quente() { return tr("movimento (muitas avaliações) pesa mais"); } },
  { id: "site", get nome() { return tr("Site"); }, get exemplo() { return tr("Site de uma página com WhatsApp"); }, get quente() { return tr("não ter site (ou só Instagram) pesa mais"); } },
  { id: "marketing", get nome() { return tr("Marketing e anúncios"); }, get exemplo() { return tr("Gestão de anúncios no Google e Instagram"); }, get quente() { return tr("bem avaliado e com movimento pesa mais"); } },
  { id: "social", get nome() { return tr("Conteúdo e redes"); }, get exemplo() { return tr("Posts e vídeos curtos todo mês"); }, get quente() { return tr("ativo nas redes e bem avaliado pesa mais"); } },
  { id: "outro", get nome() { return tr("Outra coisa"); }, get exemplo() { return tr("Descreva do seu jeito"); }, get quente() { return tr("contato direto e boas avaliações pesam mais"); } },
];

export const nomeDoTipo = (t: string) => TIPOS_OFERTA.find((x) => x.id === t)?.nome ?? tr("Outra coisa");
export const ehTipoOferta = (t: unknown): t is TipoOferta => TIPOS_OFERTA.some((x) => x.id === t);

/** Quanto o site entra na chance: só quem vende site/presença liga para "não ter site". */
export function pesoDoSite(tipo: TipoOferta): "forte" | "medio" | "neutro" {
  if (tipo === "site") return "forte";
  if (tipo === "social" || tipo === "marketing") return "medio";
  return "neutro";
}
