import "server-only";

import { parsePhoneNumberFromString } from "libphonenumber-js/max";

import { numeroCompleto, normalizarNumero } from "@/lib/telefone";
import type { Pais } from "@/lib/i18n";

/** Parece celular? Onde fixo e celular têm a mesma cara (Estados Unidos, Canadá), vale o benefício da dúvida. */
export function pareceCelular(raw: string | null | undefined, pais?: Pais): boolean {
  const d = pais ? normalizarNumero(raw, pais) : numeroCompleto(raw);
  if (!d) return false;
  if (d.startsWith("55")) return /^55\d{2}9\d{8}$/.test(d);
  const tipo = parsePhoneNumberFromString(`+${d}`)?.getType();
  return tipo === "MOBILE" || tipo === "FIXED_LINE_OR_MOBILE";
}
