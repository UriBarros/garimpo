import { redirect } from "next/navigation";

import { instalar } from "@/acoes/acesso";
import { Enviar, Form } from "@/components/cliente";
import { MolduraComeco, Ola, Seguir, Titulo, Trilha } from "@/components/comeco";
import { FundoGarimpo } from "@/components/fundo-garimpo";
import { Campo } from "@/components/ui";
import { jaEscolheuIdioma, lerComeco } from "@/lib/comeco";
import { passosDoComeco } from "@/lib/passos";
import { instalado } from "@/lib/config";
import { tr } from "@/lib/i18n";
import { periodoDoDia } from "@/lib/periodo";

export const dynamic = "force-dynamic";
export const metadata = { get title() { return tr("Começar"); } };

/** O servidor decide o passo: idioma, seguir no X e só então a conta. */
export default async function Instalar() {
  if (await instalado()) redirect("/entrar");
  const [idioma, { seguiuEm }] = await Promise.all([jaEscolheuIdioma(), lerComeco()]);
  const passo = !idioma ? 0 : !seguiuEm ? 1 : 2;
  return (
    <div className={`painel is-${periodoDoDia()} min-h-[100svh]`}>
      <FundoGarimpo />
      <MolduraComeco semIdioma={!passo} trilha={passo ? <Trilha passos={passosDoComeco().map((p) => p.nome)} atual={passo} /> : null}>
        {passo === 0 && <Ola />}
        {passo === 1 && <Seguir jaSeguiu={false} />}
        {passo === 2 && (
          <div className="co-passo">
            <Titulo>{tr("Crie sua conta")}</Titulo>
            <Form acao={instalar} className="co-caixa flex flex-col gap-4">
              <Campo rotulo={tr("Seu nome")}>
                <input name="nome" className="campo" autoComplete="name" required />
              </Campo>
              <Campo rotulo={tr("E-mail de acesso")}>
                <input name="email" type="email" className="campo" autoComplete="email" required />
              </Campo>
              <Campo rotulo={tr("Senha")} dica={tr("8 caracteres ou mais.")}>
                <input name="senha" type="password" className="campo" autoComplete="new-password" minLength={8} required />
              </Campo>
              <Enviar className="btn btn-acao btn-lg mt-2">{tr("Criar conta")}</Enviar>
            </Form>
          </div>
        )}
      </MolduraComeco>
    </div>
  );
}
