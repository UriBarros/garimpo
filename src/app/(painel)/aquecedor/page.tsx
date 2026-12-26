import { tr } from "@/lib/i18n";
import { ArrowUpRight, CalendarDays, Check, Flame, Gauge, MessageCircleReply, Send } from "lucide-react";

import { ajustarTrava, entrarNoGrupo, ligarTrava, marcarPasso } from "@/acoes/travas";
import { Acampamento, Terreno, Trilha } from "@/components/cena-aquecedor";
import { Enviar, Form } from "@/components/cliente";
import { Gaveta } from "@/components/gaveta";
import { Interruptor } from "@/components/interruptor";
import { JornadaAquecedor } from "@/components/jornada-aquecedor";
import { Avatar, Campo } from "@/components/ui";
import { dataDoDia, DIAS_CONVERSA, GRUPOS_AQUECIMENTO, hojeLocal, JORNADA, limiteDoDia, passoDoGrupo, situacaoAquecimento } from "@/lib/aquecimento";
import { exigirUsuario } from "@/lib/sessao";
import { lerTravas } from "@/lib/travas";
import { whatsapp } from "@/lib/whatsapp";

export const metadata = { get title() { return tr("Aquecedor de número"); } };

const FASE = {
  quieto: { get titulo() { return tr("Hoje o chip descansa"); }, get texto() { return tr("Nenhum primeiro contato sai. Quem escrever para você pode ser respondido."); } },
  conversa: { get titulo() { return tr("Hoje é dia de conversar"); }, get texto() { return tr("Fale pelo celular com quem você conhece. Primeiro contato ainda não."); } },
  subindo: { get titulo() { return tr("Pode começar, devagar"); }, get texto() { return tr("Um primeiro contato a mais por dia, enquanto o pessoal responder."); } },
  pronto: { get titulo() { return tr("Chip aquecido"); }, get texto() { return tr("Chegou no seu limite por dia. O freio continua de olho."); } },
} as const;

const ARCO = "M12 92A78 78 0 0 1 168 92";

