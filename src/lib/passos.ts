import { tr } from "@/lib/i18n";

/** O caminho da primeira conta. Os três primeiros são em /instalar; os outros, em /instalar/[passo]. */
export const passosDoComeco = () => [
  { id: "idioma", nome: tr("Idioma") },
  { id: "seguir", nome: tr("Seguir no X") },
  { id: "conta", nome: tr("Conta") },
  { id: "pais", nome: tr("País") },
  { id: "venda", nome: tr("O que você vende") },
  { id: "whatsapp", nome: "WhatsApp" },
  { id: "rastro", nome: "Rastro" },
  { id: "ia", nome: tr("Sua IA") },
  { id: "checkout", nome: tr("Pagamento") },
  { id: "pronto", nome: tr("Pronto") },
];
