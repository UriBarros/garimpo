import { relogio } from "@/lib/i18n";

/** O céu do painel acompanha a hora do dono. */
export function periodoDoDia() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: relogio(), hour: "2-digit", hour12: false }).format(new Date()));
  return h >= 6 && h < 16 ? "dia" : h >= 16 && h < 19 ? "tarde" : "noite";
}
