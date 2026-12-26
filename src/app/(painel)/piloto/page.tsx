import { local, relogio, tr } from "@/lib/i18n";
import Link from "next/link";

import { alternarPiloto, salvarPiloto } from "@/acoes/piloto";
import { Enviar, Form } from "@/components/cliente";
import { Aberturas, LigarPiloto, Retomadas } from "@/components/piloto";
import { CampoPais } from "@/components/regiao";
import { Cabecalho } from "@/components/ui";
import { MINIMO, oQueFunciona, type Linha } from "@/lib/aprendido";
import { db } from "@/lib/db";
import { listarProdutos, produtoEmFoco, ramosDe } from "@/lib/produtos";
import { lerPiloto, situacaoPiloto } from "@/lib/piloto";
import { SLUG_MISTURA } from "@/lib/previas";
import { garantirModelosProntos } from "@/lib/semente";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Piloto automático"); } };

const nomeDoPasso = (n: number) => (n ? tr("Retomada {0}", n) : tr("Primeira mensagem"));
const dataHora = (d: Date) => new Intl.DateTimeFormat(local(), { timeZone: relogio(), day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);

export default async function Piloto() {
  await exigirUsuario();
  await garantirModelosProntos();
  const [c, s, a, modelos] = await Promise.all([lerPiloto(), situacaoPiloto(), oQueFunciona(), db.modelo.findMany({ where: { ativo: true }, orderBy: { atualizadoEm: "desc" }, select: { id: true, nome: true, slug: true } })]);
  const [produtos, foco] = await Promise.all([listarProdutos(true), produtoEmFoco()]);
  const vende = produtos.find((p) => p.id === c.produtoId) ?? foco;
  const veio = [
    { nome: tr("Achou hoje"), n: s.achadosHoje, de: c.porDia },
    { nome: tr("Esperam seu ok"), n: s.rascunhos, href: "/" },
    { nome: tr("Saíram hoje"), n: s.enviadasHoje },
    { nome: tr("Responderam"), n: s.responderam, de: s.total || undefined, href: "/conversas" },
  ];
  return (
    <div className="pl">
      <Cabecalho titulo={c.ligado ? tr("Garimpando sozinho") : tr("Piloto automático")} acoes={<LigarPiloto ligado={c.ligado} acao={alternarPiloto} />} />

      {c.parada && !c.ligado && <p className="pl-aviso">{tr("Ele se desligou sozinho. {0}", c.parada)}</p>}
      {c.ligado && c.busca.aviso && <p className="pl-aviso">{c.busca.aviso}</p>}

      <ol className="pl-veio">
        {veio.map((v) => {
          const miolo = (
            <>
              <strong>
                {v.n}
                {v.de !== undefined && <small>{tr("de {0}", v.de)}</small>}
              </strong>
              <span>{v.nome}</span>
            </>
          );
          return <li key={v.nome}>{v.href && v.n ? <Link href={v.href}>{miolo}</Link> : <div>{miolo}</div>}</li>;
        })}
      </ol>

      <Form acao={salvarPiloto} className="pl-forma">
        <section>
          <h3>{tr("O que vender e para quem")}</h3>
          {produtos.length ? (
            <label>
              {tr("Produto")}
              <select key={c.produtoId} name="produtoId" defaultValue={c.produtoId ?? ""} className="campo">
                <option value="">{tr("O que estiver em foco{0}", foco ? ` (${foco.nome})` : "")}</option>
                {produtos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <Link href="/produtos" className="btn btn-acao">
              {tr("Cadastrar o que você vende")}
            </Link>
          )}
          <label>
            {tr("País")}
            <CampoPais key={c.pais} valor={c.cidades.length ? c.pais : undefined} />
          </label>
          <div className="pl-duas">
            <label>
              {tr("Ramos, um por linha")}
              <textarea name="nichos" rows={3} key={c.nichos.join() || vende?.id} defaultValue={(c.nichos.length ? c.nichos : ramosDe(vende)).join("\n")} className="campo" placeholder={tr("oficina mecânica\npet shop")} />
            </label>
            <label>
              {tr("Cidades, uma por linha")}
              <textarea name="cidades" rows={3} defaultValue={c.cidades.join("\n")} className="campo" placeholder={tr("Uberlândia, MG\nPatrocínio, MG")} />
            </label>
          </div>
          <div className="pl-tres">
            <label>
              {tr("Novos por dia")}
              <input name="porDia" type="number" min={1} max={20} defaultValue={c.porDia} className="campo" />
            </label>
            <label>
              {tr("Nota mínima")}
              <input name="notaMin" type="number" min={0} max={5} step={0.1} defaultValue={c.notaMin} className="campo" />
            </label>
            <label className="pl-marca">
              <input name="semSite" type="checkbox" defaultChecked={c.nichos.length ? c.semSite : !!vende?.semSite} />{" "}{tr("Só quem não tem site")}
            </label>
          </div>
          <label>
            {tr("Página que ele manda")}
            <select key={c.modeloId} name="modeloId" defaultValue={c.modeloId ?? ""} className="campo">
              <option value="">{tr("A do produto")}</option>
              {modelos.filter((m) => m.slug !== SLUG_MISTURA).map((m) => (
                <option key={m.id} value={m.id}>
                  {tr(m.nome)}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="pl-modo">
            <legend>{tr("Quem aperta enviar")}</legend>
            <label>
              <input type="radio" name="modo" value="rascunho" defaultChecked={c.modo !== "automatico"} />
              <span>
                <b>{tr("Eu")}</b>{" "}{tr("Deixa pronta em Hoje")}
              </span>
            </label>
            <label>
              <input type="radio" name="modo" value="automatico" defaultChecked={c.modo === "automatico"} />
              <span>
                <b>{tr("O piloto")}</b>{" "}{tr("Envia sozinho, uma por vez")}
              </span>
            </label>
          </fieldset>
        </section>
        <section>
          <h3>{tr("O que dizer")}</h3>
          <p className="pl-dica">
            <code>{"{nome}"}</code> <code>{"{cidade}"}</code> <code>{"{ramo}"}</code> <code>{"{produto}"}</code> <code>{"{preco}"}</code> <code>{"{link}"}</code>
          </p>
          <Aberturas iniciais={c.aberturas} />
          <h3 className="mt-7">{tr("E se não responder")}</h3>
          <Retomadas iniciais={c.retomadas} />
        </section>
        <div className="pl-salva">
          <Enviar className="btn btn-acao btn-lg">{tr("Salvar")}</Enviar>
        </div>
      </Form>

      {s.proximos.length > 0 && (
        <section className="pl-parte">
          <h3>{tr("Próximos passos")}</h3>
          <ul className="pl-fila">
            {s.proximos.map((p) => (
              <li key={p.id}>
                <Link href={`/negocios/${p.negocioId}`}>{p.nome}</Link>
                <span>{nomeDoPasso(p.passo)}</span>
                <span className={p.falhou ? "text-erro" : ""}>{p.motivo ?? dataHora(p.rodarEm)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="pl-parte">
        <h3>{tr("O que dá resposta")}</h3>
        {a.total.contatados ? (
          <>
            <div className="pl-tabelas">
              <Tabela nome={tr("Por produto")} linhas={a.produto} />
              <Tabela nome={tr("Por ramo")} linhas={a.ramo} />
              <Tabela nome={tr("Por cidade")} linhas={a.cidade} />
              <Tabela nome={tr("Por página")} linhas={a.modelo} />
              <Tabela nome={tr("Por primeira mensagem")} linhas={a.mensagem} />
            </div>
          </>
        ) : (
          <p className="pl-dica">{tr("Aparece um dia depois do primeiro contato.")}</p>
        )}
      </section>
    </div>
  );
}

function Tabela({ nome, linhas }: { nome: string; linhas: Linha[] }) {
  if (!linhas.length) return null;
  return (
    <div>
      <h4>{nome}</h4>
      <ul>
        {linhas.slice(0, 5).map((l) => {
          const p = Math.round((l.responderam / l.contatados) * 100);
          return (
            <li key={l.chave} className={l.contatados < MINIMO ? "is-pouco" : ""}>
              <span title={l.chave}>{l.chave}</span>
              <i style={{ width: `${Math.max(2, p)}%` }} />
              <b>
                {tr("{0} de {1}", l.responderam, l.contatados)}
              </b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
