"use client";

import { local, tr } from "@/lib/i18n";
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Cabecalho } from "@/components/ui";
import type { Projeto, Ranking } from "@/lib/ranking";

const SITE = "https://mamaevireidev.com.br";
const pontos = (n: number) => `${n.toLocaleString(local())} ${n === 1 ? "ponto" : "pontos"}`;

function Logo({ p }: { p: Projeto }) {
  const [falhou, setFalhou] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element
  return p.logo && !falhou ? <img src={p.logo} alt="" loading="lazy" onError={() => setFalhou(true)} className="rk-logo" /> : <span className="rk-logo display">{p.nome.slice(0, 1).toUpperCase()}</span>;
}

/** Quanto falta para o ranking zerar. Só no navegador: a hora do servidor não vale aqui. */
function Relogio({ ate }: { ate: string }) {
  const [falta, setFalta] = useState<number | null>(null);
  useEffect(() => {
    const contar = () => setFalta(new Date(ate).getTime() - Date.now());
    contar();
    const t = setInterval(contar, 1000);
    return () => clearInterval(t);
  }, [ate]);
  if (falta === null || !Number.isFinite(falta) || falta <= 0) return <span className="rk-relogio" />;
  const s = Math.floor(falta / 1000);
  const partes = [
    [Math.floor(s / 86400), "d"],
    [Math.floor(s / 3600) % 24, "h"],
    [Math.floor(s / 60) % 60, "min"],
    [s % 60, "s"],
  ] as const;
  return (
    <span className="rk-relogio" role="timer" aria-label={tr("Tempo até o ranking zerar")}>
      {tr("Zera em")}
      {partes.map(([n, u]) => (
        <b key={u}>
          {String(n).padStart(2, "0")}
          <small>{u}</small>
        </b>
      ))}
    </span>
  );
}

function Variacao({ v }: { v: Projeto["variacao"] }) {
  if (v === "novo") return <span className="rk-var text-info">{tr("novo")}</span>;
  if (!v) return <span className="rk-var" />;
  return (
    <span className={`rk-var ${v > 0 ? "text-ok" : "text-erro"}`} aria-label={`${v > 0 ? tr("subiu") : tr("caiu")} ${Math.abs(v)}`}>
      {v > 0 ? <ArrowUp size={15} aria-hidden /> : <ArrowDown size={15} aria-hidden />}
      {Math.abs(v)}
    </span>
  );
}

/** O ranking do Mamãe Virei Dev com a cara do Garimpo: pódio de pedra e ouro, e a lista embaixo. */
export function RankingAoVivo({ inicial, pagina }: { inicial: Ranking | null; pagina: number }) {
  const [r, setR] = useState(inicial);
  useEffect(() => {
    const ler = async () => {
      if (document.hidden) return;
      try {
        const x = await fetch(`/api/ranking?pagina=${pagina}`, { cache: "no-store" });
        const novo = x.ok ? ((await x.json()) as Ranking | null) : null;
        if (novo) setR(novo);
      } catch {
        /* sem internet: fica com o que já tem */
      }
    };
    const t = setInterval(ler, 60_000);
    return () => clearInterval(t);
  }, [pagina]);

  return (
    <div className="mx-auto max-w-[1040px]">
      <Cabecalho
        titulo={tr("Quem achou ouro essa semana")}
        acoes={
          <>
            <a href={SITE} target="_blank" rel="noreferrer" className="btn btn-acao">
              <Plus size={17} aria-hidden />{" "}{tr("Colocar meu projeto")}
            </a>
            {r && <Relogio ate={r.fechaEm} />}
          </>
        }
      />
      {!r ? (
        <p className="caixa px-6 py-12 text-center text-[16px]">{tr("O ranking não respondeu agora. Tento de novo em um minuto.")}</p>
      ) : (
        <>
          {r.podio.length > 0 && (
            <ol className="rk-podio" aria-label={tr("Pódio da semana")}>
              {r.podio.map((p, i) => (
                <li key={p.link} className={`is-p${i + 1}`}>
                  <a href={p.link} target="_blank" rel="noreferrer" title={p.descricao}>
                    <Logo p={p} />
                    <strong>{p.nome}</strong>
                    <span>{pontos(p.pontos)}</span>
                  </a>
                  <i aria-hidden>{i + 1}</i>
                </li>
              ))}
            </ol>
          )}
          <ol className="rk-lista">
            {r.itens.map((p) => (
              <li key={p.link}>
                <a href={p.link} target="_blank" rel="noreferrer">
                  <b>{p.posicao}</b>
                  <Logo p={p} />
                  <span className="rk-nome">
                    <strong>{p.nome}</strong>
                    <small>{p.descricao}</small>
                  </span>
                  <Variacao v={p.variacao} />
                  <em>{pontos(p.pontos)}</em>
                </a>
              </li>
            ))}
          </ol>
          <nav className="rk-pe" aria-label={tr("Páginas do ranking")}>
            {r.pagina > 1 && (
              <Link href={`/ranking?pagina=${r.pagina - 1}`} className="btn btn-linha">
                <ChevronLeft size={16} aria-hidden />{" "}{tr("Voltar")}
              </Link>
            )}
            <span>
              {tr("{0} de {1}", r.pagina, r.paginas)}
            </span>
            {r.pagina < r.paginas && (
              <Link href={`/ranking?pagina=${r.pagina + 1}`} className="btn btn-linha">
                {tr("Mais projetos")}{" "}<ChevronRight size={16} aria-hidden />
              </Link>
            )}
          </nav>
          <a href={SITE} target="_blank" rel="noreferrer" className="rk-chama hachura h-ouro">
            <strong>{tr("Quer o seu projeto nos primeiros lugares?")}</strong>
            <span className="btn btn-acao btn-lg">
              {tr("Colocar no ranking")}{" "}<ArrowUpRight size={17} aria-hidden />
            </span>
          </a>
        </>
      )}
    </div>
  );
}
