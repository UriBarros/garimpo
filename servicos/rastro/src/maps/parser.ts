import type { Page } from "playwright";
import type { MapsLead, MapsFilters } from "./types";

function clean(value?: string | null) { return value?.replace(/^[^:]+:\s*/, "").trim() || undefined; }
/** Nota: "4,5" ou "4.5". */
function nota(text?: string) { const v = text ? Number(text.replace(",", ".")) : NaN; return Number.isFinite(v) ? v : undefined; }
/** Quantidade: "1.234", "1,234" e "1 234" são a mesma. */
function quantos(text?: string) { const d = text?.replace(/\D/g, ""); return d ? Number(d) : undefined; }
export function externalId(url: string) { return url.match(/!1s([^!/?]+)/)?.[1] || url.match(/place\/[^/]+\/data=.*!1s([^!]+)/)?.[1]; }
function coordinates(url: string): { latitude?: number; longitude?: number } {
  const exact = url.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  const view = exact || url.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (!view) return {};
  const latitude = Number(view[1]);
  const longitude = Number(view[2]);
  return Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : {};
}

type Raw = { title: string; labels: string[]; website: string | null; category: string | null; body: string };

/**
 * Lê o painel do lugar numa única ida ao navegador. Antes eram dezenas de chamadas (uma por botão) e cada campo
 * ausente esperava o timeout da aba; e o locator("main") esperava sempre, porque o Maps não tem <main>.
 */
export async function extractVisibleBusinessData(page: Page, base: { segment: string; locality: string; region?: string | null; country: string; mapsUrl: string }): Promise<MapsLead | null> {
  const raw = await page.evaluate((): Raw => {
    const title = document.querySelector("h1")?.textContent?.trim() || "";
    const labels = Array.from(document.querySelectorAll("button[aria-label], a[aria-label]"), el => el.getAttribute("aria-label") || "").filter(Boolean).slice(0, 400);
    const site = document.querySelector('a[data-item-id="authority"], a[aria-label^="Site:" i], a[aria-label^="Website:" i], a[aria-label^="Sitio web:" i]') as HTMLAnchorElement | null;
    const category = document.querySelector('button[jsaction*="category"], [aria-label*="Categor" i]')?.textContent?.trim() || null;
    return { title, labels, website: site?.href || null, category, body: (document.body.innerText || "").slice(0, 12000) };
  }).catch(() => null);
  if (!raw?.title) return null;
  const pick = (patterns: RegExp[]) => { for (const p of patterns) { const hit = raw.labels.find(l => p.test(l)); if (hit) return clean(hit); } };
  const ratingMatch = raw.body.match(/(?:^|\n)([1-5][,.]\d)\s*(?:\n|\()/);
  const reviewsMatch = raw.body.match(/(\d[\d.,\u00a0]*)\s+(?:avaliações|reviews|opiniones|reseñas)/i);
  const mapsUrl = page.url().includes("/maps/place/") ? page.url() : base.mapsUrl;
  return {
    companyName: raw.title, segment: base.segment, locality: base.locality, region: base.region || undefined, country: base.country,
    phone: pick([/^Telefone:/i, /^Phone:/i, /^Teléfono:/i]), website: raw.website || undefined, address: pick([/^Endereço:/i, /^Address:/i, /^Dirección:/i]),
    rating: nota(ratingMatch?.[1]), reviewsCount: quantos(reviewsMatch?.[1]),
    externalSource: "google-maps-browser", externalId: externalId(mapsUrl) || externalId(base.mapsUrl), mapsUrl, ...coordinates(mapsUrl),
    category: raw.category || undefined, operational: !/Fechado permanentemente|Permanently closed|Cerrado (?:permanente|definitiva)mente/i.test(raw.body),
  };
}
