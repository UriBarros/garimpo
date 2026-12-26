"use client";

import { ArrowRight, Check } from "lucide-react";
import { Fragment, useEffect, useState, useTransition, type CSSProperties, type ReactNode } from "react";

import { escolherIdioma, escolherPais, seguiNoX, vistoNovidades } from "@/acoes/regiao";
import { Icone, type NomeIcone } from "@/components/icones";
import { LogoMarca } from "@/components/marcas";
import { Mascote } from "@/components/mascote";
import { CampoPais, TrocaIdioma } from "@/components/regiao";
import { dadosDoPais, ehPais, IDIOMAS, regiao, simboloMoeda, TODOS_PAISES, tr } from "@/lib/i18n";

const SEGUIR = "https://x.com/intent/follow?screen_name=mongarde";
const SAUDACOES = ["Olá", "Hello", "Hola", "Bonjour", "Hallo", "Ciao", "こんにちは", "Привет", "안녕하세요", "Merhaba", "你好", "مرحبا"];

/** A trilha: a bateia anda até o passo de agora. */
export function Trilha({ passos, atual }: { passos: string[]; atual: number }) {
  const pc = (i: number) => (passos.length > 1 ? (i / (passos.length - 1)) * 100 : 0);
  return (
    <ol className="co-trilha" style={{ "--ate": `${pc(atual)}%`, "--de": `${pc(Math.max(0, atual - 1))}%`, "--cheio": pc(atual) / 100, "--antes": pc(Math.max(0, atual - 1)) / 100 } as CSSProperties} aria-label={tr("Passos")}>
      {passos.map((p, i) => (
        <li key={p} className={i < atual ? "is-feito" : ""} style={{ left: `${pc(i)}%` }} aria-current={i === atual ? "step" : undefined}>
          <span className="sr-only">{p}</span>
        </li>
      ))}
      <span key={`veio${atual}`} className="co-veio" aria-hidden />
      <span key={atual} className="co-anda" aria-hidden>
        <span>
          <Mascote tamanho={54} seguir={false} estado="working" />
        </span>
      </span>
    </ol>
  );
}

/** Título que sobe palavra por palavra. */
export function Titulo({ children }: { children: string }) {
  return (
    <h1 className="co-titulo">
      {children.split(" ").map((p, i) => (
        <Fragment key={`${p}${i}`}>
          {i > 0 && " "}
          <span>
            <span style={{ "--i": i } as CSSProperties}>{p}</span>
          </span>
        </Fragment>
      ))}
    </h1>
  );
}

const PEPITAS = Array.from({ length: 26 }, (_, i) => i);
/** Ouro voando: estoura de um ponto ou chove na tela inteira. */
export function Ouro({ chuva = false }: { chuva?: boolean }) {
  return (
    <span className={chuva ? "co-chuva" : "co-estouro"} aria-hidden>
      {PEPITAS.map((i) => (
        <i
          key={i}
          style={
            (chuva
              ? { left: `${(i * 37 + 4) % 100}%`, "--g": `${(i * 83) % 540 - 270}deg`, "--t": `${10 + ((i * 7) % 14)}px`, animationDelay: `${(i * 131) % 900}ms` }
              : { "--a": `${(i * 360) / 26}deg`, "--d": `${90 + ((i * 53) % 110)}px`, "--g": `${(i * 97) % 540 - 270}deg`, "--t": `${7 + ((i * 5) % 9)}px` }) as unknown as CSSProperties
          }
        />
      ))}
    </span>
  );
}

/** De onde é este navegador: pelo relógio e, se ele não disser, pela região do idioma. */
function daqui() {
  const fuso = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const regiaoDoIdioma = navigator.language.split("-").at(-1)?.toUpperCase();
  const pais = TODOS_PAISES.find((p) => dadosDoPais(p).fuso === fuso) ?? (ehPais(regiaoDoIdioma) ? regiaoDoIdioma : undefined);
  return { fuso, pais };
}

