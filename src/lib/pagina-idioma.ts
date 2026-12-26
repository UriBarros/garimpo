import type { Idioma } from "@/lib/i18n";
import en from "@/lib/i18n/paginas.en.json";
import es from "@/lib/i18n/paginas.es.json";

/**
 * As páginas prontas (mistura, vitrine e modelos) nascem em português. Antes de mostrar para o cliente, cada texto da
 * página que está no dicionário sai na língua dele. Roda antes de `preencher`: o nome do negócio e o que você
 * escreveu do produto nunca passam por aqui, e página que você importou fica como está.
 */
const DICS: Partial<Record<Idioma, Record<string, string>>> = { en, es };

export function traduzirPagina(html: string, idioma: Idioma): string {
  const d = DICS[idioma];
  if (!d) return html;
  const um = (t: string) => {
    const limpo = t.replace(/\s+/g, " ").trim();
    const x = limpo && d[limpo];
    return x ? t.match(/^\s*/)![0] + x + t.match(/\s*$/)![0] : t;
  };
  return html
    .split(/(<(?:style|script)\b[\s\S]*?<\/(?:style|script)>)/i)
    .map((parte, i) =>
      i % 2
        ? parte
        : parte
            .replace(/>([^<>]+)</g, (_, t: string) => `>${um(t)}<`)
            .replace(/\b(alt|title|placeholder|aria-label|content)="([^"]+)"/g, (_, a: string, t: string) => `${a}="${um(t)}"`)
            // Mensagem que já vai escrita no botão do WhatsApp.
            .replace(/([?&](?:amp;)?text=)([^"&]+)/g, (tudo, antes: string, t: string) => {
              const claro = desfazer(t);
              return d[claro] ? antes + encodeURIComponent(d[claro]).replace(/%7B%7B(\w+)%7D%7D/g, "{{$1}}") : tudo;
            }),
    )
    .join("")
    .replace(/<html lang="pt-BR"/, `<html lang="${idioma}"`);
}
const desfazer = (t: string) => {
  try {
    return decodeURIComponent(t);
  } catch {
    return t;
  }
};
