"use client";

import { local, tr } from "@/lib/i18n";
import { ArrowUpRight, GitFork, RefreshCw, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Copiar } from "@/components/cliente";
import { Expansivel } from "@/components/gaveta";
import { LogoMarca } from "@/components/marcas";
import { Cabecalho } from "@/components/ui";
import type { Atualizacao, Estrelas } from "@/lib/comunidade";
import { NOVIDADE_ATUAL, NOVIDADES, type Novidade } from "@/lib/novidades";

const A_CADA = 60_000;
const COMANDO = "git pull && npm install && npm run setup && npm run tudo";

type Dados = { estrelas: Estrelas | null; atualizacao: Atualizacao; nova: Novidade | null };

function haQuanto(iso: string | null) {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return tr("agora");
  if (s < 3600) return tr("há {0} min", Math.round(s / 60));
  if (s < 86400) return tr("há {0} h", Math.round(s / 3600));
  const d = Math.round(s / 86400);
  return d === 1 ? tr("ontem") : tr("há {0} dias", d);
}

/** Número que anda até o valor novo, em vez de pular. */
function useContador(alvo: number) {
  const [v, setV] = useState(alvo);
  const atual = useRef(alvo);
  useEffect(() => {
    const de = atual.current;
    if (de === alvo) return;
    const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduzir) {
      atual.current = alvo;
      setV(alvo);
      return;
    }
    const t0 = performance.now();
    const dur = Math.min(1400, 300 + Math.abs(alvo - de) * 40);
    let raf = 0;
    const passo = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      const n = Math.round(de + (alvo - de) * (1 - Math.pow(1 - p, 3)));
      atual.current = n;
      setV(n);
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [alvo]);
  return v;
}