/** "Hello" em várias línguas e a escolha do idioma. */
export function Ola({ depois }: { depois?: () => void }) {
  const [i, setI] = useState(0);
  const [indo, ir] = useTransition();
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % SAUDACOES.length), 2200);
    return () => clearInterval(t);
  }, []);
  const escolher = (id: string) =>
    ir(async () => {
      const mudou = id !== regiao().idioma;
      await escolherIdioma(id, daqui());
      if (depois && !mudou) return depois();
      if (depois) sessionStorage.setItem("garimpo:quadro", "pais");
      window.location.assign(depois ? window.location.href : "/instalar");
    });
  return (
    <div className="co-passo co-ola" data-indo={indo || undefined}>
      <h1 aria-label={SAUDACOES[0]}>
        <span key={i} lang={SAUDACOES[i] === "مرحبا" ? "ar" : undefined} aria-hidden>
          {SAUDACOES[i]}
        </span>
      </h1>
      <div className="co-linguas" role="group" aria-label="Idioma · Language">
        {IDIOMAS.map((x) => (
          <button key={x.id} type="button" lang={x.id} disabled={indo} onClick={() => escolher(x.id)}>
            <b>{x.nome}</b>
            <ArrowRight size={20} aria-hidden />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Não tem como pular: o botão de continuar só acorda depois do clique em seguir. */
export function Seguir({ jaSeguiu, aoContinuar }: { jaSeguiu: boolean; aoContinuar?: () => void }) {
  const [abriu, setAbriu] = useState(jaSeguiu);
  const [indo, ir] = useTransition();
  return (
    <div className="co-passo" data-indo={indo || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="co-foto" src="https://github.com/matheusmongarde.png?size=320" alt="" width={148} height={148} />
      <Titulo>{tr("Me segue no X para abrir o garimpo")}</Titulo>
      <p>{tr("É lá que eu solto os projetos.")}</p>
      <a href={SEGUIR} target="_blank" rel="noopener noreferrer" className={`co-x ${abriu ? "is-aberto" : ""}`} onClick={() => setAbriu(true)} onAuxClick={() => setAbriu(true)}>
        <LogoMarca id="x" tamanho={34} />
        {abriu ? tr("Abrir o X de novo") : tr("Seguir @mongarde")}
        {abriu && !jaSeguiu && <Ouro />}
      </a>
      <button
        type="button"
        className={`btn btn-acao btn-lg co-segue ${abriu && !jaSeguiu ? "is-acordou" : ""}`}
        disabled={!abriu || indo}
        onClick={() =>
          ir(async () => {
            await seguiNoX();
            if (aoContinuar) aoContinuar();
            else window.location.assign("/instalar");
          })
        }
      >
        {abriu ? tr("Valeu! Continuar") : tr("Continuar")}
      </button>
      <small>{tr("O X abre numa aba nova. O Garimpo não confere o follow: fica na sua mão.")}</small>
    </div>
  );
}

export function EscolherPais({ primeira = false, aoContinuar }: { primeira?: boolean; aoContinuar?: () => void }) {
  const [pais, setPais] = useState(regiao().pais);
  const [indo, ir] = useTransition();
  return (
    <div className="co-passo" data-indo={indo || undefined}>
      <Titulo>{tr("Onde você vai garimpar?")}</Titulo>
      <CampoPais valor={pais} aoMudar={setPais} className="campo co-pais" />
      {primeira && <p key={pais}>{tr("Você cobra em {0}. Dá para mudar em cada produto.", `${dadosDoPais(pais).moeda} (${simboloMoeda(dadosDoPais(pais).moeda)})`)}</p>}
      <button
        type="button"
        className="btn btn-acao btn-lg co-segue"
        disabled={indo}
        onClick={() =>
          ir(async () => {
            const mudou = pais !== regiao().pais;
            await escolherPais(pais, primeira);
            if (!aoContinuar) return window.location.assign("/instalar/venda");
            if (!mudou) return aoContinuar();
            sessionStorage.setItem("garimpo:quadro", "novo");
            window.location.reload();
          })
        }
      >
        {tr("Continuar")}
      </button>
    </div>
  );
}

const ORDEM = ["seguir", "idioma", "pais", "novo", "vende"] as const;
type Etapa = (typeof ORDEM)[number];

/** Quem já tinha conta: uma vez por versão, antes do painel. Sem fechar e sem pular o X. */
export function QuadroVersao({ versao, titulo, destaques, jaSeguiu, produto }: { versao: string; titulo: string; destaques: { icone: string; texto: string }[]; jaSeguiu: boolean; produto: { nome: string; preco: string } | null }) {
  const [etapa, setEtapa] = useState<Etapa>("seguir");
  // Trocar de idioma ou de país recarrega a página: volta no passo em que estava. O do X vale de novo se não ficou gravado.
  useEffect(() => {
    const e = sessionStorage.getItem("garimpo:quadro") as Etapa | null;
    if (jaSeguiu && e && ORDEM.includes(e)) setEtapa(e);
  }, [jaSeguiu]);
  const [indo, ir] = useTransition();
  const [saindo, setSaindo] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  // A tela de agora sai antes de a próxima entrar.
  const irPara = (e: Etapa) => {
    sessionStorage.setItem("garimpo:quadro", e);
    setSaindo(true);
    setTimeout(() => {
      setSaindo(false);
      setEtapa(e);
      window.scrollTo(0, 0);
    }, 200);
  };
  const fechar = (para: string) =>
    ir(async () => {
      if (!(await vistoNovidades()).ok) return irPara("seguir");
      sessionStorage.removeItem("garimpo:quadro");
      setAbrindo(true);
      setTimeout(() => window.location.assign(para), window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1300);
    });
  const nomes: Record<Etapa, string> = { seguir: tr("Seguir no X"), idioma: tr("Idioma"), pais: tr("País"), novo: tr("O que mudou"), vende: tr("O que você vende") };
  return (
    <MolduraComeco saindo={saindo} semIdioma={etapa === "idioma"} trilha={<Trilha passos={ORDEM.map((e) => nomes[e])} atual={ORDEM.indexOf(etapa)} />}>
      {abrindo && <Ouro chuva />}
      {etapa === "seguir" && <Seguir jaSeguiu={jaSeguiu} aoContinuar={() => irPara("idioma")} />}
      {etapa === "idioma" && <Ola depois={() => irPara("pais")} />}
      {etapa === "pais" && <EscolherPais aoContinuar={() => irPara("novo")} />}
      {etapa === "novo" && (
        <div className="co-passo is-largo">
          <Titulo>{tr("Garimpo {0}: {1}", versao, titulo)}</Titulo>
          <ul className="co-novo">
            {destaques.map((d, i) => (
              <li key={d.texto} className="hachura" data-icone={d.icone} style={{ "--i": i } as CSSProperties}>
                <Icone nome={d.icone as NomeIcone} className="h-7 w-7" />
                <strong>{d.texto}</strong>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-acao btn-lg co-segue" onClick={() => irPara("vende")}>
            {tr("Continuar")}
          </button>
        </div>
      )}
      {etapa === "vende" && (
        <div className="co-passo">
          <Titulo>{produto ? tr("Você ainda vende isto?") : tr("Falta dizer o que você vende")}</Titulo>
          {produto && (
            <p className="co-produto hachura">
              <strong>{produto.nome}</strong>
              {produto.preco && <span className="num">{produto.preco}</span>}
            </p>
          )}
          <div className="co-botoes">
            {produto && (
              <button type="button" disabled={indo || abrindo} className="btn btn-acao btn-lg" onClick={() => fechar("/")}>
                <Check size={18} aria-hidden /> {tr("Isso mesmo, abrir o painel")}
              </button>
            )}
            <button type="button" disabled={indo || abrindo} className={`btn btn-lg ${produto ? "btn-linha" : "btn-acao"}`} onClick={() => fechar("/produtos")}>
              {produto ? tr("Mudou, quero trocar") : tr("Cadastrar o que eu vendo")}
            </button>
            {!produto && (
              <button type="button" disabled={indo || abrindo} className="btn btn-lg btn-linha" onClick={() => fechar("/")}>
                {tr("Abrir o painel")}
              </button>
            )}
          </div>
        </div>
      )}
    </MolduraComeco>
  );
}

/** O topo com a trilha e o idioma, e o passo no meio da tela. */
export function MolduraComeco({ trilha, sair, semIdioma = false, saindo = false, children }: { trilha?: ReactNode; sair?: ReactNode; semIdioma?: boolean; saindo?: boolean; children: ReactNode }) {
  return (
    <main className="co">
      <header>
        {semIdioma ? <span /> : <TrocaIdioma />}
        {trilha}
        <div>{sair}</div>
      </header>
      <section data-saindo={saindo || undefined}>{children}</section>
      <span className="co-poeira" aria-hidden>
        {PEPITAS.slice(0, 14).map((i) => (
          <i key={i} style={{ left: `${(i * 41 + 6) % 100}%`, "--t": `${4 + (i % 4) * 2}px`, "--v": `${7 + ((i * 3) % 6)}s`, animationDelay: `-${(i * 17) % 12}s` } as CSSProperties} />
        ))}
      </span>
    </main>
  );
}
