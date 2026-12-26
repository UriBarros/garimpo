import { tr } from "@/lib/i18n";
import Link from "next/link";

import { redefinirSenha } from "@/acoes/acesso";
import { Enviar, Form } from "@/components/cliente";
import { TelaAcesso } from "@/components/tela-acesso";
import { Campo } from "@/components/ui";
import { configGeral } from "@/lib/config";
import { sha256 } from "@/lib/cripto";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { get title() { return tr("Nova senha"); } };

export default async function Redefinir({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { nomeSistema } = await configGeral();
  const pedido = await db.tokenSenha.findUnique({ where: { hash: sha256(token) }, select: { usadoEm: true, expiraEm: true } });
  if (!pedido || pedido.usadoEm || pedido.expiraEm < new Date())
    return (
      <TelaAcesso nomeSistema={nomeSistema} titulo={tr("Link vencido ou já usado")}>
        <Link href="/esqueci" className="btn btn-acao btn-lg">
          {tr("Pedir outro")}
        </Link>
      </TelaAcesso>
    );
  return (
    <TelaAcesso nomeSistema={nomeSistema} titulo={tr("Nova senha")}>
      <Form acao={redefinirSenha} className="flex flex-col gap-4">
        <input type="hidden" name="token" value={token} />
        <Campo rotulo={tr("Senha nova")} dica={tr("8 caracteres ou mais.")}>
          <input name="senha" type="password" className="campo" autoComplete="new-password" minLength={8} required autoFocus />
        </Campo>
        <Enviar className="btn btn-acao btn-lg mt-2">{tr("Salvar e entrar")}</Enviar>
      </Form>
    </TelaAcesso>
  );
}
