import { local, simboloMoeda, tr } from "@/lib/i18n";
import { Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ajustarTrava, ligarTrava } from "@/acoes/travas";
import { Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Icone, type NomeIcone } from "@/components/icones";
import { Interruptor } from "@/components/interruptor";
import { Abas, Cabecalho, Campo } from "@/components/ui";
import { ABAS_TRAVAS } from "@/lib/abas";
import { enviosDeHoje } from "@/lib/conversa";
import { cotacao, gastoDeHojeUsd, lerPrecos, moedaDoCusto } from "@/lib/custos";
import { db } from "@/lib/db";
import { inicioDoDia } from "@/lib/regras";
import { exigirUsuario } from "@/lib/sessao";
import { dentroDoHorario, lerTravas, type IdTrava } from "@/lib/travas";

export const metadata = { get title() { return tr("Travas"); } };

/** Domingo a sábado, no idioma da tela (4 de janeiro de 2026 foi um domingo). */
const nomesDosDias = () => Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 0, 4 + i)).toLocaleDateString(local(), { weekday: "short", timeZone: "UTC" }).replace(".", ""));
const brl = (n: number) => n.toLocaleString(local(), { style: "currency", currency: moedaDoCusto() });

/** Uma trava por linha: o que é, como está agora, ajustar e a chave de ligar. */
function Trava({ id, ligado, titulo, icone, agora, children }: { id: IdTrava; ligado: boolean; titulo: string; icone: NomeIcone; agora: ReactNode; children?: ReactNode }) {
  return (
    <li className={ligado ? "" : "is-off"}>
      <Icone nome={icone} className="h-5 w-5" />
      <h3>{titulo}</h3>
      <p>{ligado ? agora : tr("Desligada")}</p>
      <span className="tv-ajuste">
        {children && (
          <Gaveta rotulo={tr("Ajustar")} icone={null} botao="btn btn-fantasma btn-sm" titulo={titulo}>
            <Form acao={ajustarTrava.bind(null, id)} fecharAoSalvar className="flex flex-col gap-4">
              {children}
              <Enviar className="btn btn-acao btn-lg">{tr("Salvar")}</Enviar>
            </Form>
          </Gaveta>
        )}
        <Interruptor ligado={ligado} acao={ligarTrava.bind(null, id, !ligado)} rotulo={`${ligado ? tr("Desligar") : tr("Ligar")} ${titulo}`} />
      </span>
    </li>
  );
}

function Grupo({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <section className="tv-grupo hachura">
      <h2>{nome}</h2>
      <ul>{children}</ul>
    </section>
  );
}

const sempre = () => [tr("Lista negra"), tr("Pediu para parar"), tr("Pediu uma pessoa"), tr("Robô de atendimento")];

