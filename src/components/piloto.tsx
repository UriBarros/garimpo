"use client";

import { tr } from "@/lib/i18n";
import { Plus, X } from "lucide-react";
import { useActionState, useState } from "react";

import type { Resultado } from "@/components/cliente";

export function LigarPiloto({ ligado, acao }: { ligado: boolean; acao: (ligar: boolean) => Promise<Resultado> }) {
  const [r, vai, indo] = useActionState(async () => acao(!ligado), null as Resultado);
  return (
    <form action={vai} className="pl-liga">
      <button className={`btn btn-lg ${ligado ? "btn-linha" : "btn-acao"}`} disabled={indo} aria-busy={indo}>
        {indo ? tr("Aguarde…") : ligado ? tr("Desligar") : tr("Ligar piloto")}
      </button>
      {r?.mensagem && <p role={r.ok ? "status" : "alert"} className={r.ok ? "text-ok" : "text-erro"}>{r.mensagem}</p>}
    </form>
  );
}

/** Mensagens que o dono escreve. Mais de uma abertura vira teste: o piloto mede qual dá resposta. */
export function Aberturas({ iniciais }: { iniciais: string[] }) {
  const [itens, setItens] = useState(() => (iniciais.length ? iniciais : [""]).map((texto, id) => ({ id, texto })));
  return (
    <div className="pl-textos">
      {itens.map((x, i) => (
        <div key={x.id} className="pl-texto">
          <textarea name="abertura" value={x.texto} onChange={(e) => setItens((l) => l.map((y) => (y.id === x.id ? { ...y, texto: e.target.value } : y)))} rows={4} maxLength={1500} className="campo" aria-label={tr("Primeira mensagem {0}", i + 1)} placeholder={tr("Escreva do seu jeito, como você chamaria no WhatsApp.")} />
          {itens.length > 1 && (
            <button type="button" aria-label={tr("Tirar mensagem {0}", i + 1)} onClick={() => setItens((l) => l.filter((y) => y.id !== x.id))}>
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      ))}
      {itens.length < 5 && (
        <button type="button" className="pl-mais" onClick={() => setItens((l) => [...l, { id: Math.max(...l.map((y) => y.id)) + 1, texto: "" }])}>
          <Plus className="h-4 w-4" />{" "}{tr("Testar outra versão")}
        </button>
      )}
    </div>
  );
}

export function Retomadas({ iniciais }: { iniciais: { dias: number; texto: string }[] }) {
  const [itens, setItens] = useState(() => iniciais.map((r, id) => ({ id, ...r })));
  return (
    <div className="pl-textos">
      {itens.map((x, i) => (
        <div key={x.id} className="pl-texto">
          <label className="pl-dias">
            {tr("Depois de")}{" "}<input name="dias" type="number" min={2} max={60} value={x.dias || ""} onChange={(e) => setItens((l) => l.map((y) => (y.id === x.id ? { ...y, dias: Number(e.target.value) } : y)))} className="campo" aria-label={tr("Dias até a retomada {0}", i + 1)} />{" "}{tr("dias sem resposta")}
          </label>
          <textarea name="retomada" value={x.texto} onChange={(e) => setItens((l) => l.map((y) => (y.id === x.id ? { ...y, texto: e.target.value } : y)))} rows={3} maxLength={1500} className="campo" aria-label={tr("Retomada {0}", i + 1)} />
          <button type="button" aria-label={tr("Tirar retomada {0}", i + 1)} onClick={() => setItens((l) => l.filter((y) => y.id !== x.id))}>
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      {itens.length < 3 && (
        <button type="button" className="pl-mais" onClick={() => setItens((l) => [...l, { id: Math.max(-1, ...l.map((y) => y.id)) + 1, dias: 3, texto: "" }])}>
          <Plus className="h-4 w-4" /> {itens.length ? tr("Mais uma retomada") : tr("Retomar quem não responder")}
        </button>
      )}
    </div>
  );
}
