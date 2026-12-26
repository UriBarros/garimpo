import { tr } from "@/lib/i18n";
import { novoUsuario, removerUsuario, salvarConta, salvarSistema, trocarSenha } from "@/acoes/material";
import { Confirmar, Enviar, Form } from "@/components/cliente";
import { Expansivel, Gaveta } from "@/components/gaveta";
import { FormRegiao } from "@/components/regiao";
import { Avatar, Cabecalho, Campo } from "@/components/ui";
import { configGeral } from "@/lib/config";
import { db, ehSqlite } from "@/lib/db";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Conta e sistema"); } };

export default async function Conta() {
  const eu = await exigirUsuario();
  const [geral, usuarios] = await Promise.all([configGeral(), db.usuario.findMany({ orderBy: { criadoEm: "asc" }, select: { id: true, nome: true, email: true } })]);
  return (
    <div className="mx-auto max-w-[860px]">
      <Cabecalho titulo={eu.nome} />

      <h2 className="mb-3 text-[22px] font-medium">{tr("Você")}</h2>
      <div className="flex flex-col gap-3">
        <Expansivel icone="usuario" titulo={tr("Nome e e-mail")}>
          <Form acao={salvarConta} fecharAoSalvar className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo={tr("Nome")}>
              <input name="nome" defaultValue={eu.nome} className="campo" />
            </Campo>
            <Campo rotulo={tr("E-mail de acesso")}>
              <input name="email" type="email" defaultValue={eu.email} className="campo" />
            </Campo>
            <div className="sm:col-span-2">
              <Enviar>{tr("Salvar")}</Enviar>
            </div>
          </Form>
        </Expansivel>
        <Expansivel icone="cadeado" titulo={tr("Senha")} acao={tr("Trocar")}>
          <Form acao={trocarSenha} limparAoSalvar className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo={tr("Senha atual")}>
              <input name="atual" type="password" className="campo" autoComplete="current-password" />
            </Campo>
            <Campo rotulo={tr("Senha nova")} dica={tr("8 caracteres ou mais.")}>
              <input name="nova" type="password" className="campo" autoComplete="new-password" minLength={8} />
            </Campo>
            <div className="sm:col-span-2">
              <Enviar>{tr("Trocar senha")}</Enviar>
            </div>
          </Form>
        </Expansivel>
      </div>

      <h2 className="mb-3 mt-8 text-[22px] font-medium">{tr("Sistema")}</h2>
      <div className="flex flex-col gap-3">
        <Expansivel icone="bussola" titulo={tr("Idioma, país e moeda")}>
          <FormRegiao />
        </Expansivel>
        <Expansivel icone="brilho" titulo={tr("Nome e endereço")}>
          <Form acao={salvarSistema} fecharAoSalvar className="flex flex-col gap-4">
            <Campo rotulo={tr("Nome do sistema")}>
              <input name="nomeSistema" defaultValue={geral.nomeSistema} className="campo" />
            </Campo>
            <Campo rotulo={tr("Endereço público")} dica={tr("Onde o sistema está no ar. Vai nos links de prévia, pagamento e webhooks.")}>
              <input name="appUrl" defaultValue={geral.appUrl} className="campo num text-[14px]" placeholder="https://garimpo.seudominio.com" />
            </Campo>
            <Campo rotulo={tr("Prévia fica no ar por (dias)")}>
              <input name="validade" type="number" min={1} max={365} defaultValue={geral.validadePreviaDias} className="campo num w-32" />
            </Campo>
            <div>
              <Enviar>{tr("Salvar")}</Enviar>
            </div>
          </Form>
        </Expansivel>
        <div className="caixa flex items-center gap-3.5 folga-x py-4">
          <span className="icone-chip icone-chip-sm">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <ellipse cx="12" cy="5" rx="8" ry="3" />
              <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
            </svg>
          </span>
          <p className="display min-w-0 flex-1 text-[16px]">{tr("Banco de dados")}</p>
          <span className="text-[14px] text-tinta-2">{ehSqlite() ? tr("SQLite, na pasta dados/") : "Postgres"}</span>
        </div>
      </div>

      <div className="mb-3 mt-8 flex items-center justify-between">
        <h2 className="text-[22px] font-medium">{tr("Quem entra no painel")}</h2>
        <Gaveta rotulo={tr("Adicionar pessoa")} botao="btn btn-linha btn-sm" icone="mais" titulo={tr("Adicionar pessoa")}>
          <Form acao={novoUsuario} fecharAoSalvar className="flex flex-col gap-4">
            <Campo rotulo={tr("Nome")}>
              <input name="nome" className="campo" />
            </Campo>
            <Campo rotulo={tr("E-mail")}>
              <input name="email" type="email" className="campo" />
            </Campo>
            <Campo rotulo={tr("Senha inicial")}>
              <input name="senha" type="password" className="campo" autoComplete="new-password" />
            </Campo>
            <Enviar className="btn btn-acao btn-lg">{tr("Adicionar")}</Enviar>
          </Form>
        </Gaveta>
      </div>
      <ul className="caixa divide-y divide-linha">
        {usuarios.map((u) => (
          <li key={u.id} className="flex items-center gap-3.5 folga-x py-3.5">
            <Avatar nome={u.nome} tamanho={36} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{u.nome}</span>
              <span className="block truncate text-[13px] text-tinta-2">{u.email}</span>
            </span>
            {u.id === eu.id ? (
              <span className="selo">{tr("você")}</span>
            ) : (
              <form action={removerUsuario.bind(null, u.id)}>
                <Confirmar>{tr("Remover")}</Confirmar>
              </form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
