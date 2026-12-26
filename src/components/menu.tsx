"use client";

import { tr } from "@/lib/i18n";
import { ChevronDown, Gem, LogOut, Pin, PinOff, Plug } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { Icone, type NomeIcone } from "@/components/icones";
import { Mascote } from "@/components/mascote";

export type ItemMenu = { href: string; nome: string; conta?: number; icone: NomeIcone; /** Outras telas do mesmo item (as abas dele). */ tambem?: string[] };
export type ModuloMenu = { nome: string; icone: NomeIcone; itens: ItemMenu[] };
export type StatusConexoes = { checkout: boolean; whatsapp: boolean; rastro: boolean; email: boolean };

type Dados = {
  nomeSistema: string;
  usuario: string;
  email: string;
  inicio: ItemMenu[];
  /** Nome do produto em foco. */
  foco: string | null;
  modulos: ModuloMenu[];
  /** Itens soltos da última camada. */
  fim: ItemMenu[];
  conexoes: StatusConexoes;
  sair: () => Promise<void>;
};

/**
 * O menu é um corte do terreno: o céu em cima, uma camada de terra por módulo e a rocha embaixo.
 * A bateia anda no trilho até a tela aberta. Preso, fica aberto ao lado da tela; solto, vira uma faixa de
 * ícones que abre por cima quando o mouse passa. Quem decide a largura é o
 * data-menu do <html> (aplicado antes de pintar), então nada pisca ao carregar.
 */
export function Menu(dados: Dados) {
  const caminho = usePathname();
  const [gaveta, setGaveta] = useState(false);
  const [solto, setSolto] = useState(false);
  const [sobre, setSobre] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Clicou num item com o menu solto: ele sai da frente até o mouse sair e voltar. */
  const travado = useRef(false);

  useEffect(() => setSolto(document.documentElement.dataset.menu === "recolhido"), []);
  useEffect(() => setGaveta(false), [caminho]);
  useEffect(() => {
    document.body.style.overflow = gaveta ? "hidden" : "";
  }, [gaveta]);
  useEffect(() => () => clearTimeout(espera.current), []);

  const alternar = useCallback(() => {
    const novo = document.documentElement.dataset.menu !== "recolhido";
    document.documentElement.dataset.menu = novo ? "recolhido" : "aberto";
    setSolto(novo);
    setSobre(false);
    try {
      localStorage.setItem("garimpo:menu", novo ? "recolhido" : "aberto");
    } catch {
      /* sem armazenamento */
    }
  }, []);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        alternar();
      }
      if (e.key === "Escape") setGaveta(false);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [alternar]);

  const marcar = (v: boolean, ms: number) => {
    clearTimeout(espera.current);
    espera.current = setTimeout(() => setSobre(v), ms);
  };

  return (
    <>
      <aside
        className={`mn ${sobre ? "is-sobre" : ""}`}
        aria-label={tr("Menu")}
        onPointerEnter={(e) => solto && e.pointerType !== "touch" && !travado.current && marcar(true, 90)}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          travado.current = false;
          marcar(false, 220);
        }}
        onFocus={(e) => solto && (e.target as HTMLElement).matches(":focus-visible") && marcar(true, 0)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && !e.currentTarget.matches(":hover") && marcar(false, 80)}
      >
        <Miolo
          {...dados}
          caminho={caminho}
          solto={solto}
          alternar={alternar}
          abrir={() => solto && setSobre(true)}
          escolheu={() => {
            if (!solto) return;
            travado.current = true;
            marcar(false, 0);
          }}
        />
      </aside>

      <div className="sticky top-0 z-30 flex h-14 items-center justify-between bg-superficie/95 px-4 lg:hidden">
        <span className="flex items-center gap-2.5">
          <Mascote tamanho={30} ladrilho seguir={false} />
          <span className="display text-[18px] tracking-[-0.035em]">{dados.nomeSistema}</span>
        </span>
        <button className="btn btn-linha btn-sm" onClick={() => setGaveta(true)} aria-expanded={gaveta} aria-controls="menu-movel">
          {tr("Menu")}
        </button>
      </div>
      {gaveta && (
        <div className="fixed inset-0 z-40 lg:hidden" id="menu-movel">
          <button className="fundo-entra absolute inset-0 bg-black/40" aria-label={tr("Fechar menu")} onClick={() => setGaveta(false)} />
          <aside className="mn mn-gaveta gaveta-esquerda" aria-label={tr("Menu")}>
            <Miolo {...dados} caminho={caminho} escolheu={() => setGaveta(false)} />
          </aside>
        </div>
      )}
    </>
  );
}

