import { tr } from "@/lib/i18n";
import { notFound } from "next/navigation";

import { apagarSkill, salvarSkillPainel } from "@/acoes/material";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Cabecalho, Caixa, Campo } from "@/components/ui";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";
import type { Referencia } from "@/lib/skills";

export const metadata = { get title() { return tr("Skill"); } };

export default async function Skill({ params }: { params: Promise<{ slug: string }> }) {
  await exigirUsuario();
  const { slug } = await params;
  const s = await db.skill.findUnique({ where: { slug } });
  if (!s) notFound();
  const refs = JSON.parse(s.referencias) as Referencia[];
  return (
    <>
      <Cabecalho titulo={s.nome} voltar={{ href: "/skills", texto: tr("Skills") }} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <Caixa>
          <Form acao={salvarSkillPainel.bind(null, s.slug)} className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo={tr("Nome")}>
                <input name="nome" defaultValue={s.nome} className="campo" />
              </Campo>
              <Campo rotulo={tr("Descrição (quando usar)")}>
                <input name="descricao" defaultValue={s.descricao} className="campo" />
              </Campo>
            </div>
            <Campo rotulo={tr("SKILL.md")}>
              <textarea name="conteudo" defaultValue={s.conteudo} rows={28} className="campo font-mono text-[14px] leading-[1.5]" spellCheck={false} />
            </Campo>
            <div>
              <Enviar>{tr("Salvar")}</Enviar>
            </div>
          </Form>
        </Caixa>
        <div className="flex flex-col gap-5">
          <Caixa titulo={tr("Para o agente")}>
            <p className="break-all font-mono text-[14px]">{tr("GET /api/v1/skills/{0}", s.slug)}</p>
          </Caixa>
          {refs.length > 0 && (
            <Caixa titulo={tr("Arquivos de apoio")} corpo="">
              <ul className="divide-y divide-linha text-[14px]">
                {refs.map((r) => (
                  <li key={r.nome} className="break-all px-4 font-mono py-2.5">
                    {r.nome}
                  </li>
                ))}
              </ul>
            </Caixa>
          )}
          <form action={apagarSkill.bind(null, s.id)}>
            <Confirmar>{tr("Apagar skill")}</Confirmar>
          </form>
        </div>
      </div>
    </>
  );
}
