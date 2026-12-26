"use client";

import { termoDoTipo, termoNoPais } from "@/lib/nichos";
import { paisAtual, tr } from "@/lib/i18n";
import { Globe, Link2Off, MapPin, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";

import { buscarNoRastro } from "@/acoes/operacao";
import { escolherPais } from "@/acoes/regiao";
import { CampoCidade } from "@/components/campo-cidade";
import { CampoPais } from "@/components/regiao";
import { Mascote } from "@/components/mascote";

const SUGESTOES = ["padaria", "estetica", "pet", "odonto", "advocacia", "nutricao", "academia", "restaurante"];

function Buscar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-acao btn-lg h-12 shrink-0 px-6">
      <Search className="h-4 w-4" />
      {pending ? tr("Garimpando…") : tr("Buscar")}
    </button>
  );
}

function Carregando() {
  const { pending } = useFormStatus();
  if (!pending) return null;
  return (
    <div className="entra mt-8" aria-live="polite">
      <div className="caixa hachura flex items-center gap-5 folga">
        <Mascote tamanho={72} estado="working" vivo />
        <div>
          <p className="display text-[18px]">{tr("Garimpando. Pode levar até 3 min.")}</p>
        </div>
      </div>
    </div>
  );
}

export function BuscaRastro({ ramos = [], semSiteInicial = false, termoInicial = "", cidadeInicial = "" }: { ramos?: string[]; semSiteInicial?: boolean; termoInicial?: string; cidadeInicial?: string }) {
  const [estado, buscar] = useActionState(buscarNoRastro, null);
  const roteador = useRouter();
  // Achou: o mapa e a lista de baixo abrem já filtrados no que esta busca trouxe.
  useEffect(() => {
    if (estado?.buscaId) roteador.replace(`/rastro?busca=${estado.buscaId}${estado.semSite ? "&semSite=1" : ""}`, { scroll: false });
  }, [estado, roteador]);
  const [modo, setModo] = useState<"tipo" | "nome">("tipo");
  const pais = paisAtual();
  const [cidade, setCidade] = useState(cidadeInicial);
  const [termo, setTermo] = useState(() => termoNoPais(termoInicial, pais));
  const [mudando, mudar] = useTransition();
  // Outro país: sugestões, cidades, mapa e lista passam a ser de lá, e o que você digitou vai junto na língua nova.
  const trocarPais = (p: string) =>
    mudar(async () => {
      await escolherPais(p);
      window.location.assign(`/rastro${termo ? `?termo=${encodeURIComponent(termoNoPais(termo, p))}` : ""}`);
    });
  const [limite, setLimite] = useState("5");
  const [semSite, setSemSite] = useState(semSiteInicial);
  return (
    <form action={buscar} className="mx-auto max-w-[920px]">
      <div className="caixa p-2">
        <input type="hidden" name="modo" value={modo} />
        <input type="hidden" name="limite" value={limite} />
        <input type="hidden" name="semSite" value={semSite && modo === "tipo" ? "1" : "0"} />
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <label className="flex min-w-0 flex-[1.4] items-center gap-3 rounded-xl px-4 hover:bg-rebaixo/50 focus-within:bg-rebaixo/50">
            <Search className="h-5 w-5 shrink-0 text-tinta-3" />
            <input name="termo" required value={termo} onChange={(e) => setTermo(e.target.value)} placeholder={modo === "tipo" ? tr("O que procurar? padaria, dentista…") : tr("Nome do negócio")} className="h-12 w-full bg-transparent text-[16px] outline-none placeholder:text-tinta-3" />
          </label>
          <span className="hidden h-8 w-px bg-linha md:block" />
          <label className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-4 hover:bg-rebaixo/50 focus-within:bg-rebaixo/50">
            <MapPin className="h-5 w-5 shrink-0 text-tinta-3" />
            <CampoCidade valor={cidade} aoMudar={setCidade} required placeholder={tr("Cidade")} className="h-12 w-full bg-transparent text-[16px] outline-none placeholder:text-tinta-3" />
          </label>
          <Buscar />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
        <label className={`inline-flex min-h-9 items-center gap-2 rounded-full border border-linha bg-superficie px-3.5 text-[13px] font-semibold ${mudando ? "opacity-60" : ""}`}>
          <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <CampoPais name="paisDaBusca" valor={pais} aoMudar={trocarPais} rotulo={tr("Onde procurar")} className="max-w-[190px] bg-transparent text-tinta" />
        </label>
        <div className="inline-flex rounded-full border border-linha bg-superficie p-1 text-[13px] font-semibold" role="radiogroup" aria-label={tr("Tipo de busca")}>
          {(
            [
              ["tipo", tr("Vários de um tipo")],
              ["nome", tr("Um pelo nome")],
            ] as const
          ).map(([id, rotulo]) => (
            <button key={id} type="button" role="radio" aria-checked={modo === id} onClick={() => setModo(id)} className={`rounded-full px-3.5 py-1.5 transition-colors ${modo === id ? "bg-tinta text-fundo" : "text-tinta-3 hover:text-tinta"}`}>
              {rotulo}
            </button>
          ))}
        </div>
        {modo === "tipo" && (
          <button
            type="button"
            role="switch"
            aria-checked={semSite}
            onClick={() => setSemSite((v) => !v)}
            className={`inline-flex items-center gap-2.5 rounded-full border py-1 pl-1.5 pr-3.5 text-[13px] font-semibold transition-colors ${semSite ? "border-acao bg-acao-suave text-acao" : "border-linha bg-superficie text-tinta-2 hover:border-linha-forte"}`}
          >
            <span className={`relative h-5 w-9 rounded-full transition-colors ${semSite ? "bg-acao" : "bg-linha-forte"}`}>
              <span className={`absolute left-0 top-[2px] h-4 w-4 rounded-full shadow-sm transition-transform ${semSite ? "translate-x-[18px] bg-[var(--acao-texto)]" : "translate-x-[2px] bg-white"}`} />
            </span>
            <Link2Off className="h-3.5 w-3.5" />
            {tr("Só sem site")}
          </button>
        )}
        {modo === "tipo" && (
          <div className="inline-flex items-center gap-1 text-[13px] text-tinta-3">
            {tr("Trazer")}
            {["3", "5", "10", "20"].map((n) => (
              <button key={n} type="button" onClick={() => setLimite(n)} className={`num h-7 min-w-7 rounded-full px-2 font-medium ${limite === n ? "bg-acao-suave text-acao" : "hover:bg-rebaixo"}`}>
                {n}
              </button>
            ))}
          </div>
        )}
      </div>
      {modo === "tipo" && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {(ramos.length ? ramos.map((r) => termoNoPais(r, pais)) : SUGESTOES.map((t) => termoDoTipo(t, pais)!)).map((s) => (
            <button key={s} type="button" onClick={() => setTermo(s)} className="rounded-full border border-linha-forte px-3.5 py-1.5 text-[14px] text-tinta-2 hover:border-acao hover:text-acao">
              {s}
            </button>
          ))}
        </div>
      )}
      {estado?.mensagem && <p className={`mt-5 text-center text-[15px] font-medium ${estado.ok ? "text-tinta-2" : "text-erro"}`}>{estado.mensagem}</p>}
      {estado?.avisos && estado.avisos.length > 0 && (
        <ul className="mt-3 space-y-1 text-center text-[14px] text-alerta">
          {estado.avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
      <Carregando />
    </form>
  );
}