export default async function Aquecedor() {
  await exigirUsuario();
  const cfg = (await lerTravas()).aquecimento;
  const inicio = cfg.inicio || hojeLocal();
  const [s, cliente] = await Promise.all([situacaoAquecimento({ ...cfg, inicio }), whatsapp()]);
  const umClique = !!cliente?.entrarGrupo && (await cliente.situacao()).estado === "conectado";

  const ligado = cfg.ligado;
  const dia = ligado ? s.dia : 1;
  const limite = ligado ? s.limite : 0;
  const total = Math.max(21, Math.min(40, s.teto + 8));
  const rampa = Array.from({ length: total }, (_, i) => limiteDoDia(i + 1, s.teto));
  const fase = FASE[s.fase];
  // "Lista certa" vale sempre: quem marca o avanço são as quatro etapas com data.
  const atual = JORNADA.slice(0, 4).reduce((a, e, i) => (dia >= e.de ? i : a), 0);
  const semana = Array.from({ length: 7 }, (_, i) => ({ dia: dia + i, limite: limiteDoDia(dia + i, s.teto) }));
  const maiorSemana = Math.max(1, ...semana.map((d) => d.limite));
  const bolhas = s.contatados ? Math.round((s.responderam / s.contatados) * 10) : 0;
  const angulo = s.freio === "parado" ? 62 : s.freio === "metade" ? 0 : -62;

  return (
    <>
      <section className="aq-cena">
        <div className="aq-palco">
          <Terreno />
          <Acampamento dia={dia} aceso={ligado} calor={dia / total} />
          <div className="aq-barra">
            <a href="https://x.com/ottomktdigital" target="_blank" rel="noreferrer" className="aq-pilula">
              <Avatar nome={tr("Otto Ferreira")} tamanho={38} />
              <span>
                <small>{tr("Jornada do guia de")}</small>
                <strong>{tr("Otto Ferreira")}</strong>{" "}{tr("@ottomktdigital")}
              </span>
            </a>
            <div className="aq-pilula is-acoes">
              {ligado && <Interruptor ligado acao={ligarTrava.bind(null, "aquecimento", false)} rotulo={tr("Desligar o aquecedor")} />}
              <Gaveta rotulo={ligado ? tr("Desde {0}", dataDoDia(inicio, 1)) : tr("Data do chip")} icone="relogio" botao="" titulo={tr("Quando o número foi ativado?")}>
                <Form acao={ajustarTrava.bind(null, "aquecimento")} className="flex flex-col gap-4">
                  <Campo rotulo={tr("Ativado em")}>
                    <input name="inicio" type="date" max={hojeLocal()} defaultValue={inicio} className="campo num" />
                  </Campo>
                  <Enviar className="btn btn-acao btn-lg">{tr("Salvar")}</Enviar>
                </Form>
              </Gaveta>
            </div>
          </div>
          <div className="aq-titulo">
            <h2>{ligado ? fase.titulo : tr("Chip novo se esquenta")}</h2>
          </div>
          {!ligado && (
            <form action={ligarTrava.bind(null, "aquecimento", true)} className="aq-acender">
              <button className="aq-bt is-fogo">
                <Flame size={19} aria-hidden />{" "}{tr("Acender o fogo")}
              </button>
            </form>
          )}
          <Trilha rampa={rampa} dia={dia} aceso={ligado} rotulos={rampa.map((_, i) => tr("Dia {0}, {1}", i + 1, dataDoDia(inicio, i + 1)))} />
        </div>

        <div className="aq-cards">
          <article className="aq-card">
            <h3>
              <i>
                <Send size={17} strokeWidth={1.8} aria-hidden />
              </i>
              {tr("Primeiros contatos hoje")}
            </h3>
            <div className="aq-viz">
              <svg viewBox="0 0 180 104" role="img" aria-label={tr("{0} de {1} primeiros contatos hoje", s.hoje, limite)}>
                <defs>
                  <linearGradient id="aq-g">
                    <stop stopColor="var(--a1)" />
                    <stop offset="1" stopColor="var(--a2)" />
                  </linearGradient>
                </defs>
                <path d={ARCO} fill="none" stroke="var(--trilho)" strokeWidth="9" strokeLinecap="round" />
                {limite > 0 && s.hoje > 0 && <path d={ARCO} pathLength={100} strokeDasharray={`${Math.min(100, (s.hoje / limite) * 100)} 200`} fill="none" stroke="url(#aq-g)" strokeWidth="9" strokeLinecap="round" />}
                <text x="90" y="74" className="display" style={{ fontSize: 40, letterSpacing: "-.04em" }}>
                  {s.hoje}
                </text>
                <text x="90" y="96">{limite ? `de ${limite} liberados` : !ligado ? tr("aquecedor desligado") : s.freio === "parado" ? tr("freio puxado") : tr("abre em {0}", dataDoDia(inicio, DIAS_CONVERSA + 1))}</text>
              </svg>
            </div>
          </article>

          <article className="aq-card">
            <h3>
              <i>
                <MessageCircleReply size={17} strokeWidth={1.8} aria-hidden />
              </i>
              {tr("Responderam na semana")}
            </h3>
            <p>
              <strong>{s.responderam}</strong> {s.contatados ? `de ${s.contatados}` : tr("conta depois de 24 h")}
            </p>
            <div className="aq-viz aq-bolhas" aria-hidden>
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} className={i < bolhas ? "is-on" : ""} />
              ))}
            </div>
          </article>

          <article className="aq-card">
            <h3>
              <i>
                <Gauge size={17} strokeWidth={1.8} aria-hidden />
              </i>
              {tr("Freio")}
            </h3>
            <div className="aq-viz">
              <svg viewBox="0 0 180 104" role="img" aria-label={tr("Freio {0}", s.freio === "parado" ? tr("puxado") : s.freio === "metade" ? tr("pela metade") : tr("solto"))}>
                <path d={ARCO} pathLength={100} strokeDasharray="28 200" fill="none" stroke="#3fae78" strokeWidth="9" strokeLinecap="round" />
                <path d={ARCO} pathLength={100} strokeDasharray="28 200" strokeDashoffset="-36" fill="none" stroke="#eda52c" strokeWidth="9" strokeLinecap="round" />
                <path d={ARCO} pathLength={100} strokeDasharray="28 200" strokeDashoffset="-72" fill="none" stroke="#dd4630" strokeWidth="9" strokeLinecap="round" />
                <g transform={`rotate(${angulo} 90 78)`}>
                  <path d="M86 78 90 30l4 48Z" fill="var(--tx)" />
                </g>
                <circle cx="90" cy="78" r="7" fill="var(--tx)" />
              </svg>
            </div>
            <p style={{ justifyContent: "center" }}>
              <b style={{ color: "var(--tx)" }}>{s.freio === "parado" ? tr("Puxado") : s.freio === "metade" ? tr("Pela metade") : tr("Solto")}</b>
              {s.pararam === 1 ? tr("1 pediu para parar") : tr("{0} pediram para parar", s.pararam)}
            </p>
          </article>

          <article className="aq-card">
            <h3>
              <i>
                <CalendarDays size={17} strokeWidth={1.8} aria-hidden />
              </i>
              {tr("Próximos 7 dias")}
            </h3>
            <p>
              <strong>{semana[1]!.limite}</strong>{" "}{tr("amanhã")}
            </p>
            <div className="aq-viz aq-caps">
              {semana.map((d) => (
                <span key={d.dia} className={d.limite ? "" : "is-zero"} title={`${dataDoDia(inicio, d.dia)}: ${d.limite || tr("nenhum")}`}>
                  <i>
                    <u style={{ height: `${(d.limite / maiorSemana) * 100}%` }} />
                  </i>
                  {dataDoDia(inicio, d.dia).slice(0, 2)}
                </span>
              ))}
            </div>
          </article>
        </div>
      </section>

      <h2 className="aq-h">{tr("A jornada do chip")}</h2>
      <JornadaAquecedor
        key={`${ligado}-${atual}`}
        inicial={atual}
        feitos={cfg.feitos}
        marcar={marcarPasso}
        etapas={JORNADA.map((e, i) => {
          const sempre = e.id === "lista";
          return {
            id: e.id,
            nome: e.nome,
            quando: sempre ? tr("Sempre") : ligado ? dataDoDia(inicio, e.de) : e.dias,
            estado: sempre ? ("sempre" as const) : !ligado ? ("depois" as const) : i === atual ? ("agora" as const) : i < atual ? ("feita" as const) : ("depois" as const),
            travada: !ligado || (!sempre && dia < e.de),
            tarefas: e.tarefas.map((t) => ({ id: t.id, texto: t.texto })),
          };
        })}
      />

      <h2 className="aq-h">{tr("Grupos para aquecer")}</h2>
      <div className="aq-pe">
        {GRUPOS_AQUECIMENTO.map((g, i) => (
          <article key={g.link} className="aq-grupo">
            <h3>{g.nome}</h3>
            <div className="aq-papo" aria-hidden style={{ margin: "14px 0" }}>
              <i style={{ width: `${[62, 48, 70][i]}%` }} />
              <i style={{ width: `${[44, 64, 38][i]}%` }} />
              <i style={{ width: `${[52, 36, 56][i]}%` }} />
            </div>
            <div>
              {cfg.feitos.includes(passoDoGrupo(g.link)) ? (
                <span className="aq-dentro">
                  <Check size={16} strokeWidth={2.8} aria-hidden />{" "}{tr("Você está no grupo")}
                </span>
              ) : umClique ? (
                <Form acao={entrarNoGrupo.bind(null, g.link)}>
                  <Enviar className="aq-bt" pendente={tr("Entrando…")}>
                    {tr("Entrar no grupo")}
                  </Enviar>
                </Form>
              ) : null}
              <a href={g.link} target="_blank" rel="noreferrer" className={umClique || cfg.feitos.includes(passoDoGrupo(g.link)) ? "" : "aq-bt"}>
                {tr("Abrir convite")}
              </a>
            </div>
          </article>
        ))}
        <article className="aq-otto">
          <div className="mb-3 flex items-center gap-3">
            <Avatar nome={tr("Otto Ferreira")} tamanho={48} />
            <span className="leading-tight">
              <strong className="display block text-[20px] font-medium">{tr("Otto Ferreira")}</strong>
              <span className="text-[13px] text-tinta-2">{tr("Lux Studio")}</span>
            </span>
          </div>
          <p>{tr("A jornada foi adaptada do guia que o Otto publicou no X. Os grupos também são indicação dele.")}</p>
          <a href="https://x.com/ottomktdigital" target="_blank" rel="noreferrer" className="aq-bt">
            {tr("Seguir @ottomktdigital")}{" "}<ArrowUpRight size={16} aria-hidden />
          </a>
        </article>
      </div>
      <p className="aq-nota">
        {tr("{0} {1}Quem está no grupo vê o seu número: não clique em link de desconhecido. Os limites são um ponto de partida prudente; o WhatsApp não publica os dele, então nada aqui garante que o número não será bloqueado.", umClique ? tr("Um clique e o número conectado entra; a conversa lá é com você.") : tr("Conecte o WhatsApp por QR code para entrar com um clique."), ligado && dia < 5 ? tr("Na jornada, os grupos começam em {0}. ", dataDoDia(inicio, 5)) : "")}
      </p>
    </>
  );
}