export function AtualizacoesAoVivo({ inicial }: { inicial: Dados }) {
  const [dados, setDados] = useState(inicial.estrelas);
  const [atualizacao, setAtualizacao] = useState(inicial.atualizacao);
  const [nova, setNova] = useState(inicial.nova);
  const [novas, setNovas] = useState(0);
  const [lendo, setLendo] = useState(false);
  // Começa do zero e sobe até o total: a primeira contagem já é "ao vivo".
  const [alvo, setAlvo] = useState(0);
  const contador = useContador(alvo);

  useEffect(() => {
    if (dados) setAlvo(dados.total);
  }, [dados]);

  useEffect(() => {
    try {
      localStorage.setItem("garimpo:novidade-vista", NOVIDADE_ATUAL);
      window.dispatchEvent(new Event("garimpo:novidade"));
    } catch {
      /* sem armazenamento */
    }
    let parado = false;
    const ler = async () => {
      if (document.hidden) return;
      setLendo(true);
      try {
        const r = await fetch("/api/comunidade", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as Dados;
        if (parado) return;
        setNova(j.nova);
        setAtualizacao(j.atualizacao);
        if (!j.estrelas) return;
        setDados((antes) => {
          if (antes && j.estrelas!.total > antes.total) setNovas((n) => n + j.estrelas!.total - antes.total);
          return j.estrelas;
        });
      } catch {
        /* sem internet: tenta na próxima */
      } finally {
        setLendo(false);
      }
    };
    const t = setInterval(ler, A_CADA);
    document.addEventListener("visibilitychange", ler);
    return () => {
      parado = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", ler);
    };
  }, []);

  return (
    <>
      <Cabecalho titulo={nova ? tr("Saiu o Garimpo {0}", nova.versao) : tr("Garimpo {0}", NOVIDADE_ATUAL)} />
      <div className="space-y-6">
      {nova ? (
        <section className="caixa hachura h-ouro p-6 sm:p-8">
          <h2 className="text-[24px]">{nova.titulo}</h2>
          <Itens itens={nova.itens} />
          <Comando />
        </section>
      ) : (
        !!atualizacao?.novos && (
          <section className="caixa hachura h-ouro p-6 sm:p-8">
            <h2 className="text-[24px]">
              {tr("{0} {1} no GitHub", atualizacao.novos, atualizacao.novos === 1 ? tr("ajuste novo") : tr("ajustes novos"))}
            </h2>
            <Itens itens={atualizacao.commits.map((c) => c.titulo)} />
            <Comando />
          </section>
        )
      )}

      {/* O que mudou */}
      <section id="novidades" className="scroll-mt-6 space-y-3">
        <article className="caixa p-6 sm:p-8">
          <p className="text-[14px] text-tinta-2">
            {tr("Versão {0} · {1}", NOVIDADES[0].versao, dataDe(NOVIDADES[0].data))}
          </p>
          <h2 className="mt-1 text-[24px]">{tr(NOVIDADES[0].titulo)}</h2>
          <Itens itens={NOVIDADES[0].itens} />
        </article>
        {NOVIDADES.slice(1).map((n) => (
          <Expansivel key={n.versao} icone="brilho" titulo={tr("Versão {0}: {1}", n.versao, tr(n.titulo))} acao={tr("Ver")}>
            <Itens itens={n.itens} />
          </Expansivel>
        ))}
      </section>

      {/* Quem fez, as estrelas ao vivo e as redes: tudo num quadro só */}
      <section className="qf caixa hachura" aria-labelledby="quem-fez">
        <div className="qf-eu">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="https://github.com/matheusmongarde.png?size=320" alt="" width={148} height={148} />
          <h2 id="quem-fez">
            <small>{tr("Quem fez")}</small>{" "}{tr("Matheus Mongarde")}
          </h2>
        </div>
        <div className="qf-estrelas">
          <p className="qf-vivo">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60 motion-reduce:hidden" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
            </span>
            {tr("ao vivo")}{" "}{lendo && <RefreshCw className="h-3 w-3 animate-spin" aria-hidden />}
          </p>
          {dados ? (
            <>
              <p className="qf-total" aria-live="polite" aria-label={tr("{0} estrelas", dados.total)}>
                <Star aria-hidden />
                {contador.toLocaleString(local())}
              </p>
              <p>
                {tr("estrelas no GitHub ·")}{" "}<GitFork className="inline h-4 w-4" aria-hidden />{" "}{tr("{0} forks", dados.forks.toLocaleString(local()))}
                {novas > 0 && <span className="entra ml-2 rounded-full bg-ok-suave px-2 py-0.5 font-semibold text-ok">{tr("+{0} agora", novas)}</span>}
              </p>
              <a href={dados.url} target="_blank" rel="noreferrer" className="btn btn-acao">
                <Star className="h-4 w-4" aria-hidden />{" "}{tr("Dar uma estrela")}
              </a>
            </>
          ) : (
            <p className="my-auto">{tr("O GitHub não respondeu. Tento de novo em alguns minutos.")}</p>
          )}
        </div>
        <ul>
          {REDES.map((r) => (
            <li key={r.id} className={`is-${r.id}`}>
              <a href={r.link} target="_blank" rel="noreferrer">
                {r.id === "cafe" ? <Cafe /> : <LogoMarca id={r.id} tamanho={52} />}
                <strong>{r.nome}</strong>
                <span>
                  {r.acao} <ArrowUpRight size={16} aria-hidden />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* Quem chegou por último */}
      {dados && dados.recentes.length > 0 && (
        <section className="caixa p-5 sm:p-6">
          <h2 className="text-[16px]">{tr("Quem chegou por último")}</h2>
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {dados.recentes.map((p, i) => (
              <li key={p.login}>
                <a href={`https://github.com/${p.login}`} target="_blank" rel="noreferrer" className={`flex items-center gap-2.5 rounded-[12px] border border-linha p-2 transition-colors hover:bg-rebaixo ${i === 0 && novas ? "entra border-[#e3ad35]/60" : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.avatar} alt="" width={32} height={32} loading="lazy" className="h-8 w-8 shrink-0 rounded-full bg-rebaixo" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium">{p.login}</span>
                    <span className="block text-[13px] text-tinta-2">{haQuanto(p.quando)}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
    </>
  );
}

const dataDe = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(local(), { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

function Itens({ itens }: { itens: string[] }) {
  return (
    <ul className="mt-4 grid gap-x-8 gap-y-2.5 text-[15px] leading-snug sm:grid-cols-2">
      {itens.map((t, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-[5px] h-2.5 w-2.5 shrink-0 rotate-45 rounded-[3px] bg-[#e3ad35]" aria-hidden />
          {tr(t)}
        </li>
      ))}
    </ul>
  );
}

function Comando() {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3 rounded-[18px] border border-linha bg-superficie p-3 pl-4">
      <code className="min-w-0 flex-1 basis-[260px] break-words font-mono text-[14px]">{COMANDO}</code>
      <Copiar texto={COMANDO} rotulo={tr("Copiar comando")} />
      <p className="w-full text-[14px] text-tinta-2">{tr("Pare o Garimpo, copie a pasta dados e rode no terminal, dentro da pasta dele.")}</p>
    </div>
  );
}

const REDES = [
  { id: "youtube", get nome() { return tr("Quer aprender como eu faço?"); }, get acao() { return tr("Ver no YouTube"); }, link: "https://www.youtube.com/@mongarde" },
  { id: "x", get nome() { return tr("Onde eu solto os projetos"); }, get acao() { return tr("Seguir @mongarde"); }, link: "https://x.com/intent/follow?screen_name=mongarde" },
  { id: "instagram", get nome() { return tr("Onde eu mostro os projetos e solto os spoilers"); }, get acao() { return tr("Seguir @mongarde_"); }, link: "https://instagram.com/mongarde_" },
  { id: "cafe", get nome() { return tr("Te ajudou? Me paga um cafezinho"); }, get acao() { return tr("Pagar um café"); }, link: "https://deidegraca.com.br" },
];

function Cafe() {
  return (
    <span className="qf-cafe" aria-hidden>
      <span className="cafe">
        <span className="cafe-vapor" />
        <span className="cafe-vapor" />
        <span className="cafe-vapor" />
        <span className="cafe-xicara">
          <span className="cafe-liquido" />
        </span>
        <span className="cafe-asa" />
        <span className="cafe-pires" />
      </span>
    </span>
  );
}
