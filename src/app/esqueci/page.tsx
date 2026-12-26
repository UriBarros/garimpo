import { tr } from "@/lib/i18n";
import Link from "next/link";

import { pedirNovaSenha } from "@/acoes/acesso";
import { Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { Campo } from "@/components/ui";
import { configGeral } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { get title() { return tr("Esqueci a senha"); } };

export default async function Esqueci() {
  const { nomeSistema } = await configGeral();
  return (
    <TelaAcesso nomeSistema={nomeSistema} titulo={tr("Trocar a senha")}>
      <Form acao={pedirNovaSenha} className="flex flex-col gap-4">
        <Campo rotulo={tr("E-mail da conta")} dica={tr("Sem e-mail configurado, o link aparece no terminal.")}>
          <input name="email" type="email" className="campo" autoComplete="email" required autoFocus />
        </Campo>
        <Enviar className="btn btn-acao btn-lg mt-2">{tr("Mandar o link")}</Enviar>
        <Link href="/entrar" className="link self-center text-[15px]">
          {tr("Voltar para entrar")}
        </Link>
      </Form>
    </TelaAcesso>
  );
}
