import { tr } from "@/lib/i18n";
import { X } from "lucide-react";

import { alternarItemLista, apagarItemLista, novoItemLista } from "@/acoes/material";
import { Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone, type NomeIcone } from "@/components/icones";
import { Testador } from "@/components/testador";
import { Abas, Cabecalho, Campo } from "@/components/ui";
import { ABAS_TRAVAS } from "@/lib/abas";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Lista negra"); } };

const GRUPOS: { id: string; nome: string; dica: string; icone: NomeIcone }[] = [
  { id: "FRASE", get nome() { return tr("Frases"); }, get dica() { return tr("a frase exata"); }, icone: "mensagem" },
  { id: "PALAVRA", get nome() { return tr("Palavras"); }, get dica() { return tr("a palavra inteira"); }, icone: "lista" },
  { id: "REGEX", get nome() { return tr("Padrões"); }, get dica() { return tr("expressão regular"); }, icone: "codigo" },
  { id: "REGRA", get nome() { return tr("Regras de escrita"); }, get dica() { return tr("instrução para os agentes, não bloqueia"); }, icone: "livro" },
];

export default async function ListaNegra() {
  await exigirUsuario();
  const itens = await db.itemListaNegra.findMany({ orderBy: [{ ativo: "desc" }, { criadoEm: "asc" }] });
  return (
    <>
      <Cabecalho
        titulo={tr("O que nunca pode sair")}
        abas={<Abas itens={ABAS_TRAVAS} atual="/lista-negra" rotulo={tr("Travas")} />}
        acoes={
          <Gaveta rotulo={tr("Adicionar termo")} titulo={tr("Adicionar à lista negra")}>
            <Form acao={novoItemLista} limparAoSalvar fecharAoSalvar className="flex flex-col gap-4">
              <Campo rotulo={tr("Termo")}>
                <input name="termo" className="campo" required />
              </Campo>
              <Campo rotulo={tr("Tipo")}>
                <select name="tipo" className="campo" defaultValue="PALAVRA">
                  {GRUPOS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nome}: {g.dica}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo rotulo={tr("Trocar por")}>
                <input name="substituicao" className="campo" />
              </Campo>
              <Campo rotulo={tr("Por quê")}>
                <input name="motivo" className="campo" placeholder={tr("Ex.: soa como robô")} />
              </Campo>
              <Enviar className="btn btn-acao btn-lg">{tr("Adicionar")}</Enviar>
            </Form>
          </Gaveta>
        }
      />

      <Testador itens={itens.filter((i) => i.ativo).map((i) => ({ id: i.id, termo: i.termo, tipo: i.tipo, substituicao: i.substituicao }))} />

      <div className="escalonado mt-10 grid gap-8 lg:grid-cols-2">
        {GRUPOS.map((g) => {
          const daqui = itens.filter((i) => i.tipo === g.id);
          return (
            <section key={g.id}>
              <header className="mb-3 flex items-center gap-3">
                <span className="icone-chip icone-chip-sm">
                  <Icone nome={g.icone} className="h-4 w-4" />
                </span>
                <h2 className="text-[20px]">
                    {g.nome} <span className="num text-[14px] font-normal text-tinta-3">{daqui.length}</span>
                </h2>
              </header>
              {daqui.length ? (
                <ul className={g.id === "REGRA" || g.id === "REGEX" ? "flex flex-col gap-2" : "flex flex-wrap gap-2"}>
                  {daqui.map((i) => (
                    <li key={i.id} className={`group flex items-center gap-2 rounded-full border bg-superficie py-1.5 pl-3.5 pr-1.5 text-[15px] shadow-[var(--sombra)] ${i.ativo ? "border-linha" : "border-dashed border-linha-forte text-tinta-2"} ${g.id === "REGRA" || g.id === "REGEX" ? "rounded-xl" : ""}`} title={i.motivo ?? undefined}>
                      <span className={`min-w-0 flex-1 ${g.id === "REGEX" ? "font-mono text-[14px]" : ""}`}>
                        {i.termo}
                        {i.substituicao !== null && (
                          <span className="text-tinta-3">
                            {" "}
                            → <span className="text-ok">{i.substituicao || "∅"}</span>
                          </span>
                        )}
                      </span>
                      <form action={alternarItemLista.bind(null, i.id, !i.ativo)}>
                        <button className="rounded-full px-2 py-0.5 text-[13.5px] font-medium text-tinta-2 hover:bg-rebaixo hover:text-tinta">{i.ativo ? "pausar" : "ligar"}</button>
                      </form>
                      <form action={apagarItemLista.bind(null, i.id)}>
                        <button className="grid h-6 w-6 place-items-center rounded-full text-tinta-3 hover:bg-erro-suave hover:text-erro" aria-label={tr("Apagar {0}", i.termo)}>
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[14px] text-tinta-3">{tr("Nada aqui.")}</p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