function Miolo({ nomeSistema, usuario, email, inicio, foco, modulos, fim, conexoes, sair, caminho, solto = false, alternar, abrir, escolheu }: Dados & { caminho: string; solto?: boolean; alternar?: () => void; abrir?: () => void; escolheu: () => void }) {
  const dentro = (href: string) => (href === "/" ? caminho === "/" : caminho === href || caminho.startsWith(`${href}/`));
  const ativo = (i: ItemMenu) => [i.href, ...(i.tambem ?? [])].some(dentro);
  const doAtivo = modulos.find((m) => m.itens.some((i) => ativo(i)));
  const [aberto, setAberto] = useState(doAtivo?.nome ?? modulos[0]?.nome ?? "");
  useEffect(() => {
    if (doAtivo) setAberto(doAtivo.nome);
  }, [doAtivo?.nome]); // eslint-disable-line react-hooks/exhaustive-deps
  const ligadas = Object.values(conexoes).filter(Boolean).length;

  return (
    <nav className="mn-in" aria-label={tr("Seções")}>
      <div className="mn-marca">
        <Mascote tamanho={40} ladrilho />
        <span className="mn-nome display">{nomeSistema}</span>
        {alternar && (
          <button type="button" className="mn-bot mn-nome" onClick={alternar} aria-pressed={!solto} aria-label={solto ? tr("Deixar o menu sempre aberto") : tr("Encolher o menu")} title={`${solto ? tr("Deixar sempre aberto") : tr("Encolher")} (⌘B)`}>
            {solto ? <Pin size={16} aria-hidden /> : <PinOff size={16} aria-hidden />}
          </button>
        )}
      </div>
      <Link href="/produtos" className="mn-foco" onClick={escolheu} title={foco ?? tr("Cadastrar o que você vende")}>
        <i>
          <Gem size={18} strokeWidth={1.7} aria-hidden />
        </i>
        <span className="mn-nome">
          <small>{foco ? tr("Vendendo") : tr("Comece aqui")}</small>
          <strong>{foco ?? tr("O que você vende?")}</strong>
        </span>
      </Link>

      <div className="mn-rola">
        <div className="mn-arvore">
          <div className="mn-ceu">
            {inicio.map((i) => (
              <Aba key={i.href} item={i} ativo={ativo(i)} escolheu={escolheu} />
            ))}
          </div>
          {modulos.map((m, camada) => {
            const on = aberto === m.nome;
            const pend = m.itens.reduce((n, i) => n + (i.conta ?? 0), 0);
            return (
              <div key={m.nome} className={`mn-modulo is-c${camada + 1} ${m === doAtivo ? "is-aqui" : ""}`}>
                <svg className="mn-onda" viewBox="0 0 252 12" preserveAspectRatio="none" aria-hidden>
                  <path d={ONDAS[camada % ONDAS.length]} />
                </svg>
                <button
                  type="button"
                  className="mn-aba is-mod"
                  aria-expanded={on}
                  onClick={() => {
                    abrir?.();
                    setAberto(on && !solto ? "" : m.nome);
                  }}
                >
                  <i>
                    <Icone nome={m.icone} className="h-[18px] w-[18px]" strokeWidth={1.7} />
                    {!!pend && !on && <em aria-hidden />}
                  </i>
                  <span className="mn-nome">{m.nome}</span>
                  {!!pend && !on && <b>{pend > 99 ? "99+" : pend}</b>}
                  <ChevronDown className="mn-seta" size={15} aria-hidden />
                </button>
                <div className={`mn-ramo ${on ? "is-on" : ""}`} inert={!on}>
                  <div>
                    <div className="mn-ramo-in">
                      {m.itens.map((i) => (
                        <div key={i.href} className="mn-filho">
                          <Aba item={i} ativo={ativo(i)} escolheu={escolheu} />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          <div className="mn-modulo is-c6">
            <svg className="mn-onda" viewBox="0 0 252 12" preserveAspectRatio="none" aria-hidden>
              <path d={ONDAS[2]} />
            </svg>
            {fim.map((i) => (
              <Aba key={i.href} item={i} ativo={ativo(i)} escolheu={escolheu} />
            ))}
          </div>
          <span className="mn-trilho" aria-hidden />
          <Bateia chave={`${caminho}|${aberto}`} />
        </div>
      </div>

      <div className="mn-rocha">
      <svg className="mn-onda" viewBox="0 0 252 12" preserveAspectRatio="none" aria-hidden>
        <path d={ONDAS[1]} />
      </svg>
      <Link href="/conexoes" className="mn-conex" onClick={escolheu} title={tr("{0} de 4 conexões ligadas", ligadas)}>
        <i>
          <Plug size={17} strokeWidth={1.7} aria-hidden />
        </i>
        <span className="mn-nome">{tr("Conexões")}</span>
        <span className="mn-nome mn-luzes" aria-label={tr("{0} de 4 ligadas", ligadas)}>
          {(["checkout", "whatsapp", "rastro", "email"] as const).map((c) => (
            <s key={c} className={conexoes[c] ? "is-on" : ""} title={`${{ checkout: tr("Checkout"), whatsapp: "WhatsApp", rastro: "Rastro", email: tr("E-mail") }[c]}: ${conexoes[c] ? tr("ligado") : tr("desligado")}`} />
          ))}
        </span>
      </Link>
      <div className="mn-eu">
        <span className="mn-rosto display">{usuario.slice(0, 1).toUpperCase()}</span>
        <span className="mn-nome">
          <strong>{usuario}</strong>
          <small>{email}</small>
        </span>
        <form action={sair} className="mn-nome">
          <button className="mn-bot" aria-label={tr("Sair")} title={tr("Sair")}>
            <LogOut size={16} aria-hidden />
          </button>
        </form>
      </div>
      </div>
    </nav>
  );
}

function Aba({ item, ativo, escolheu }: { item: ItemMenu; ativo: boolean; escolheu: () => void }) {
  return (
    <Link href={item.href} className="mn-aba" aria-current={ativo ? "page" : undefined} onClick={escolheu}>
      <i>
        <Icone nome={item.icone} className="h-[18px] w-[18px]" strokeWidth={1.7} />
        {!!item.conta && <em aria-hidden />}
      </i>
      <span className="mn-nome">{item.nome}</span>
      {!!item.conta && <b>{item.conta > 99 ? "99+" : item.conta}</b>}
    </Link>
  );
}

/** Topo de cada camada: a terra nunca é reta. */
const ONDAS = ["M0 12V6c40-6 80-4 126 0s86 5 126-1v7Z", "M0 12V4c36 5 74 6 110 2s92-6 142 2v4Z", "M0 12V8c52-8 96-6 140-2s76 4 112-2v8Z"];

/** A bateia pousa no item aberto e pula de um para o outro. */
function Bateia({ chave }: { chave: string }) {
  const el = useRef<HTMLSpanElement>(null);
  const pulo = useRef<HTMLSpanElement>(null);
  const antes = useRef<number | null>(null);
  useLayoutEffect(() => {
    // Pelo pai, e não por ref: no primeiro efeito a ref dele ainda está vazia.
    const eu = el.current;
    const base = eu?.parentElement;
    if (!base || !eu) return;
    const pousar = () => {
      const a = base.querySelector<HTMLElement>('.mn-aba[aria-current="page"]');
      const ramo = a?.closest(".mn-ramo");
      // Módulo fechado: ela espera no cabeçalho dele.
      const alvo = a && ramo && !ramo.classList.contains("is-on") ? a.closest(".mn-modulo")?.querySelector<HTMLElement>(".is-mod") : a;
      if (!alvo) {
        eu.style.opacity = "0";
        return;
      }
      const y = Math.round(alvo.getBoundingClientRect().top - base.getBoundingClientRect().top);
      eu.style.opacity = "1";
      eu.style.translate = `0 ${y}px`;
      if (antes.current !== null && Math.abs(antes.current - y) > 20 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        pulo.current?.animate([{ transform: "none" }, { transform: "translate(7px,-16px) rotate(14deg)", offset: 0.45 }, { transform: "translate(0,2px) scale(1.12,.86)", offset: 0.85 }, { transform: "none" }], { duration: 460, easing: "cubic-bezier(.3,.7,.3,1)" });
      }
      antes.current = y;
    };
    pousar();
    // Os ramos abrem em 300 ms: ela acompanha a altura até o fim.
    const obs = new ResizeObserver(pousar);
    obs.observe(base);
    base.querySelector('.mn-aba[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
    return () => obs.disconnect();
  }, [chave]);
  return (
    <span ref={el} className="mn-bateia" aria-hidden>
      <span ref={pulo}>
        <Mascote tamanho={28} ladrilho seguir={false} humor="happy" />
      </span>
    </span>
  );
}

/** Marca estática (aba, página de pagamento): o mascote no quadrado grafite. */
export function Marca({ tamanho = 22 }: { tamanho?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/simbolo.svg" width={tamanho} height={tamanho} alt="" aria-hidden className="shrink-0" />;
}
