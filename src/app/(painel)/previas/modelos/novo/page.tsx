import { tr } from "@/lib/i18n";
import { criarModelo } from "@/acoes/material";
import { Enviar, Form } from "@/components/cliente";
import { ImportarHtml } from "@/components/importar-html";
import { Cabecalho, Campo } from "@/components/ui";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Importar modelo"); } };

export default async function NovoModelo() {
  await exigirUsuario();
  return (
    <>
      <Cabecalho titulo={tr("Importar modelo")} voltar={{ href: "/previas/modelos", texto: tr("Modelos") }} />
      <Form acao={criarModelo} className="caixa mx-auto max-w-[760px] folga">
        <div className="flex flex-col gap-5">
          <Campo rotulo={tr("Nome do modelo")}>
            <input name="nome" className="campo" placeholder={tr("Ex.: Clínica, tons claros")} required />
          </Campo>
          <ImportarHtml />
          <div>
            <Enviar>{tr("Importar e escolher as variáveis")}</Enviar>
          </div>
        </div>
      </Form>
    </>
  );
}
