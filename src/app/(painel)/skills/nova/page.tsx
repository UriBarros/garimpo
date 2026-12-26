import { tr } from "@/lib/i18n";
import { salvarSkillPainel } from "@/acoes/material";
import { Enviar, Form } from "@/components/cliente";
import { Cabecalho, Campo } from "@/components/ui";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Nova skill"); } };

const MODELO = `---
name: minha-skill
description: Quando o agente deve usar esta skill, numa frase.
---

# Minha skill

## O que fazer
1. ...

## O que nunca fazer
- ...
`;

export default async function NovaSkill() {
  await exigirUsuario();
  return (
    <>
      <Cabecalho titulo={tr("Nova skill")} voltar={{ href: "/skills", texto: tr("Skills") }} />
      <Form acao={salvarSkillPainel.bind(null, null)} className="caixa flex flex-col gap-3 folga">
        <Campo rotulo={tr("Nome (vira o endereço)")} dica={tr("Ex.: abordagem-clinicas")}>
          <input name="slug" className="campo font-mono" required />
        </Campo>
        <Campo rotulo={tr("SKILL.md")}>
          <textarea name="conteudo" defaultValue={MODELO} rows={22} className="campo font-mono text-[14px]" spellCheck={false} />
        </Campo>
        <div>
          <Enviar>{tr("Criar skill")}</Enviar>
        </div>
      </Form>
    </>
  );
}
