import { tr } from "@/lib/i18n";
import { notFound } from "next/navigation";

import { apagarModelo, salvarModelo, salvarTrocas } from "@/acoes/material";
import { modeloPreso } from "@/lib/apagar";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Cabecalho, Caixa, Campo } from "@/components/ui";
import { db } from "@/lib/db";
import { candidatos, marcacoes, VARIAVEIS, type Troca } from "@/lib/modelos";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Modelo"); } };

export default async function Modelo({ params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario();
  const { id } = await params;
  const m = await db.modelo.findUnique({ where: { id }, include: { _count: { select: { previas: true } } } });
  const preso = await modeloPreso(id);
  if (!m) notFound();
  let trocas: Troca[] = [];
  try {
    trocas = JSON.parse(m.trocas);
  } catch {
    /* sem trocas */
  }
  const lista = candidatos(m.html);
  for (const t of trocas) if (!lista.some((c) => c.texto === t.de)) lista.unshift({ texto: t.de, onde: tr("troca salva"), sugestao: t.para });
  const escolhido = (texto: string) => trocas.find((t) => t.de === texto)?.para ?? "";
  const ids = new Set<string>(VARIAVEIS.map((v) => v.id));
  const proprias = [...new Set([...marcacoes(m.html), ...trocas.map((t) => t.para)])].filter((v) => !ids.has(v));

  return (
    <>
      <Cabecalho
        titulo={tr(m.nome)}
        voltar={{ href: "/previas/modelos", texto: tr("Modelos") }}
        acoes={
          <a href={`/ver-modelo/${m.id}`} target="_blank" rel="noreferrer" className="btn btn-linha">
            {tr("Ver em tela cheia ↗")}
          </a>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Caixa titulo={tr("O que vira variável")} corpo="">
            {lista.length ? (
              <Form acao={salvarTrocas.bind(null, m.id)}>
                <ul className="divide-y divide-linha">
                  {lista.map((c, i) => (
                    <li key={c.texto} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_200px] sm:items-center sm:px-5">
                      <input type="hidden" name={`de_${i}`} value={c.texto} />
                      <div className="min-w-0">
                        <p className="truncate text-[14px]" title={c.texto}>
                          {c.texto}
                        </p>
                        <p className="text-[13px] text-tinta-2">
                          {c.onde}
                          {c.sugestao && !escolhido(c.texto) && tr(" · sugestão: {0}", c.sugestao)}
                        </p>
                      </div>
                      <select name={`para_${i}`} defaultValue={escolhido(c.texto)} className="campo h-9 text-[14px]">
                        <option value="">{tr("Manter fixo")}</option>
                        {VARIAVEIS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {tr(v.rotulo)}
                          </option>
                        ))}
                        {proprias.map((v) => (
                          <option key={v} value={v}>
                            {`{{${v}}}`}
                          </option>
                        ))}
                      </select>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-3 border-t border-linha px-4 py-3 sm:px-5">
                  <Enviar className="btn btn-acao btn-sm">{tr("Salvar trocas")}</Enviar>
                </div>
              </Form>
            ) : (
              <p className="px-4 py-5 text-[14px] text-tinta-2 sm:px-5">{tr("Nenhum texto óbvio encontrado. Escreva as marcações direto no HTML abaixo, como {0}.", "{{nome}}")}</p>
            )}
          </Caixa>

          <Caixa titulo={tr("Variáveis disponíveis")} corpo="px-4 py-4 sm:px-5">
            <ul className="grid gap-x-4 gap-y-1.5 text-[13px] sm:grid-cols-2">
              {VARIAVEIS.map((v) => (
                <li key={v.id} className="flex items-baseline justify-between gap-2">
                  <code className="font-mono text-tinta">{`{{${v.id}}}`}</code>
                  <span className="truncate text-tinta-2">{tr(v.rotulo)}</span>
                </li>
              ))}
            </ul>
          </Caixa>

          <Caixa titulo={tr("HTML")}>
            <Form acao={salvarModelo.bind(null, m.id)} className="flex flex-col gap-3">
              <Campo rotulo={tr("Nome")}>
                <input name="nome" defaultValue={m.nome} className="campo" />
              </Campo>
              <textarea name="html" defaultValue={m.html} rows={16} className="campo font-mono text-[13px] leading-[1.45]" spellCheck={false} />
              <label className="flex items-center gap-2 text-[14px]">
                <input type="checkbox" name="ativo" defaultChecked={m.ativo} className="accent-[var(--acao)]" />{" "}{tr("Disponível para gerar prévias")}
              </label>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Enviar className="btn btn-linha">{tr("Salvar HTML")}</Enviar>
              </div>
            </Form>
            {preso ? (
              <p className="mt-4 border-t border-linha pt-4 text-[14px] text-tinta-2">{preso}</p>
            ) : (
              <Form acao={apagarModelo.bind(null, m.id)} className="mt-4 border-t border-linha pt-4">
                <Confirmar texto={tr("Apagar de vez? Clique de novo")}>{tr("Apagar modelo")}</Confirmar>
              </Form>
            )}
          </Caixa>
        </div>

        <div className="min-w-0 xl:sticky xl:top-6 xl:self-start">
          <div className="caixa overflow-hidden">
            <p className="border-b border-linha px-4 py-2.5 text-[13px] text-tinta-2">{tr("Pré-visualização com dados de exemplo")}</p>
            <iframe key={m.atualizadoEm.toISOString()} src={`/ver-modelo/${m.id}`} title={tr("Pré-visualização do modelo")} sandbox="allow-scripts" className="h-[78vh] w-full border-0 bg-white" />
          </div>
        </div>
      </div>
    </>
  );
}