export default async function PaginaTravas() {
  await exigirUsuario();
  const [t, hoje, iaHoje, usd, precos] = await Promise.all([
    lerTravas(),
    enviosDeHoje(),
    db.evento.count({ where: { porIa: true, tipo: "MENSAGEM_ENVIADA", criadoEm: { gte: inicioDoDia() } } }),
    gastoDeHojeUsd(),
    lerPrecos(),
  ]);
  const gastoReais = usd * cotacao(precos);
  const ligadas = Object.values(t).filter((x) => x.ligado).length;
  const noHorario = dentroDoHorario(t.horario);

  return (
    <>
      <Cabecalho titulo={tr("{0} de {1} travas ligadas", ligadas, Object.keys(t).length)} abas={<Abas itens={ABAS_TRAVAS} atual="/travas" rotulo={tr("Travas")} />} />

      <Grupo nome={tr("Envio")}>
        <Trava id="pausa" ligado={t.pausa.ligado} icone="escudo" titulo={tr("Pausar os robôs")} agora={tr("Nada sai sozinho")} />
        <Trava id="modoTeste" ligado={t.modoTeste.ligado} icone="alvo" titulo={tr("Modo teste")} agora={tr("Só para {0} {1}", t.modoTeste.numeros.length, t.modoTeste.numeros.length === 1 ? tr("número") : tr("números"))}>
          <Campo rotulo={tr("Números de teste")} dica={tr("Um por linha, com DDD.")}>
            <textarea name="numeros" rows={3} className="campo num text-[14px]" defaultValue={t.modoTeste.numeros.join("\n")} />
          </Campo>
        </Trava>
        <Trava id="aquecimento" ligado={t.aquecimento.ligado} icone="aquecedor" titulo={tr("Aquecedor")} agora={<Link href="/aquecedor" className="link">{tr("Ver a jornada")}</Link>} />
        <Trava id="limiteDia" ligado={t.limiteDia.ligado} icone="relogio" titulo={tr("Limite por dia")} agora={tr("{0} de {1} hoje", hoje, t.limiteDia.valor)}>
          <Campo rotulo={tr("Mensagens por dia")}>
            <input name="valor" type="number" min={1} max={1000} defaultValue={t.limiteDia.valor} className="campo num" />
          </Campo>
        </Trava>
        <Trava id="espacamento" ligado={t.espacamento.ligado} icone="repetir" titulo={tr("Intervalo entre contatos")} agora={`${Math.round(t.espacamento.minSeg / 60)} a ${Math.round(t.espacamento.maxSeg / 60)} min`}>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo={tr("Mínimo (s)")}>
              <input name="minSeg" type="number" min={30} defaultValue={t.espacamento.minSeg} className="campo num" />
            </Campo>
            <Campo rotulo={tr("Máximo (s)")}>
              <input name="maxSeg" type="number" min={30} defaultValue={t.espacamento.maxSeg} className="campo num" />
            </Campo>
          </div>
        </Trava>
        <Trava id="horario" ligado={t.horario.ligado} icone="relogio" titulo={tr("Horário")} agora={tr("{0} às {1}, {2}{3}", t.horario.inicio, t.horario.fim, t.horario.dias.map((d) => nomesDosDias()[d]).join(", "), noHorario ? "" : tr(". Agora está fora"))}>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo={tr("Das")}>
              <input name="inicio" type="time" defaultValue={t.horario.inicio} className="campo num" />
            </Campo>
            <Campo rotulo={tr("Até")}>
              <input name="fim" type="time" defaultValue={t.horario.fim} className="campo num" />
            </Campo>
          </div>
          <fieldset className="flex flex-wrap gap-1.5">
            <legend className="mb-1.5 text-[13px] font-semibold text-tinta-2">{tr("Dias")}</legend>
            {nomesDosDias().map((d, i) => (
              <label key={d} className="cursor-pointer rounded-full border border-linha px-3 py-1 text-[13px] has-[:checked]:border-acao has-[:checked]:bg-acao has-[:checked]:text-acao-texto">
                <input type="checkbox" name="dias" value={i} defaultChecked={t.horario.dias.includes(i)} className="sr-only" />
                {d}
              </label>
            ))}
          </fieldset>
        </Trava>
      </Grupo>

      <Grupo nome={tr("IA nas conversas")}>
        <Trava id="iaPorConversa" ligado={t.iaPorConversa.ligado} icone="conversas" titulo={tr("Mensagens por conversa")} agora={tr("Até {0} por dia", t.iaPorConversa.valor)}>
          <Campo rotulo={tr("Por conversa, por dia")}>
            <input name="valor" type="number" min={1} max={50} defaultValue={t.iaPorConversa.valor} className="campo num" />
          </Campo>
        </Trava>
        <Trava id="iaPorDia" ligado={t.iaPorDia.ligado} icone="robo" titulo={tr("Mensagens por dia")} agora={tr("{0} de {1} hoje", iaHoje, t.iaPorDia.valor)}>
          <Campo rotulo={tr("Total por dia")}>
            <input name="valor" type="number" min={1} max={1000} defaultValue={t.iaPorDia.valor} className="campo num" />
          </Campo>
        </Trava>
        <Trava id="iaAtraso" ligado={t.iaAtraso.ligado} icone="relogio" titulo={tr("Espera antes de responder")} agora={`${t.iaAtraso.minSeg} a ${t.iaAtraso.maxSeg} s`}>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo={tr("Mínimo (s)")}>
              <input name="minSeg" type="number" min={5} defaultValue={t.iaAtraso.minSeg} className="campo num" />
            </Campo>
            <Campo rotulo={tr("Máximo (s)")}>
              <input name="maxSeg" type="number" min={5} defaultValue={t.iaAtraso.maxSeg} className="campo num" />
            </Campo>
          </div>
        </Trava>
        <Trava id="teto" ligado={t.teto.ligado} icone="dinheiro" titulo={tr("Teto de gasto por dia")} agora={tr("{0} de {1} hoje", brl(gastoReais), brl(t.teto.reaisDia))}>
          <Campo rotulo={tr("Teto por dia ({0})", simboloMoeda(moedaDoCusto()))}>
            <input name="reaisDia" type="number" step="0.5" min={0.5} defaultValue={t.teto.reaisDia} className="campo num" />
          </Campo>
        </Trava>
      </Grupo>

      <section className="tv-grupo">
        <h2>{tr("Sempre ligadas")}</h2>
        <p className="tv-sempre">
          {sempre().map((x) => (
            <span key={x}>
              <Lock className="h-4 w-4" aria-hidden /> {x}
            </span>
          ))}
        </p>
      </section>
    </>
  );
}
