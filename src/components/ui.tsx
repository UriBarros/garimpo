import { local, tr } from "@/lib/i18n";
import { User } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Icone, type NomeIcone } from "@/components/icones";

/** O topo de toda tela: título grande no meio, as abas do módulo e o que dá para fazer. */
export function Cabecalho({ titulo, abas, acoes, voltar }: { titulo: ReactNode; abas?: ReactNode; acoes?: ReactNode; voltar?: { href: string; texto: string } }) {
  return (
    <header className="topo">
      {voltar && (
        <Link href={voltar.href} className="topo-volta">
          <span aria-hidden>←</span> {voltar.texto}
        </Link>
      )}
      <h2>{titulo}</h2>
      {abas}
      {acoes && <div className="topo-acoes">{acoes}</div>}
    </header>
  );
}

export type Aba = { href: string; nome: string; conta?: number };

/** As partes de um módulo. Cada aba é uma tela com endereço próprio. */
export function Abas({ itens, atual, rotulo }: { itens: readonly Aba[]; atual: string; rotulo: string }) {
  return (
    <nav aria-label={rotulo} className="abas">
      {itens.map((a) => (
        <Link key={a.href} href={a.href} scroll={false} aria-current={a.href === atual ? "page" : undefined}>
          {a.nome}
          {!!a.conta && <b>{a.conta}</b>}
        </Link>
      ))}
    </nav>
  );
}

export function Caixa({ titulo, children, corpo = "p-4 sm:p-5" }: { titulo?: ReactNode; children: ReactNode; corpo?: string }) {
  return (
    <section className="caixa">
      {titulo && (
        <header className="border-b border-linha px-4 py-3.5 sm:px-5">
          <h2 className="text-[18px]">{titulo}</h2>
        </header>
      )}
      <div className={corpo}>{children}</div>
    </section>
  );
}

export function Vazio({ titulo, acao, icone = "brilho" }: { titulo: string; acao?: ReactNode; icone?: NomeIcone }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[28px] border border-dashed border-linha-forte bg-[var(--vidro-2)] px-6 py-12 text-center">
      <span className="icone-chip mb-2">
        <Icone nome={icone} className="h-5 w-5" />
      </span>
      <p className="display text-[20px]">{titulo}</p>
      {acao && <div className="mt-3">{acao}</div>}
    </div>
  );
}

export function Campo({ rotulo, dica, children }: { rotulo: ReactNode; dica?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-tinta-2">{rotulo}</span>
      {children}
      {dica && <span className="mt-1 block text-[13px] text-tinta-3">{dica}</span>}
    </label>
  );
}

/** Os números da tela numa faixa só. Com href, o número leva para onde ele nasce. */
export function Faixa({ itens }: { itens: { nome: string; valor: ReactNode; href?: string }[] }) {
  return (
    <div className="faixa hachura">
      {itens.map((n) => {
        const miolo = (
          <>
            <span>{n.nome}</span>
            <strong>{n.valor}</strong>
          </>
        );
        return n.href ? (
          <Link key={n.nome} href={n.href}>
            {miolo}
          </Link>
        ) : (
          <div key={n.nome}>{miolo}</div>
        );
      })}
    </div>
  );
}

const CORES_ETAPA: Record<string, string> = {
  ENCONTRADO: "",
  PREVIA_PRONTA: "selo-info",
  CONTATADO: "selo-alerta",
  RESPONDEU: "selo-acao",
  FECHADO: "selo-ok",
  DESCARTADO: "selo-erro",
};
export function SeloEtapa({ etapa, nome }: { etapa: string; nome: string }) {
  return <span className={`selo ${CORES_ETAPA[etapa] ?? ""}`}>{nome}</span>;
}

export function quando(d: Date | string | null | undefined) {
  if (!d) return "—";
  const data = typeof d === "string" ? new Date(d) : d;
  const s = (Date.now() - data.getTime()) / 1000;
  if (s < 60) return "agora";
  if (s < 3600) return tr("há {0} min", Math.floor(s / 60));
  if (s < 86400) return tr("há {0} h", Math.floor(s / 3600));
  if (s < 86400 * 7) return tr("há {0} d", Math.floor(s / 86400));
  return data.toLocaleDateString(local(), { day: "2-digit", month: "short" });
}

export function dataHora(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleString(local(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Iniciais num quadrado colorido pelo nome (sempre a mesma cor para o mesmo negócio). */
const TONS = ["#3e63dd", "#475467", "#6e56cf", "#0e7490", "#b4235a", "#a15c07", "#5b6b85", "#4f6b8a"];
export function Avatar({ nome, tamanho = 40, foto }: { nome: string; tamanho?: number; foto?: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (foto) return <img src={foto} alt="" width={tamanho} height={tamanho} loading="lazy" className="shrink-0 object-cover" style={{ width: tamanho, height: tamanho, borderRadius: tamanho * 0.3 }} />;
  let h = 0;
  for (const c of nome) h = (h * 31 + c.charCodeAt(0)) | 0;
  const cor = TONS[Math.abs(h) % TONS.length];
  const ini = nome
    .split(/\s+/)
    .filter((p) => p.length > 2 || /^[A-ZÀ-Ú]/.test(p))
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || nome.slice(0, 2).toUpperCase();
  return (
    <span
      aria-hidden
      className="display grid shrink-0 place-items-center font-semibold text-white"
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho * 0.3, background: cor, fontSize: tamanho * 0.36, letterSpacing: "-0.02em" }}
    >
      {/\p{L}/u.test(nome) ? ini : <User style={{ width: tamanho * 0.5, height: tamanho * 0.5 }} />}
    </span>
  );
}
