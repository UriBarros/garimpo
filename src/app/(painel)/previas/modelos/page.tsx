import { tr } from "@/lib/i18n";
import Link from "next/link";

import { Icone } from "@/components/icones";
import { Abas, Cabecalho, Vazio } from "@/components/ui";
import { ABAS_PAGINAS } from "@/lib/abas";
import { db } from "@/lib/db";
import { garantirModelosProntos } from "@/lib/semente";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Modelos"); } };

export default async function Modelos() {
  await exigirUsuario();
  await garantirModelosProntos();
  const modelos = await db.modelo.findMany({ orderBy: { atualizadoEm: "desc" }, include: { _count: { select: { previas: true } } } });
  return (
    <>
      <Cabecalho
        titulo={`${modelos.length} ${modelos.length === 1 ? tr("modelo") : tr("modelos")}`}
        abas={<Abas itens={ABAS_PAGINAS} atual="/previas/modelos" rotulo={tr("Páginas")} />}
        acoes={
          <>
            <Link href="/previas/criar" className="btn btn-acao">
              <Icone nome="brilho" />{" "}{tr("Criar modelo")}
            </Link>
            <Link href="/previas/modelos/novo" className="btn btn-linha">
              <Icone nome="upload" />{" "}{tr("Importar HTML")}
            </Link>
          </>
        }
      />
      {modelos.length ? (
        <ul className="escalonado grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {modelos.map((m) => {
            return (
              <li key={m.id} className="caixa caixa-viva relative flex flex-col overflow-hidden">
                <div className="relative h-[190px] overflow-hidden border-b border-linha bg-white">
                  <iframe src={`/ver-modelo/${m.id}`} title={tr("Miniatura de {0}", tr(m.nome))} sandbox="" loading="lazy" tabIndex={-1} className="pointer-events-none absolute left-0 top-0 h-[680px] w-[1440px] origin-top-left scale-[0.27] border-0 bg-white" />
                </div>
                <div className="flex flex-1 flex-col gap-1 p-4">
                  <Link href={m.receita ? `/previas/criar?m=${m.id}` : `/previas/modelos/${m.id}`} className="display text-[19px] after:absolute after:inset-0 after:content-['']">
                    {tr(m.nome)}
                  </Link>
                  <p className="text-[14px] text-tinta-2">
                    {m._count.previas} {m._count.previas === 1 ? tr("página") : tr("páginas")}
                    {!m.ativo && " · desligado"}
                  </p>
                  {m.receita && (
                    <Link href={`/previas/modelos/${m.id}`} className="link relative z-10 mt-1 w-fit text-[14px]">
                      {tr("Desligar ou apagar")}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vazio titulo={tr("Nenhum modelo")} acao={<Link href="/previas/modelos/novo" className="btn btn-acao">{tr("Importar HTML")}</Link>} />
      )}
    </>
  );
}
