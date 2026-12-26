"use client";

import { tr } from "@/lib/i18n";
import { Archive, ArchiveRestore, MailOpen, MessageSquareDot, Pin, PinOff, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { marcarConversa } from "@/acoes/mensagens";
import { tentar } from "@/components/cliente";
import { MenuSolto, useMenu } from "@/components/menu-solto";

/** Uma linha da lista, com o menu de organizar (setinha, ou botão direito). */
export function LinhaConversa({ href, jid, nome, aberta, fixada, arquivada, naoLida, children }: { href: string; jid: string | null; nome: string; aberta: boolean; fixada: boolean; arquivada: boolean; naoLida: boolean; children: ReactNode }) {
  const menu = useMenu();
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const marcar = (m: Parameters<typeof marcarConversa>[1]) => iniciar(async () => {
    const r = await tentar(marcarConversa(jid!, m));
    setErro(r?.ok ? null : (r?.mensagem ?? tr("Não deu.")));
    router.refresh();
  });
  // Conversa aberta se marca como lida sozinha: primeiro sai dela, depois acende.
  const aoSair = useRef(false);
  const naoLer = () => {
    if (!aberta) return marcar({ naoLida: true });
    aoSair.current = true;
    router.push(href.replace(/[?&][na]=[^&]*/, ""));
  };
  useEffect(() => {
    if (aberta || !aoSair.current) return;
    aoSair.current = false;
    marcar({ naoLida: true });
  });
  return (
    <li className={`group relative ${ocupado ? "opacity-60" : ""}`} onContextMenu={(e) => { if (!jid) return; e.preventDefault(); menu.abrir(e.clientX, e.clientY); }}>
      <Link href={href} className={`flex items-center gap-3 px-3.5 transition-colors ${aberta ? "bg-[var(--wa-selecionado)]" : "hover:bg-[var(--wa-hover)]"}`}>{children}</Link>
      {jid && menu.botao(tr("Opções de {0}", nome), "wa-opcoes absolute bottom-2 right-3 bg-superficie text-tinta opacity-0 shadow-sm focus-visible:opacity-100 group-hover:opacity-100")}
      {erro && <p role="alert" className="px-4 pb-2 text-[13px] text-erro">{erro}</p>}
      {menu.em && (
        <MenuSolto
          rotulo={tr("Opções de {0}", nome)}
          {...menu.em}
          fechar={menu.fechar}
          itens={[
            !arquivada && { nome: fixada ? tr("Desafixar") : tr("Fixar no topo"), Icone: fixada ? PinOff : Pin, fazer: () => marcar({ fixada: !fixada }) },
            { nome: naoLida ? tr("Marcar como lida") : tr("Marcar como não lida"), Icone: naoLida ? MailOpen : MessageSquareDot, fazer: () => (naoLida ? router.push(href) : naoLer()) },
            { nome: arquivada ? tr("Desarquivar") : tr("Arquivar"), Icone: arquivada ? ArchiveRestore : Archive, fazer: () => marcar({ arquivada: !arquivada }) },
          ]}
        />
      )}
    </li>
  );
}

/** Busca por nome, número ou qualquer coisa que foi dita. */
export function BuscaConversas({ inicial, base }: { inicial: string; base: string }) {
  const [q, setQ] = useState(inicial);
  const router = useRouter();
  const foi = useRef(inicial);
  useEffect(() => {
    if (q.trim() === foi.current) return;
    const t = setTimeout(() => {
      foi.current = q.trim();
      const u = new URL(base, location.origin);
      if (q.trim()) u.searchParams.set("q", q.trim());
      router.replace(u.pathname + u.search, { scroll: false });
    }, 300);
    return () => clearTimeout(t);
  }, [q, base, router]);
  return (
    <label className="mx-2 mt-2 flex items-center gap-2 rounded-full bg-rebaixo px-3.5 py-2">
      <Search className="h-4 w-4 shrink-0 text-tinta-2" />
      <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Buscar")} aria-label={tr("Buscar nas conversas")} className="min-w-0 flex-1 bg-transparent text-[16px] outline-none sm:text-[15px]" />
      {q && <button type="button" onClick={() => setQ("")} aria-label={tr("Limpar busca")}><X className="h-4 w-4" /></button>}
    </label>
  );
}
