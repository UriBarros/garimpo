"use client";

import { tr } from "@/lib/i18n";
import { X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Mascote } from "@/components/mascote";
import type { Novidade } from "@/lib/novidades";

const CHAVE = "garimpo:aviso-fechado";

/** Saiu versão nova: aparece em qualquer tela, sem recarregar. Fechou, só volta na próxima versão. */
export function AvisoAtualizacao() {
  const caminho = usePathname();
  const [nova, setNova] = useState<Novidade | null>(null);
  useEffect(() => {
    const ler = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/atualizacao", { cache: "no-store" });
        if (!r.ok) return;
        const { nova: n } = (await r.json()) as { nova: Novidade | null };
        let fechado: string | null = null;
        try {
          fechado = localStorage.getItem(CHAVE);
        } catch {
          /* sem armazenamento */
        }
        setNova(n && n.versao !== fechado ? n : null);
      } catch {
        /* sem internet: tenta na próxima */
      }
    };
    ler();
    const t = setInterval(ler, 10 * 60_000);
    return () => clearInterval(t);
  }, []);
  if (!nova || caminho === "/atualizacoes") return null;
  return (
    <aside className="av hachura h-ouro entra" role="status">
      <Mascote tamanho={42} ladrilho humor="happy" seguir={false} />
      <p>
        <strong>{tr("Saiu o Garimpo {0}", nova.versao)}</strong>
        <span>{tr(nova.titulo)}</span>
      </p>
      <Link href="/atualizacoes" className="btn btn-acao">
        {tr("Atualizar")}
      </Link>
      <button
        type="button"
        aria-label={tr("Fechar aviso")}
        onClick={() => {
          try {
            localStorage.setItem(CHAVE, nova.versao);
          } catch {
            /* sem armazenamento */
          }
          setNova(null);
        }}
      >
        <X size={18} aria-hidden />
      </button>
    </aside>
  );
}
