import { tr } from "@/lib/i18n";
import type { Metadata, Viewport } from "next";

import { carregarRegiao, versaoDoDicionario } from "@/lib/regiao";

import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  await carregarRegiao();
  return { title: { default: "Garimpo", template: "%s · Garimpo" }, description: tr("Prospecção do começo ao fim: acha o negócio, gera a prévia, conversa e cobra."), robots: { index: false, follow: false } };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0f12" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const r = await carregarRegiao();
  return (
    <html lang={r.idioma} data-pais={r.pais} data-moeda={r.moeda} data-fuso={r.fuso} data-dic={versaoDoDicionario(r.idioma)} suppressHydrationWarning>
      <head>
        {/* Tema e menu recolhido aplicados antes da primeira pintura (sem piscar). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("garimpo:tema");if(t)document.documentElement.dataset.tema=t;var m=localStorage.getItem("garimpo:menu");if(m)document.documentElement.dataset.menu=m}catch(e){}`,
          }}
        />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
