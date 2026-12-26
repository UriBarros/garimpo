"use client";

import { tr } from "@/lib/i18n";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Eye, EyeOff, Lock, LockOpen, Monitor, Shuffle, Smartphone } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Enviar, Form, type Resultado } from "@/components/cliente";
import { EXEMPLOS_RAMO, CANTOS, LETRAS, montar, PALETAS, ramoPorId, RAMOS, SECOES, sortear, tiposDe, type Receita, type SecaoId } from "@/lib/mistura";
import { preencher, valoresDoNegocio } from "@/lib/modelos";

const NOME_TIPO: Record<string, string> = { get centro() { return tr("Centralizado"); }, get dividido() { return tr("Dividido"); }, get cartaz() { return tr("Cartaz"); }, get moldura() { return tr("Moldura"); }, get foto() { return tr("Foto inteira"); }, get lista() { return tr("Lista"); }, get grade() { return tr("Grade"); }, get mosaico() { return tr("Mosaico"); }, get colunas() { return tr("Colunas"); }, get lado() { return tr("Lado a lado"); }, get frase() { return tr("Frase"); }, get ficha() { return tr("Ficha"); }, get linha() { return tr("Linha"); }, get escada() { return tr("Escada"); }, get blocos() { return tr("Blocos"); }, get gigante() { return tr("Gigante"); }, get faixa() { return tr("Faixa"); }, get cartao() { return tr("Cartão"); }, get sanfona() { return tr("Sanfona"); }, get cartoes() { return tr("Cartões"); }, get bloco() { return tr("Bloco de cor"); }, get enorme() { return tr("Enorme"); } };

const novaSemente = () => Math.floor(Math.random() * 2 ** 31);

