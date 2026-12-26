import { tr } from "@/lib/i18n";
import Link from "next/link";

import { alternarSkill, importarSkills, recarregarPasta } from "@/acoes/material";
import { Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone, iconeDaSkill } from "@/components/icones";
import { Interruptor } from "@/components/interruptor";
import { Abas, Cabecalho, Campo, Vazio } from "@/components/ui";
import { ABAS_AGENTES } from "@/lib/abas";
import { db } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";
import { REPO_PADRAO } from "@/lib/skills";

export const metadata = { get title() { return tr("Skills dos agentes"); } };

const ORIGEM: Record<string, string> = { get pasta() { return tr("Do projeto"); }, github: "GitHub", get api() { return tr("Criada por agente"); }, get painel() { return tr("Escrita aqui"); } };

/** "03-negociacao-whatsapp" → "Negociação whatsapp" */
function legivel(slug: string) {
  const resto = slug.replace(/^\d{1,3}-/, "").replace(/-/g, " ");
  const acentos: Record<string, string> = { prospeccao: "prospecção", negociacao: "negociação", objecoes: "objeções", governanca: "governança", operacao: "operação", psicologia: "psicologia", arquitetura: "arquitetura" };
  const nome = resto
    .split(" ")
    .map((p) => acentos[p] ?? p)
    .join(" ");
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

export default async function Skills() {
  await exigirUsuario();
  const skills = await db.skill.findMany({ orderBy: { slug: "asc" }, select: { id: true, slug: true, descricao: true, ativa: true, origem: true, conteudo: true } });
  const ativas = skills.filter((s) => s.ativa).length;
  return (
    <>
      <Cabecalho
        titulo={tr("{0} de {1} skills ligadas", ativas, skills.length)}
        abas={<Abas itens={ABAS_AGENTES} atual="/skills" rotulo={tr("Agentes externos")} />}
        acoes={
          <>
            <Gaveta rotulo={tr("Recarregar pasta")} icone="recarregar" botao="btn btn-linha" titulo={tr("Pasta skills/ do projeto")}>
              <Form acao={recarregarPasta}>
                <Enviar className="btn btn-acao btn-lg w-full">{tr("Recarregar agora")}</Enviar>
              </Form>
            </Gaveta>
            <Gaveta rotulo={tr("Importar do GitHub")} icone="github" botao="btn btn-linha" titulo={tr("Importar do GitHub")}>
              <Form acao={importarSkills} className="flex flex-col gap-4">
                <Campo rotulo={tr("Repositório")}>
                  <input name="repo" className="campo num text-[14px]" defaultValue={REPO_PADRAO} required />
                </Campo>
                <Campo rotulo={tr("Token do GitHub")} dica={tr("Só para repositório privado.")}>
                  <input name="token" type="password" className="campo" autoComplete="off" />
                </Campo>
                <Enviar className="btn btn-acao btn-lg" pendente={tr("Importando…")}>
                  {tr("Importar")}
                </Enviar>
              </Form>
            </Gaveta>
            <Link href="/skills/nova" className="btn btn-acao">
              <Icone nome="mais" />{" "}{tr("Nova skill")}
            </Link>
          </>
        }
      />

      {skills.length ? (
        <ul className="escalonado grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {skills.map((s) => {
            const nome = tr(legivel(s.slug));
            return (
              <li key={s.id} className={`caixa caixa-viva hachura group relative flex flex-col folga-p ${s.ativa ? "" : "bg-[var(--vidro-2)]"}`}>
                <div className="flex items-start justify-between gap-3">
                  <span className="icone-chip h-11 w-11 rounded-[14px]">
                    <Icone nome={iconeDaSkill(s.slug, s.descricao)} className="h-5 w-5" />
                  </span>
                  <Interruptor ligado={s.ativa} acao={alternarSkill.bind(null, s.id, !s.ativa)} rotulo={tr("Ligar {0}", nome)} />
                </div>
                <Link href={`/skills/${s.slug}`} className="mt-5 block after:absolute after:inset-0 after:content-['']">
                  <h2 className="text-[19px] leading-snug">{nome}</h2>
                </Link>
                <p className="mt-2 line-clamp-3 flex-1 text-[15px] leading-relaxed text-tinta-2">{s.descricao ? tr(s.descricao) : tr("Sem descrição.")}</p>
                <div className="mt-5 flex items-center justify-between border-t border-linha pt-3.5 text-[14px] text-tinta-2">
                  <span>{ORIGEM[s.origem] ?? s.origem}</span>
                  <span className="num">{Math.max(1, Math.round(s.conteudo.split(/\s+/).length / 220))} min</span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vazio icone="skills" titulo={tr("Nenhuma skill ainda")} />
      )}
    </>
  );
}
