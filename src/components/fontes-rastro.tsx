import { tr } from "@/lib/i18n";
import { Map as MapaIc, MapPin, Radar, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";

/** Cada jeito de achar negócios, com o ícone dele (o mesmo em todo o Garimpo). */
export const FONTES: Record<string, { nome: string; Ic: LucideIcon; cor: string }> = {
  rastro: { nome: "Rastro", Ic: Radar, cor: "#22c55e" },
  google_places: { nome: "Google Places", Ic: MapPin, cor: "#3b82f6" },
  serper: { nome: "Serper", Ic: Search, cor: "#f59e0b" },
  osm: { nome: "OpenStreetMap", Ic: MapaIc, cor: "#a78bfa" },
};

export function IconeFonte({ id, tamanho = 14 }: { id: string; tamanho?: number }) {
  const f = FONTES[id];
  if (!f) return null;
  return (
    <span title={f.nome} className="inline-grid shrink-0 place-items-center rounded-full" style={{ width: tamanho + 8, height: tamanho + 8, background: `${f.cor}22`, color: f.cor }}>
      <f.Ic style={{ width: tamanho, height: tamanho }} aria-hidden />
      <span className="sr-only">{f.nome}</span>
    </span>
  );
}

/** As fontes de busca: ligada acende, desligada leva para ligar. */
export function FileiraFontes({ ligadas }: { ligadas: string[] }) {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-2" aria-label={tr("Fontes de busca")}>
      {Object.entries(FONTES).map(([id, f]) => {
        const on = ligadas.includes(id);
        return (
          <li key={id}>
            <Link href={`/conexoes?g=rastro&p=${id}`} title={on ? tr("{0}: ligada", f.nome) : tr("Ligar {0}", f.nome)} className={`inline-flex min-h-[38px] items-center gap-2 rounded-full border px-3.5 text-[14px] font-medium ${on ? "border-linha bg-superficie text-tinta" : "border-dashed border-linha-forte text-tinta-2 hover:text-tinta"}`}>
              <f.Ic className="h-4 w-4" style={on ? { color: f.cor } : undefined} aria-hidden />
              {on ? f.nome : tr("Ligar {0}", f.nome)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
