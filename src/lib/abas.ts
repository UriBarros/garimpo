import { tr } from "@/lib/i18n";
/** Módulos que têm mais de uma tela: cada um é um item do menu, e as telas são abas dele. */
export const ABAS_PAGINAS = [
  { href: "/previas", get nome() { return tr("No ar"); } },
  { href: "/previas/modelos", get nome() { return tr("Modelos"); } },
] as const;
export const ABAS_TRAVAS = [
  { href: "/travas", get nome() { return tr("Travas"); } },
  { href: "/lista-negra", get nome() { return tr("Lista negra"); } },
] as const;
export const ABAS_AGENTES = [
  { href: "/skills", get nome() { return tr("Skills"); } },
  { href: "/chaves", get nome() { return tr("API e chaves"); } },
] as const;
