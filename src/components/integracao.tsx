import { tr } from "@/lib/i18n";
import { Check, ExternalLink } from "lucide-react";
import Link from "next/link";

import { ativarConexao, removerConexao, salvarConexao } from "@/acoes/conexoes";
import { Confirmar, Copiar, Enviar, Form } from "@/components/cliente";
import { Expansivel } from "@/components/gaveta";
import { GuiaTokenCloudflare } from "@/components/guia-cloudflare";
import { BotaoTestar } from "@/components/testar";
import { LogoMarca } from "@/components/marcas";
import { Campo } from "@/components/ui";
import { grupo as pegarGrupo, type GrupoId } from "@/lib/catalogo";
import type { ResumoCampo } from "@/lib/config";

type Resumo = { ativo: string | null; provedores: Record<string, Record<string, ResumoCampo>> };

export function SiglaProvedor({ id, tamanho = 40 }: { id: string; tamanho?: number }) {
  return <LogoMarca id={id} tamanho={tamanho} />;
}

/** Escolher provedor + chaves (num card fechado) + testar. Usado em Conexões e na instalação. */
export function Integracao({ grupoId, resumo, escolhido, hrefDe, proximo, webhooks, aberto = false, simples = false }: { /** Na primeira conta: o que já está ligado não mostra endereço nem chave. */ simples?: boolean;  grupoId: GrupoId; resumo: Resumo; escolhido?: string; hrefDe: (p: string) => string; proximo?: string; webhooks?: Record<string, string[]>; aberto?: boolean }) {
  const g = pegarGrupo(grupoId);
  const atual = g.provedores.find((p) => p.id === (escolhido ?? resumo.ativo)) ?? g.provedores[0];
  const salvo = resumo.provedores[atual.id];
  // No Rastro não existe "a" fonte ativa: todas as salvas buscam juntas e os repetidos viram um.
  const todasJuntas = grupoId === "rastro";
  const ligado = todasJuntas ? !!salvo : resumo.ativo === atual.id;

  return (
    <div className="flex flex-col gap-6">
      {g.multiplo && (
        <div role="tablist" aria-label={g.pergunta} className="escalonado grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {g.provedores.map((p) => {
            const sel = p.id === atual.id;
            const emUso = todasJuntas ? !!resumo.provedores[p.id] : resumo.ativo === p.id;
            return (
              <Link
                key={p.id}
                href={hrefDe(p.id)}
                role="tab"
                aria-selected={sel}
                scroll={false}
                className={`caixa caixa-viva hachura relative flex flex-col gap-3 p-4 ${sel ? "border-acao shadow-[0_0_0_1px_var(--acao),var(--sombra-alta)]" : ""}`}
              >
                <span className="flex items-center justify-between">
                  <SiglaProvedor id={p.id} tamanho={36} />
                  {emUso ? (
                    <span className="selo selo-ok">
                      <Check className="h-3 w-3" />{" "}{tr("em uso")}
                    </span>
                  ) : resumo.provedores[p.id] ? (
                    <span className="selo">{tr("salvo")}</span>
                  ) : null}
                </span>
                <span className="display block text-[18px]">{p.nome}</span>
              </Link>
            );
          })}
        </div>
      )}

      <section className="caixa p-5 sm:p-6">
        <div className="flex flex-wrap items-start gap-4">
          <SiglaProvedor id={atual.id} tamanho={48} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[24px]">{atual.nome}</h3>
              {ligado ? <span className="selo selo-ok">{tr("ligado")}</span> : salvo ? <span className="selo">{tr("salvo, não está em uso")}</span> : <span className="selo selo-alerta">{tr("não configurado")}</span>}
            </div>
            {atual.ondePegar && (
              <a href={atual.ondePegar.link} target="_blank" rel="noreferrer" className="link mt-2 inline-flex items-center gap-1 text-[13px]">
                {tr("Onde pegar: {0}", atual.ondePegar.texto)}{" "}<ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {salvo && !ligado && !todasJuntas && (
              <form action={ativarConexao.bind(null, grupoId, atual.id)}>
                <button className="btn btn-acao btn-sm">{tr("Usar este")}</button>
              </form>
            )}
            {salvo && <BotaoTestar grupo={grupoId} provedor={atual.id} />}
          </div>
        </div>

        {salvo && !simples && (
          <dl className="mt-5 grid gap-x-6 gap-y-3 rounded-xl bg-rebaixo/60 p-4 sm:grid-cols-2">
            {atual.campos.map((c) => (
              <div key={c.id} className="min-w-0">
                <dt className="text-[13px] text-tinta-2">{c.rotulo}</dt>
                <dd className={`truncate text-[14px] ${c.secreto ? "num" : ""}`}>{salvo[c.id]?.preenchido ? salvo[c.id].mostra : <span className="text-tinta-2">—</span>}</dd>
              </div>
            ))}
          </dl>
        )}

        {!simples && webhooks?.[atual.id] && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-linha-forte px-4 py-3">
            <span className="text-[13px] font-semibold text-tinta-2">{tr("Webhook")}</span>
            <code className="font-mono min-w-0 flex-1 truncate text-[13px]">{webhooks[atual.id][0]}</code>
            <Copiar texto={webhooks[atual.id][0]} />
            {atual.webhook && <p className="w-full text-[13px] text-tinta-2">{atual.webhook}</p>}
          </div>
        )}
        {atual.servico && !simples && (
          <p className="mt-4 text-[13px] text-tinta-2">
            {tr("Roda com o serviço")}{" "}<code className="kbd">{atual.servico}</code>. <code className="kbd">npm run tudo</code>{" "}{tr("sobe tudo junto.")}
          </p>
        )}
      </section>

      {atual.id === "cloudflare_pages" && (
        <Expansivel icone="livro" titulo={tr("Como criar o token (passo a passo)")} acao={tr("Ver")} aberto={!salvo}>
          <GuiaTokenCloudflare />
        </Expansivel>
      )}

      {!(simples && ligado) && (
      <Expansivel
        key={atual.id}
        icone="cadeado"
        titulo={salvo ? tr("Trocar as chaves") : tr("Configurar {0}", atual.nome)}
        acao={salvo ? tr("Editar") : tr("Configurar")}
        aberto={aberto && !salvo}
      >
        <Form acao={salvarConexao.bind(null, grupoId, atual.id)}>
          {proximo && <input type="hidden" name="proximo" value={proximo} />}
          <div className="grid gap-4 md:grid-cols-2">
            {atual.campos.map((c) =>
              c.tipo === "booleano" ? (
                <label key={c.id} className="flex items-center gap-2.5 self-end pb-2.5 text-[14px]">
                  <input type="checkbox" name={c.id} defaultChecked={salvo?.[c.id]?.mostra === "true"} className="h-4 w-4 accent-[var(--acao)]" />
                  {c.rotulo}
                </label>
              ) : (
                <Campo key={c.id} rotulo={<>{c.rotulo}{c.opcional && <span className="font-normal text-tinta-2">{" "}{tr("· opcional")}</span>}</>} dica={c.secreto && salvo?.[c.id]?.preenchido ? tr("Guardado ({0}). Vazio = manter.", salvo[c.id].mostra) : c.dica}>
                  <input
                    name={c.id}
                    type={c.secreto ? "password" : c.tipo === "url" ? "url" : "text"}
                    className={`campo ${c.secreto ? "num text-[14px]" : ""}`}
                    defaultValue={c.secreto ? "" : (salvo?.[c.id]?.mostra ?? "")}
                    placeholder={c.secreto && salvo?.[c.id]?.preenchido ? salvo[c.id].mostra : c.exemplo}
                    autoComplete="off"
                    spellCheck={false}
                    list={c.sugestoes ? `sug-${grupoId}-${atual.id}-${c.id}` : undefined}
                  />
                  {c.sugestoes && (
                    <datalist id={`sug-${grupoId}-${atual.id}-${c.id}`}>
                      {c.sugestoes.map((x) => (
                        <option key={x} value={x} />
                      ))}
                    </datalist>
                  )}
                </Campo>
              ),
            )}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <Enviar>{ligado ? tr("Salvar e testar") : tr("Salvar, ligar e testar")}</Enviar>
          </div>
        </Form>
        {salvo && (
          <form action={removerConexao.bind(null, grupoId, atual.id)} className="mt-5 border-t border-linha pt-4">
            <Confirmar>{tr("Apagar as chaves deste provedor")}</Confirmar>
          </form>
        )}
      </Expansivel>
      )}
    </div>
  );
}
