"use client";

import { MapPin } from "lucide-react";
import { paisAtual, tr } from "@/lib/i18n";
import { useEffect, useId, useMemo, useRef, useState } from "react";

type Cidade = [nome: string, regiao: string, lat?: number, lng?: number, populacao?: number, outros?: string];
const cache = new Map<string, Promise<Cidade[]>>();
const carregar = (pais: string) => {
  const p = cache.get(pais) ?? fetch(`/cidades/${pais}.json`).then((r) => r.json() as Promise<Cidade[]>).catch(() => (cache.delete(pais), []));
  cache.set(pais, p);
  return p;
};
const escrito = ([nome, regiao]: Cidade) => (regiao && regiao !== nome ? `${nome}, ${regiao}` : nome);
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Cidades do país em que você está procurando, das maiores para as menores: filtra enquanto digita, setas + Enter escolhem. Texto livre também vale. */
export function CampoCidade({
  name = "cidade",
  valor,
  aoMudar,
  className = "campo",
  placeholder,
  pais = paisAtual(),
  required,
  semIcone = false,
}: {
  name?: string;
  valor?: string;
  aoMudar?: (v: string) => void;
  className?: string;
  placeholder?: string;
  pais?: string;
  required?: boolean;
  semIcone?: boolean;
}) {
  const [texto, setTexto] = useState(valor ?? "");
  const [lista, setLista] = useState<Cidade[]>([]);
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const id = useId();
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (valor !== undefined) setTexto(valor);
  }, [valor]);

  const opcoes = useMemo(() => {
    const [q, reg = ""] = texto.split(",").map(norm);
    if (q.length < 2 || !lista.length) return [];
    // A lista já vem da maior para a menor: quem começa igual passa na frente, nessa ordem.
    const grupos: Cidade[][] = [[], [], []];
    for (const c of lista) {
      if (reg && !norm(c[1]).startsWith(reg)) continue;
      // "Munique" e "Munich" também acham München.
      const nomes = [c[0], ...(c[5]?.split("|") ?? [])].map(norm);
      if (nomes.includes(q)) grupos[0].push(c);
      else if (nomes.some((n) => n.startsWith(q))) grupos[1].push(c);
      else if (nomes[0].includes(q)) grupos[2].push(c);
    }
    return grupos.flat().slice(0, 8);
  }, [texto, lista]);

  const escolher = (c: Cidade) => {
    const v = escrito(c);
    setTexto(v);
    aoMudar?.(v);
    setAberto(false);
  };

  useEffect(() => {
    const fora = (e: MouseEvent) => !caixa.current?.contains(e.target as Node) && setAberto(false);
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  const mostrar = aberto && opcoes.length > 0;
  return (
    <div ref={caixa} className="relative w-full">
      <input
        name={name}
        value={texto}
        required={required}
        placeholder={placeholder ?? tr("Cidade")}
        autoComplete="off"
        role="combobox"
        aria-expanded={mostrar}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={mostrar ? `${id}-${ativo}` : undefined}
        className={`${className} focus-visible:outline-none`}
        onFocus={() => {
          void carregar(pais).then(setLista);
          setAberto(true);
        }}
        onChange={(e) => {
          setTexto(e.target.value);
          aoMudar?.(e.target.value);
          setAtivo(0);
          setAberto(true);
        }}
        onKeyDown={(e) => {
          if (!mostrar) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAtivo((a) => (a + 1) % opcoes.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setAtivo((a) => (a - 1 + opcoes.length) % opcoes.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            escolher(opcoes[ativo]);
          } else if (e.key === "Escape") setAberto(false);
        }}
      />
      {mostrar && (
        <ul id={id} role="listbox" className="entra absolute left-0 right-0 top-[calc(100%+8px)] z-40 max-h-[320px] overflow-y-auto rounded-[14px] border border-linha bg-superficie p-1.5 shadow-[var(--sombra-alta)]">
          {opcoes.map((c, i) => {
            const [nome, uf] = c;
            return (
              <li
                key={`${nome}|${uf}|${i}`}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === ativo}
                onMouseDown={(e) => {
                  e.preventDefault();
                  escolher(c);
                }}
                onMouseEnter={() => setAtivo(i)}
                className={`flex cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5 text-[15px] ${i === ativo ? "bg-rebaixo" : ""}`}
              >
                {!semIcone && <MapPin className="h-4 w-4 shrink-0 text-tinta-3" />}
                <span className="min-w-0 flex-1 truncate text-tinta">{nome}</span>
                <span className="num rounded-md bg-rebaixo px-1.5 text-[13px] text-tinta-3">{uf}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
