"use client";

import { Globe } from "lucide-react";
import { useEffect, useState, useTransition } from "react";

import { escolherIdioma, salvarIdiomaRegiao } from "@/acoes/regiao";
import { Enviar, Form } from "@/components/cliente";
import { Campo } from "@/components/ui";
import { IDIOMAS, MOEDAS, nomeDaMoeda, nomeDoPais, paisesEmOrdem, regiao, tr } from "@/lib/i18n";

/**
 * Lista comprida de países ou moedas. O servidor e cada navegador escrevem alguns nomes de um jeito: a página nasce só
 * com o escolhido, e a lista inteira entra no navegador.
 */
function Lista({ name, valor, aoMudar, className = "campo", rotulo, todos, nome }: { name: string; valor: string; aoMudar?: (v: string) => void; className?: string; rotulo: string; todos: () => { id: string; nome: string }[]; nome: (id: string) => string }) {
  const [v, setV] = useState(valor);
  const [lista, setLista] = useState<{ id: string; nome: string }[] | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setLista(todos()), []);
  const atual = aoMudar ? valor : v;
  return (
    <select name={name} className={className} aria-label={rotulo} value={atual} onChange={(e) => (aoMudar ?? setV)(e.target.value)}>
      {(lista ?? [{ id: atual, nome: nome(atual) }]).map((x) => (
        <option key={x.id} value={x.id} suppressHydrationWarning>
          {x.nome}
        </option>
      ))}
    </select>
  );
}

/** Todos os países, no idioma da tela. */
export function CampoPais({ name = "pais", valor, rotulo, ...p }: { name?: string; valor?: string; aoMudar?: (p: string) => void; className?: string; rotulo?: string }) {
  return <Lista {...p} name={name} valor={valor ?? regiao().pais} rotulo={rotulo ?? tr("País")} todos={paisesEmOrdem} nome={nomeDoPais} />;
}

const escritaDaMoeda = (m: string) => `${m} · ${nomeDaMoeda(m)}`;
export function CampoMoeda({ valor, aoMudar }: { valor?: string; aoMudar?: (m: string) => void }) {
  return <Lista name="moeda" valor={valor ?? regiao().moeda} aoMudar={aoMudar} rotulo={tr("Moeda")} todos={() => MOEDAS.map((id) => ({ id, nome: escritaDaMoeda(id) }))} nome={escritaDaMoeda} />;
}

/** Troca de idioma à mão no canto da tela. Recarrega: os textos são lidos uma vez só. */
export function TrocaIdioma() {
  const [indo, ir] = useTransition();
  return (
    <label className="co-idioma">
      <Globe size={17} aria-hidden />
      <select
        aria-label={tr("Idioma")}
        value={regiao().idioma}
        disabled={indo}
        onChange={(e) => {
          const id = e.target.value;
          ir(async () => {
            await escolherIdioma(id);
            window.location.reload();
          });
        }}
      >
        {IDIOMAS.map((i) => (
          <option key={i.id} value={i.id}>
            {i.nome}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FormRegiao() {
  const r = regiao();
  return (
    <Form acao={salvarIdiomaRegiao} depois={(x) => x?.ok && window.location.reload()} className="grid gap-4 sm:grid-cols-2">
      <Campo rotulo={tr("Idioma do sistema")}>
        <select name="idioma" defaultValue={r.idioma} className="campo">
          {IDIOMAS.map((i) => (
            <option key={i.id} value={i.id}>
              {i.nome}
            </option>
          ))}
        </select>
      </Campo>
      <Campo rotulo={tr("Onde procurar clientes")}>
        <CampoPais />
      </Campo>
      <Campo rotulo={tr("Moeda em que você cobra")}>
        <CampoMoeda />
      </Campo>
      <Campo rotulo={tr("Seu fuso horário")}>
<Lista name="fuso" valor={r.fuso} rotulo={tr("Seu fuso horário")} todos={() => [...new Set([r.fuso, ...(Intl.supportedValuesOf?.("timeZone") ?? [])])].sort().map((id) => ({ id, nome: id }))} nome={(id) => id} />
      </Campo>
      <div className="sm:col-span-2">
        <Enviar>{tr("Salvar")}</Enviar>
      </div>
    </Form>
  );
}
