import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";

import { dadosDoPais, paisAtual, type Pais } from "@/lib/i18n";

/** Números guardados só com dígitos e código do país (5511987654321). */
const soDigitos = (raw: string | null | undefined) => (raw ?? "").replace(/\D/g, "");
const noPais = (d: string, pais: Pais) => parsePhoneNumberFromString(d, pais as CountryCode);
const deFora = (d: string) => parsePhoneNumberFromString(`+${d}`);
const digitos = (n: { number: string }) => n.number.slice(1);

/**
 * Número que alguém escreveu ou que veio do Maps: sem código do país, vale o país da busca.
 * "+" ou "00" na frente dizem que o código já está ali.
 */
export function normalizarNumero(raw: string | null | undefined, pais: Pais = paisAtual()): string | null {
  const texto = (raw ?? "").trim();
  let d = soDigitos(texto);
  if (texto.startsWith("+") || d.startsWith("00")) return numeroCompleto(d.replace(/^0+/, ""));
  const daqui = noPais(d, pais);
  if (daqui?.isValid()) return digitos(daqui);
  d = d.replace(/^0+/, "");
  const fora = deFora(d);
  if (fora?.isValid()) return digitos(fora);
  if (pais === "BR" && /^\d{10,11}$/.test(d)) return `55${d}`;
  // Numeração nova que a tabela ainda não conhece: aceita se o tamanho serve.
  if (daqui?.isPossible() && !d.startsWith(dadosDoPais(pais).ddi)) return digitos(daqui);
  return /^\d{11,15}$/.test(d) ? d : null;
}

/** Número que já tem o código do país (o que está guardado e o que o WhatsApp manda). */
export function numeroCompleto(raw: string | null | undefined): string | null {
  const d = soDigitos(raw);
  if (deFora(d)?.isValid()) return d;
  if (paisAtual() === "BR" && /^\d{10,11}$/.test(d)) return `55${d}`;
  return /^\d{8,15}$/.test(d) ? d : null;
}

/** Os jeitos que o WhatsApp usa para o mesmo celular: nono dígito no Brasil, o 1 do México, o 9 da Argentina. */
export function variantes(raw: string | null | undefined): string[] {
  const d = numeroCompleto(raw);
  if (!d) return [];
  const trocas: [RegExp, string][] = [
    [/^55(\d{2})9(\d{8})$/, "55$1$2"],
    [/^55(\d{2})([6-9]\d{7})$/, "55$19$2"],
    [/^521(\d{10})$/, "52$1"],
    [/^52(\d{10})$/, "521$1"],
    [/^549(\d{10})$/, "54$1"],
    [/^54(\d{10})$/, "549$1"],
  ];
  for (const [de, para] of trocas) if (de.test(d)) return [d, d.replace(de, (_, a: string, b?: string) => para.replace("$1", a).replace("$2", typeof b === "string" ? b : ""))];
  return [d];
}

export function mesmoNumero(a: string | null | undefined, lista: string[]): boolean {
  const alvo = new Set(variantes(a));
  return lista.some((n) => variantes(n).some((v) => alvo.has(v)));
}

/** Do seu país sai sem o código; de fora, com ele. */
export function numeroLegivel(raw: string | null | undefined): string {
  const d = numeroCompleto(raw);
  if (!d) return raw ?? "";
  const br = d.match(/^55(\d{2})(\d{4,5})(\d{4})$/);
  if (br && paisAtual() === "BR") return `(${br[1]}) ${br[2]}-${br[3]}`;
  const n = deFora(d);
  if (!n?.isValid()) return `+${d}`;
  return n.country === paisAtual() ? n.formatNational() : n.formatInternational();
}

/** De que país é o número. */
export function paisDoNumero(raw: string | null | undefined): Pais | null {
  const d = numeroCompleto(raw);
  return d ? (deFora(d)?.country ?? null) : null;
}