/** Monta um modelo trocando seções. Tudo roda no navegador: não usa IA e não gasta token. */
export function CriarModelo({ inicial, nome, salvar }: { inicial: Receita; nome: string; salvar: (r: Resultado, f: FormData) => Promise<Resultado> }) {
  const [rc, setRc] = useState(inicial);
  const [presas, setPresas] = useState<Set<string>>(new Set());
  const [celular, setCelular] = useState(false);
  const ramo = ramoPorId(rc.ramo);
  const tela = useRef<HTMLDivElement>(null);
  const [caixa, setCaixa] = useState({ l: 800, a: 700 });
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setCaixa({ l: e.contentRect.width, a: e.contentRect.height }));
    if (tela.current) o.observe(tela.current);
    return () => o.disconnect();
  }, []);
  const largura = celular ? 390 : 1280;
  const escala = Math.min(1, caixa.l / largura);

  const pagina = useMemo(() => {
    const [n, categoria] = EXEMPLOS_RAMO[rc.ramo] ?? EXEMPLOS_RAMO.geral;
    const v = valoresDoNegocio({ nome: n, categoria, cidade: tr("Campinas"), endereco: tr("Rua das Flores, 120, Centro"), whatsapp: "5519998765432", nota: 4.8, avaliacoes: 132, linkMaps: "https://maps.google.com/" });
    return preencher(montar(rc), v);
  }, [rc]);

  const mistura = (ramoId = rc.ramo, manter = presas) => {
    const novo = ramoPorId(ramoId);
    const tipos = Object.fromEntries(SECOES.filter((s) => manter.has(s.id) && tiposDe(s.id, novo).includes(rc.tipos[s.id])).map((s) => [s.id, rc.tipos[s.id]])) as Receita["tipos"];
    setRc(sortear(ramoId, novaSemente(), { tipos, fora: rc.fora, ...(manter.has("paleta") ? { paleta: rc.paleta } : {}), ...(manter.has("letra") ? { letra: rc.letra, canto: rc.canto } : {}), ...(manter.size ? { ordem: rc.ordem } : {}) }));
  };
  const muda = (parte: Partial<Receita>) => setRc((x) => ({ ...x, ...parte }));
  const prende = (k: string) =>
    setPresas((p) => {
      const n = new Set(p);
      if (!n.delete(k)) n.add(k);
      return n;
    });
  const troca = (s: SecaoId, passo: number) => {
    const t = tiposDe(s, ramo);
    muda({ tipos: { ...rc.tipos, [s]: t[(t.indexOf(rc.tipos[s]) + passo + t.length) % t.length] } });
    setPresas((p) => new Set(p).add(s));
  };
  const sobe = (i: number, passo: number) => {
    const o = [...rc.ordem];
    [o[i], o[i + passo]] = [o[i + passo], o[i]];
    muda({ ordem: o });
  };

  return (
    <div className="cm">
      <header className="topo">
        <h2>{tr("Misture até gostar")}</h2>
        <div className="cm-acoes">
          <label>
            <span className="sr-only">{tr("Ramo")}</span>
            <select value={rc.ramo} onChange={(e) => mistura(e.target.value)} className="campo">
              {RAMOS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn-acao btn-lg" onClick={() => mistura()}>
            <Shuffle className="h-[18px] w-[18px]" />{" "}{tr("Misturar")}
          </button>
        </div>
      </header>

      <div className="cm-mesa">
        <div ref={tela} className={`cm-tela ${celular ? "is-celular" : ""}`}>
          <iframe srcDoc={pagina} title={tr("Página montada")} sandbox="" style={{ width: largura, height: caixa.a / escala, transform: `scale(${escala})`, marginLeft: Math.max(0, (caixa.l - largura * escala) / 2) }} />
          <span className="cm-olho" role="group" aria-label={tr("Tamanho da tela")}>
            <button type="button" aria-pressed={!celular} aria-label={tr("Ver no computador")} onClick={() => setCelular(false)}>
              <Monitor className="h-4 w-4" />
            </button>
            <button type="button" aria-pressed={celular} aria-label={tr("Ver no celular")} onClick={() => setCelular(true)}>
              <Smartphone className="h-4 w-4" />
            </button>
          </span>
        </div>

        <div className="cm-lado">
          <div className="cm-cores">
            <Trava k="paleta" nome={tr("as cores")} presas={presas} prende={prende} />
            {PALETAS.map((p) => (
              <button key={p.id} type="button" aria-label={p.nome} title={p.nome} aria-pressed={rc.paleta === p.id} onClick={() => { muda({ paleta: p.id }); setPresas((x) => new Set(x).add("paleta")); }} style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.ac} 50%)` }} />
            ))}
          </div>
          <div className="cm-letras">
            <Trava k="letra" nome={tr("letra e cantos")} presas={presas} prende={prende} />
            <select aria-label={tr("Letra")} value={rc.letra} onChange={(e) => { muda({ letra: e.target.value }); setPresas((x) => new Set(x).add("letra")); }} className="campo">
              {LETRAS.map((l) => (
                <option key={l.id} value={l.id}>
                  {tr("Letra {0}", l.nome.toLowerCase())}
                </option>
              ))}
            </select>
            <select aria-label={tr("Cantos")} value={rc.canto} onChange={(e) => { muda({ canto: e.target.value }); setPresas((x) => new Set(x).add("letra")); }} className="campo">
              {CANTOS.map((c) => (
                <option key={c.id} value={c.id}>
                  {tr("Canto {0}", c.nome.toLowerCase())}
                </option>
              ))}
            </select>
          </div>
          <ol className="cm-secoes">
            {rc.ordem.map((s, i) => {
              const info = SECOES.find((x) => x.id === s)!;
              const fixa = s === "topo" || s === "contato";
              const fora = rc.fora.includes(s);
              return (
                <li key={s} className={fora ? "is-fora" : ""}>
                  <Trava k={s} nome={info.nome} presas={presas} prende={prende} />
                  <span className="cm-nome">
                    <strong>{info.nome}</strong>
                    <small>{fora ? tr("Fora da página") : NOME_TIPO[rc.tipos[s]]}</small>
                  </span>
                  {!fixa && (
                    <span className="cm-ordem">
                      <button type="button" aria-label={tr("Subir {0}", info.nome)} disabled={i <= 1} onClick={() => sobe(i, -1)}>
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" aria-label={tr("Descer {0}", info.nome)} disabled={i >= rc.ordem.length - 2} onClick={() => sobe(i, 1)}>
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" aria-label={fora ? tr("Pôr {0}", info.nome) : tr("Tirar {0}", info.nome)} onClick={() => muda({ fora: fora ? rc.fora.filter((x) => x !== s) : [...rc.fora, s] })}>
                        {fora ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </span>
                  )}
                  <span className="cm-setas">
                    <button type="button" aria-label={tr("{0}: desenho anterior", info.nome)} disabled={fora} onClick={() => troca(s, -1)}>
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label={tr("{0}: próximo desenho", info.nome)} disabled={fora} onClick={() => troca(s, 1)}>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
          <button type="button" className="cm-frases" onClick={() => muda({ texto: (rc.texto + 1 + Math.floor(Math.random() * 900)) % 1000 })}>
            <Shuffle className="h-3.5 w-3.5" />{" "}{tr("Trocar só as frases e imagens")}
          </button>
          <Form acao={salvar} className="cm-salva">
            <input type="hidden" name="receita" value={JSON.stringify(rc)} />
            <input name="nome" defaultValue={nome} placeholder={tr("Nome do modelo")} aria-label={tr("Nome do modelo")} maxLength={80} required className="campo" />
            <Enviar className="btn btn-acao btn-lg">{tr("Salvar modelo")}</Enviar>
          </Form>
        </div>
      </div>
    </div>
  );
}

function Trava({ k, nome, presas, prende }: { k: string; nome: string; presas: Set<string>; prende: (k: string) => void }) {
  const presa = presas.has(k);
  return (
    <button type="button" className="cm-trava" aria-pressed={presa} aria-label={tr("Segurar {0} no próximo sorteio", nome)} title={presa ? tr("Seguro: não muda no sorteio") : tr("Segurar no sorteio")} onClick={() => prende(k)}>
      {presa ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
    </button>
  );
}
