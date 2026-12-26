import { dinheiro, local, relogio, tr } from "@/lib/i18n";
import { ArrowLeft, BookUser, Bot, ExternalLink, Mic, Pause, Pin, Sparkles, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";
import { after } from "next/server";

import { apagarAvulsa, enviarNaAvulsa, salvarContato, salvarIa, virarNegocio } from "@/acoes/conversas";
import { decidirEncaminhar, salvarAjustesWhatsapp } from "@/acoes/mensagens";
import { enviarDoPainel, pausarConversa } from "@/acoes/operacao";
import { PedidoEncaminhar } from "@/components/ao-vivo";
import { Atualizar, Confirmar, Enviar, Form } from "@/components/cliente";
import { Escrever, RolarFim } from "@/components/conversa";
import { ConversaViva, Fixadas, Mensagens, Tique } from "@/components/conversa-viva";
import { BotaoParar, FichaContato } from "@/components/ficha-contato";
import { Gaveta } from "@/components/gaveta";
import { BuscaConversas, LinhaConversa } from "@/components/lista-conversas";
import { ConectarWhatsapp } from "@/components/conectar-whatsapp";
import { Icone } from "@/components/icones";
import { LinhaPresenca, PreviaViva } from "@/components/presenca";
import { Avatar, Campo, SeloEtapa } from "@/components/ui";
import { rotuloMidia, Verificado, hora, mesmoDia, Selo, type ItemConversa, type MsgTela } from "@/components/whatsapp";
import { Rascunho } from "@/components/whatsapp-cliente";
import { configConversa, enderecoPublico } from "@/lib/config";
import type { Prisma } from "@/generated/prisma/client";
import { APAGADA_AQUI } from "@/lib/contato";
import { situacaoEnvio } from "@/lib/conversa";
import { contem, db } from "@/lib/db";
import { linkDaPrevia } from "@/lib/ia/agente";
import { abreFora } from "@/lib/link-publico";
import { AGENTES, NOME_ETAPA, type Etapa } from "@/lib/etapas";
import { lerAgente } from "@/lib/ia/config";
import { iaLigada } from "@/lib/ia/modelo";
import { ligacoesDe } from "@/lib/ligacoes";
import { confirmarLeitura, lerReacoes, pedidosDeEncaminhar } from "@/lib/mensagens";
import { urlMidia } from "@/lib/midia";
import { buscarPerfis, midiasACaminho, perfisDe } from "@/lib/midias-antigas";
import { exigirUsuario } from "@/lib/sessao";
import { numeroLegivel } from "@/lib/telefone";
import { transcricaoLigada, vozLigada } from "@/lib/voz";
import { lerCartao, situacaoWhatsapp, whatsapp } from "@/lib/whatsapp";

export const metadata = { get title() { return tr("Conversas"); } };

const NOME_ESTADO: Record<string, string> = {
  get sem_configuracao() { return tr("Sem WhatsApp"); },
  get fora_do_ar() { return tr("Serviço fora do ar"); },
  get desconectado() { return tr("Desconectado"); },
  get aguardando_qr() { return tr("Esperando QR"); },
  get reconectando() { return tr("Reconectando"); },
  get conectado() { return tr("Conectado"); },
};

const FILTROS = [
  { id: "todas", get nome() { return tr("Todas"); } },
  { id: "novas", get nome() { return tr("Novas"); } },
  { id: "ia", get nome() { return tr("IA"); } },
  { id: "paradas", get nome() { return tr("Paradas"); } },
  { id: "arquivadas", get nome() { return tr("Arquivadas"); } },
];

const FILTROS_TODAS = FILTROS.filter((f) => ["todas", "novas", "arquivadas"].includes(f.id));

const TIPOS = ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"];

/** Na 1ª vez desta versão, tudo que já existia conta como lido (para não acender 500 bolinhas). */
async function marcarAntigasComoLidas() {
  if (await db.config.findUnique({ where: { chave: "versao.lidas" } })) return;
  await db.evento.updateMany({ where: { tipo: "RESPOSTA_RECEBIDA", lidaEm: null }, data: { lidaEm: new Date() } });
  await db.config.create({ data: { chave: "versao.lidas", valor: "1" } });
}

/** O que toda mensagem mostra, venha da esteira ou de fora dela. */
type Gravada = { id: string; texto: string; criadoEm: Date; midia: string | null; midiaArquivo: string | null; transcricao: string | null; automatica: boolean; externoId: string | null; citaId: string | null; citaTexto: string | null; citaDeMim: boolean; encaminhada: boolean; vistaUnica: boolean; entrega: string | null; vistaEm: Date | null; reacoes: string | null; editadaEm: Date | null; apagadaEm: Date | null; cartao: string | null; favorita: boolean; fixada: boolean };
const paraTela = (m: Gravada, nossa: boolean): MsgTela => ({ id: m.id, nossa, texto: m.texto, em: m.criadoEm, midia: m.midia, midiaUrl: urlMidia(m.midiaArquivo), transcricao: m.transcricao, automatica: m.automatica, externo: m.externoId, cita: m.citaId ? { externo: m.citaId, texto: m.citaTexto ?? "", nossa: m.citaDeMim } : null, encaminhada: m.encaminhada, vistaUnica: m.vistaUnica, entrega: m.entrega, vista: m.vistaEm, reacoes: lerReacoes(m.reacoes), editada: !!m.editadaEm, apagada: !!m.apagadaEm, cartao: lerCartao(m.cartao), favorita: m.favorita, fixada: m.fixada });

type ItemLista = { entrega?: string | null; chave: string; href: string; jid: string | null; semNome?: boolean; nome: string; em: Date; previa: string; nossa: boolean; audio: boolean; automatica: boolean; naoLidas: number; pausada?: boolean; rascunho?: boolean; ia?: boolean; avulsa?: boolean; etapa?: string };

function SalvarContato({ jid, nome }: { jid: string; nome: string }) {
  return (
    <Gaveta rotulo={<><BookUser className="h-3.5 w-3.5" />{tr("Salvar contato")}</>} icone={null} botao="btn btn-linha btn-sm" titulo={tr("Salvar contato")}>
      <Form acao={salvarContato.bind(null, jid)} className="flex flex-col gap-4">
        <Campo rotulo={tr("Nome")}>
          <input name="nome" defaultValue={nome} className="campo" maxLength={80} required />
        </Campo>
        <Enviar>{tr("Salvar contato")}</Enviar>
      </Form>
    </Gaveta>
  );
}

export default async function Conversas({ searchParams }: { searchParams: Promise<{ n?: string; a?: string; f?: string; ver?: string; por?: string; mais?: string; q?: string }> }) {
  await exigirUsuario();
  const { n: selecionado, a: avulsaId, f = "todas", ver = "prospeccao", por, mais, q: busca = "" } = await searchParams;
  const todas = ver === "todas";
  const limite = 150 * Math.min(20, Math.max(1, Number(mais) || 1));
  const procura = busca.trim().slice(0, 80);
  const digitos = procura.replace(/\D/g, "");
  await marcarAntigasComoLidas();

  const marcas = new Map((await db.marcaConversa.findMany()).map((m) => [m.jid, m]));
  const arquivadas = [...marcas.values()].filter((m) => m.arquivada).map((m) => m.jid);
  const ondeAvulsa: Prisma.ConversaAvulsaWhereInput = procura
    ? { OR: [{ nome: contem(procura) }, ...(digitos.length > 3 ? [{ telefone: contem(digitos) }] : []), { mensagens: { some: { OR: [{ texto: contem(procura) }, { transcricao: contem(procura) }] } } }] }
    : { jid: f === "arquivadas" ? { in: arquivadas } : { notIn: arquivadas }, ...(f === "novas" ? { OR: [{ naoLidas: { gt: 0 } }, { jid: { in: [...marcas.values()].filter((m) => m.naoLida).map((m) => m.jid) } }] } : {}) };

  // Abrir a conversa marca as respostas como lidas (e avisa quem escreveu, se você ligou o tique azul).
  const novasAqui = selecionado
    ? await db.evento.findMany({ where: { negocioId: selecionado, tipo: "RESPOSTA_RECEBIDA", lidaEm: null }, select: { externoId: true } })
    : avulsaId
      ? await db.conversaAvulsa.findUnique({ where: { id: avulsaId }, select: { naoLidas: true } }).then((c) => (c?.naoLidas ? db.mensagemAvulsa.findMany({ where: { conversaId: avulsaId, deMim: false }, orderBy: { criadoEm: "desc" }, take: Math.min(50, c.naoLidas), select: { externoId: true } }) : []))
      : [];
  if (selecionado) await db.evento.updateMany({ where: { negocioId: selecionado, tipo: "RESPOSTA_RECEBIDA", lidaEm: null }, data: { lidaEm: new Date() } });
  if (avulsaId) await db.conversaAvulsa.updateMany({ where: { id: avulsaId }, data: { naoLidas: 0 } });
  const jidAberto = selecionado ? (await db.negocio.findUnique({ where: { id: selecionado }, select: { whatsappJid: true } }))?.whatsappJid : avulsaId ? (await db.conversaAvulsa.findUnique({ where: { id: avulsaId }, select: { jid: true } }))?.jid : null;
  if (jidAberto && marcas.get(jidAberto)?.naoLida) {
    await db.marcaConversa.update({ where: { jid: jidAberto }, data: { naoLida: false } });
    marcas.get(jidAberto)!.naoLida = false;
  }

  const [s, cfg, ultimas, naoLidas, rascunhos, agente, ia, voz, transcricao, avulsas, totalAvulsas, wa, pedidos] = await Promise.all([
    situacaoWhatsapp(),
    configConversa(),
    db.evento.findMany({
      where: {
        tipo: { in: TIPOS },
        texto: { not: APAGADA_AQUI },
        ...(procura ? { negocio: { OR: [{ nome: contem(procura) }, ...(digitos.length > 3 ? [{ whatsapp: contem(digitos) }] : []), { eventos: { some: { tipo: { in: TIPOS }, OR: [{ texto: contem(procura) }, { transcricao: contem(procura) }] } } }] } } : {}),
      },
      orderBy: { criadoEm: "desc" },
      distinct: ["negocioId"],
      take: 120,
      include: { negocio: { select: { id: true, nome: true, etapa: true, whatsapp: true, whatsappJid: true, conversaPausada: true } } },
    }),
    db.evento.groupBy({ by: ["negocioId"], where: { tipo: "RESPOSTA_RECEBIDA", lidaEm: null, automatica: false }, _count: { _all: true } }),
    db.evento.findMany({ where: { tipo: "RASCUNHO_IA" }, select: { negocioId: true } }),
    lerAgente(),
    iaLigada(),
    vozLigada(),
    transcricaoLigada(),
    db.conversaAvulsa.findMany({ where: ondeAvulsa, orderBy: { ultimaEm: "desc" }, take: todas ? limite : 0, include: { mensagens: { where: { texto: { not: APAGADA_AQUI } }, orderBy: { criadoEm: "desc" }, take: 1 } } }),
    db.conversaAvulsa.count({ where: ondeAvulsa }),
    whatsapp(),
    pedidosDeEncaminhar(),
  ]);
  // Fixada antiga aparece no topo mesmo fora do pedaço carregado.
  const fixas = [...marcas.values()].filter((m) => m.fixadaEm).map((m) => m.jid);
  if (fixas.length && !procura && f === "todas") {
    const [ns, as] = await Promise.all([
      db.evento.findMany({ where: { tipo: { in: TIPOS }, texto: { not: APAGADA_AQUI }, negocioId: { notIn: ultimas.map((u) => u.negocioId) }, negocio: { whatsappJid: { in: fixas } } }, orderBy: { criadoEm: "desc" }, distinct: ["negocioId"], include: { negocio: { select: { id: true, nome: true, etapa: true, whatsapp: true, whatsappJid: true, conversaPausada: true } } } }),
      db.conversaAvulsa.findMany({ where: { jid: { in: todas ? fixas : [] }, id: { notIn: avulsas.map((a) => a.id) } }, include: { mensagens: { where: { texto: { not: APAGADA_AQUI } }, orderBy: { criadoEm: "desc" }, take: 1 } } }),
    ]);
    ultimas.push(...ns);
    avulsas.push(...as);
  }
  // Serviço de antes deste painel: não oferece o que ele ainda não faz.
  const sabe = s.velho ? [] : [...(wa?.sabe ?? [])];
  /** O que vale na conversa aberta: com a presença desligada, ninguém vê ninguém digitar. */
  const sabeAqui = cfg.presenca ? sabe : sabe.filter((x) => x !== "presenca" && x !== "digitar");
  const vivo = sabeAqui.includes("presenca");
  const lidasPorNegocio = new Map(naoLidas.map((x) => [x.negocioId, x._count._all]));
  const comRascunho = new Set(rascunhos.map((x) => x.negocioId));
  const comIa = new Set((await db.evento.findMany({ where: { porIa: true, negocioId: { in: ultimas.map((u) => u.negocioId) } }, select: { negocioId: true }, distinct: ["negocioId"] })).map((x) => x.negocioId));

  const q = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ ...(todas ? { ver: "todas", ...(f !== "todas" ? { f } : {}), ...(limite > 150 ? { mais: String(limite / 150) } : {}) } : { f }), ...(procura ? { q: procura } : {}), ...extra });
    return `/conversas?${p}`;
  };

  let lista: ItemLista[] = ultimas.map((e) => ({
    chave: `n-${e.negocio.id}`,
    href: q({ n: e.negocio.id }),
    jid: e.negocio.whatsappJid,
    nome: e.negocio.nome,
    em: e.criadoEm,
    previa: e.midia === "audio" ? (e.transcricao ? e.transcricao : tr("Mensagem de voz")) : e.texto,
    nossa: e.tipo === "MENSAGEM_ENVIADA",
    entrega: e.entrega,
    audio: e.midia === "audio",
    automatica: e.automatica,
    naoLidas: lidasPorNegocio.get(e.negocio.id) ?? 0,
    pausada: e.negocio.conversaPausada,
    rascunho: comRascunho.has(e.negocio.id),
    ia: comIa.has(e.negocio.id),
    etapa: e.negocio.etapa,
  }));
  if (todas) {
    lista = [
      ...lista,
      ...avulsas.map((c) => {
        const m = c.mensagens[0];
        return {
          chave: `a-${c.id}`,
          href: q({ a: c.id }),
          jid: c.jid,
          semNome: !c.nome,
          nome: c.nome || numeroLegivel(c.telefone) || c.jid.split("@")[0],
          em: c.ultimaEm,
          previa: m ? (m.midia === "audio" ? (m.transcricao ? m.transcricao : tr("Mensagem de voz")) : m.texto) : "",
          nossa: !!m?.deMim,
          entrega: m?.entrega,
          audio: m?.midia === "audio",
          automatica: !!m?.automatica,
          naoLidas: c.naoLidas,
          avulsa: true,
        };
      }),
    ].sort((x, y) => +y.em - +x.em);
  }
  const marcaDe = (x: ItemLista) => (x.jid ? marcas.get(x.jid) : undefined);
  if (!procura) {
    lista = lista.filter((x) => !!marcaDe(x)?.arquivada === (f === "arquivadas"));
    lista = lista.filter((x) => (f === "novas" ? x.naoLidas > 0 || x.rascunho || marcaDe(x)?.naoLida : f === "paradas" ? x.pausada : f === "ia" ? x.ia || x.rascunho : true));
  }
  lista = [...lista.filter((x) => marcaDe(x)?.fixadaEm).sort((x, y) => +marcaDe(y)!.fixadaEm! - +marcaDe(x)!.fixadaEm!), ...lista.filter((x) => !marcaDe(x)?.fixadaEm)];
  const totalNovas = [...lidasPorNegocio.values()].reduce((a, b) => a + b, 0);

  // Conversa aberta
  const conversa = selecionado
    ? await db.negocio.findUnique({
        where: { id: selecionado },
        include: { eventos: { where: { tipo: { in: [...TIPOS, "NOTA", "RASCUNHO_IA"] }, texto: { not: APAGADA_AQUI } }, orderBy: { criadoEm: "asc" } }, previas: { where: { status: { not: "DESCARTADA" } }, orderBy: { criadoEm: "desc" }, take: 1 }, cobrancas: { where: { status: { in: ["ABERTA", "PENDENTE"] }, expiraEm: { gt: new Date() } }, orderBy: { criadoEm: "desc" }, take: 1 } },
      })
    : null;
  const avulsa = !conversa && avulsaId ? await db.conversaAvulsa.findUnique({ where: { id: avulsaId }, include: { mensagens: { where: { texto: { not: APAGADA_AQUI } }, orderBy: { criadoEm: "asc" }, take: -500 } } }) : null;
  const [envio, base] = conversa ? await Promise.all([situacaoEnvio(conversa.id), enderecoPublico()]) : [null, ""];
  const conectado = s.estado === "conectado";
  // Mensagens prontas com o que o sistema já sabe. Link que só abre neste computador não vai para cliente.
  const pagina = await linkDaPrevia(conversa?.previas[0]);
  const cobranca = conversa?.cobrancas[0];
  const pagar = cobranca && abreFora(`${base}/`) ? `${base}/pagar/${cobranca.token}` : null;
  const atalhos = [
    ...(pagina ? [{ id: "pagina", nome: tr("Mandar a página"), texto: tr("Fiz esta página para vocês: {0}", pagina) }] : []),
    ...(cobranca && pagar ? [{ id: "cobranca", nome: tr("Mandar a cobrança"), texto: tr("O link para pagar {0} ({1}): {2}", cobranca.titulo, dinheiro(cobranca.valor, cobranca.moeda), pagar) }] : []),
  ];
  const aberta = !!(conversa || avulsa);
  const perfis = await perfisDe([conversa?.whatsappJid, avulsa?.jid, ...lista.map((x) => x.jid)]);
  const antigas = conversa
    ? midiasACaminho(conversa.whatsappJid, conversa.eventos.filter((e) => TIPOS.includes(e.tipo)).map((e) => ({ ...e, deMim: e.tipo === "MENSAGEM_ENVIADA" })))
    : midiasACaminho(avulsa?.jid ?? null, avulsa?.mensagens ?? []);
  const ligacoes = await ligacoesDe(conversa?.whatsappJid ?? avulsa?.jid ?? null, conversa?.whatsapp ?? avulsa?.telefone ?? null);
  if (conectado)
    after(async () => {
      await confirmarLeitura(conversa?.whatsappJid ?? avulsa?.jid ?? null, novasAqui.map((x) => x.externoId).reverse());
      await antigas.pedir?.();
      await buscarPerfis(perfis.faltam);
    });

  const chamadas: ItemConversa[] = ligacoes.map((l) => ({ id: l.id, ligacao: l.estado, video: l.video, em: l.em }));
  const emOrdem = (xs: ItemConversa[]) => (chamadas.length ? [...xs, ...chamadas].sort((x, y) => +x.em - +y.em) : xs);
  const itensNegocio = emOrdem(
    (conversa?.eventos ?? [])
      .filter((e) => e.tipo !== "RASCUNHO_IA")
      .map((e): ItemConversa => {
        if (e.tipo === "NOTA") return { id: e.id, nota: e.texto, em: e.criadoEm };
        const nossa = e.tipo === "MENSAGEM_ENVIADA";
        return { ...paraTela(e, nossa), porIa: e.porIa, tokens: e.tokens, autor: nossa ? (e.agenteNome ?? AGENTES[e.agente] ?? null) : null, podeTranscrever: true };
      }),
  );
  const rascunho = conversa?.eventos.find((e) => e.tipo === "RASCUNHO_IA");
  const itensAvulsa = emOrdem((avulsa?.mensagens ?? []).map((m) => paraTela(m, m.deMim)));
  const soMensagens = (xs: ItemConversa[]) => xs.filter((x): x is MsgTela => "nossa" in x);

  return (
    <div className="-mb-24 flex flex-col lg:h-[calc(100svh-130px)]">
      {(s.estado === "aguardando_qr" || s.estado === "reconectando") && <Atualizar segundos={2} />}
      {conectado && <Atualizar segundos={s.historico?.chegando || antigas.chegando || perfis.faltam.length ? 4 : 20} />}
      <header className={`mb-5 flex-wrap items-end justify-between gap-4 ${aberta ? "hidden lg:flex" : "flex"}`}>
        <span />
        <div className="flex flex-wrap items-center gap-2">
          <span className={`selo h-9 gap-2 px-3.5 text-[14px] ${conectado ? "selo-ok" : s.estado === "aguardando_qr" ? "selo-alerta" : "selo-erro"}`}>
            <span className={`h-2 w-2 rounded-full ${conectado ? "bg-ok" : s.estado === "aguardando_qr" ? "bg-alerta" : "bg-erro"}`} />
            {NOME_ESTADO[s.estado]}
            {s.numero && <span className="num">{numeroLegivel(s.numero)}</span>}
          </span>
          <Gaveta rotulo="WhatsApp" icone="qr" botao="btn btn-linha" titulo={tr("Conexão do WhatsApp")}>
            <ConectarWhatsapp s={s} />
            {(sabe.includes("ligacao") || sabe.includes("lida")) && (
              <Form acao={salvarAjustesWhatsapp} className="mt-6 flex flex-col gap-4 border-t border-linha pt-6">
                {sabe.includes("ligacao") && (
                  <Campo rotulo={tr("Quando alguém ligar")}>
                    <select key={cfg.ligacao} name="ligacao" defaultValue={cfg.ligacao} className="campo">
                      <option value="avisar">{tr("Avisar na tela")}</option>
                      {sabe.includes("recusar") && <option value="recusar">{tr("Recusar sozinho")}</option>}
                    </select>
                  </Campo>
                )}
                {sabe.includes("lida") && (
                  <label className="flex items-center gap-3 text-[15px]">
                    <input key={String(cfg.confirmarLeitura)} type="checkbox" name="confirmarLeitura" value="1" defaultChecked={cfg.confirmarLeitura} className="h-[18px] w-[18px] accent-[var(--acao)]" />
                    {tr("Mandar o tique azul quando eu abrir a conversa")}
                  </label>
                )}
                {(sabe.includes("presenca") || sabe.includes("digitar")) && (
                  <label className="flex items-center gap-3 text-[15px]">
                    <input type="hidden" name="temPresenca" value="1" />
                    <input key={String(cfg.presenca)} type="checkbox" name="presenca" value="1" defaultChecked={cfg.presenca} className="h-[18px] w-[18px] accent-[var(--acao)]" />
                    {sabe.includes("presenca") ? tr("Digitando e online: eu vejo a pessoa e ela me vê") : tr("Aparecer digitando para a pessoa (também manda o tique azul)")}
                  </label>
                )}
                <Enviar>{tr("Salvar")}</Enviar>
              </Form>
            )}
          </Gaveta>
          <Link href="/travas" className="btn btn-linha" title={tr("Cada trava liga e desliga sozinha")}>
            <Icone nome="escudo" />
            {tr("Travas")}
          </Link>
          <Gaveta
            rotulo={
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" />
                {tr("IA")}{agente.modo !== "desligado" && ia ? <span className={`h-2 w-2 rounded-full ${agente.modo === "automatico" ? "bg-ok" : "bg-alerta"}`} /> : null}
              </span>
            }
            icone={null}
            botao="btn btn-linha"
            titulo={tr("IA nas conversas")}
            largura={540}
          >
            {!ia ? (
              <div className="flex flex-col items-start gap-3">
                <Link href="/conexoes?g=ia" className="btn btn-acao">
                  {tr("Conectar uma IA")}
                </Link>
              </div>
            ) : (
              <Form acao={salvarIa} fecharAoSalvar className="flex flex-col gap-5">
                <fieldset className="grid gap-2">
                  <legend className="mb-2 text-[14px] font-semibold text-tinta-2">{tr("Quando um lead responde")}</legend>
                  {[
                    { id: "desligado", t: tr("Desligada, só quando eu pedir") },
                    { id: "rascunho", t: tr("Rascunho, eu aprovo cada uma") },
                    { id: "automatico", t: tr("Automática, dentro das travas") },
                  ].map((o) => (
                    <label key={o.id} className="flex items-start gap-3 rounded-xl border border-linha p-3.5 text-[14px] has-[:checked]:border-acao has-[:checked]:bg-acao-suave">
                      <input type="radio" name="modo" value={o.id} defaultChecked={agente.modo === o.id} className="mt-1 accent-[var(--acao)]" />
                      <span className="font-semibold">{o.t}</span>
                    </label>
                  ))}
                </fieldset>
                <Campo rotulo={tr("O que você vende e como a IA deve agir")}>
                  <textarea name="instrucoes" rows={5} className="campo text-[14px]" defaultValue={agente.instrucoes} placeholder={tr("Ex.: Faço site com agendamento para clínicas por R$ 1.200, no ar em 7 dias. Leve para uma ligação de 10 min. Não dê desconto.")} />
                </Campo>
                <Campo rotulo={tr("Responder em áudio")} dica={voz ? undefined : tr("Conecte uma voz em Conexões.")}>
                  <select key={agente.voz} name="voz" defaultValue={agente.voz} disabled={!voz} className="campo">
                    <option value="nunca">{tr("Nunca, só texto")}</option>
                    <option value="espelhar">{tr("Quando o lead mandar áudio")}</option>
                    <option value="sempre">{tr("Sempre")}</option>
                  </select>
                </Campo>
                <Campo rotulo={tr("Quando a IA quiser encaminhar")}>
                  <select key={cfg.encaminharIa} name="encaminharIa" defaultValue={cfg.encaminharIa} className="campo">
                    <option value="ok">{tr("Esperar o meu ok")}</option>
                    <option value="sozinha">{tr("Encaminhar sozinha, dentro das travas")}</option>
                  </select>
                </Campo>
                <Enviar className="btn btn-acao btn-lg">{tr("Salvar")}</Enviar>
              </Form>
            )}
          </Gaveta>
        </div>
      </header>

      {(cfg.pausado || cfg.somenteTeste || s.velho || (!transcricao && conectado)) && (
        <p className={`mb-4 flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-tinta-2 ${aberta ? "hidden lg:flex" : "flex"}`}>
          <Icone nome="escudo" className="h-4 w-4 text-alerta" />
          {s.velho && <span className="text-alerta">{tr("Reinicie o serviço do WhatsApp para reagir, apagar e mandar arquivo.")}</span>}
          {cfg.pausado && <span>{tr("Agentes pausados.")}</span>}
          {cfg.somenteTeste && <span>{tr("Modo teste: só envia para {0}.", cfg.numerosTeste.length ? tr("{0} {1} de teste", cfg.numerosTeste.length, cfg.numerosTeste.length === 1 ? tr("número") : tr("números")) : tr("números de teste (nenhum cadastrado)"))}</span>}
          {!transcricao && (
            <Link href="/conexoes?g=transcricao" className="link">
              {tr("Áudios chegam sem texto: ligar transcrição")}
            </Link>
          )}
        </p>
      )}

      {pedidos.map((p) => (
        <PedidoEncaminhar key={p.id} {...p} decidir={decidirEncaminhar} />
      ))}

      <div className={`caixa grid overflow-hidden lg:min-h-0 lg:flex-1 lg:grid-cols-[360px_minmax(0,1fr)] ${aberta ? "h-[calc(100svh-96px)] lg:h-auto" : "min-h-[70svh]"}`}>
        {/* lista */}
        <aside className={`flex min-h-0 flex-col border-linha lg:border-r ${aberta ? "hidden lg:flex" : "flex"}`}>
          <div className="flex items-center gap-1 border-b border-linha p-2">
            <Link href="/conversas" className={`flex-1 rounded-lg px-2 py-2 text-center text-[14px] font-semibold ${!todas ? "bg-[var(--wa-verde)]/15 text-[var(--wa-ok)]" : "text-tinta-2 hover:bg-rebaixo"}`}>
              {tr("Prospecção")}{totalNovas ? <span className="num ml-1.5 rounded-full bg-[var(--wa-verde)] px-1.5 text-[14px] text-[var(--wa-verde-texto)]">{totalNovas}</span> : null}
            </Link>
            <Link href="/conversas?ver=todas" title={tr("Todas as conversas do número, inclusive de quem não está na esteira")} className={`flex-1 rounded-lg px-2 py-2 text-center text-[14px] font-semibold ${todas ? "bg-[var(--wa-verde)]/15 text-[var(--wa-ok)]" : "text-tinta-2 hover:bg-rebaixo"}`}>
              {tr("Todas as conversas")}{totalAvulsas ? <span className="num ml-1.5 text-[14px]">+{totalAvulsas}</span> : null}
            </Link>
          </div>
          <BuscaConversas key={todas ? "t" : "p"} inicial={procura} base={todas ? "/conversas?ver=todas" : "/conversas"} />
          {!procura && (
            <nav className="flex gap-1 overflow-x-auto border-b border-linha px-2 py-1.5" aria-label={tr("Filtro")}>
              {(todas ? FILTROS_TODAS : FILTROS).map((x) => (
                <Link key={x.id} href={`/conversas?${todas ? "ver=todas&" : ""}f=${x.id}${selecionado ? `&n=${selecionado}` : avulsaId ? `&a=${avulsaId}` : ""}`} className={`shrink-0 rounded-full px-2.5 py-1 text-[14px] font-semibold ${f === x.id ? "bg-[var(--wa-selecionado)] text-tinta" : "text-tinta-2 hover:bg-rebaixo"}`}>
                  {x.nome}
                </Link>
              ))}
            </nav>
          )}
          <ul className="min-h-0 flex-1 overflow-y-auto rolagem-wa">
            {lista.length === 0 && (
              <li className="folga-x py-10 text-center text-[14px] text-tinta-2">
                {procura ? tr("Nada com “{0}”.", procura) : tr("Nenhuma conversa aqui.")}
              </li>
            )}
            {lista.map((x) => {
              const sel = x.avulsa ? x.chave === `a-${avulsaId}` : x.chave === `n-${selecionado}`;
              const marca = marcaDe(x);
              const novo = x.naoLidas > 0 || !!marca?.naoLida;
              return (
                <LinhaConversa key={x.chave} href={x.href} jid={x.jid} nome={x.nome} aberta={sel} fixada={!!marca?.fixadaEm} arquivada={!!marca?.arquivada} naoLida={novo}>
                    <Avatar nome={x.nome} tamanho={46} foto={perfis.de(x.jid).foto} />
                    <span className="min-w-0 flex-1 border-b border-linha/70 py-3">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-[16px] font-medium">{(x.semNome && perfis.de(x.jid).comercial) || x.nome}</span>
                          {perfis.de(x.jid).verificado && <Verificado />}
                        </span>
                        <span className={`num shrink-0 text-[14px] ${novo ? "font-semibold text-[var(--wa-ok)]" : "text-tinta-2"}`}>{mesmoDia(x.em, new Date()) ? hora(x.em) : x.em.toLocaleDateString(local(), { day: "2-digit", month: "2-digit", timeZone: relogio() })}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5">
                        <PreviaViva jid={x.jid} negocioId={x.avulsa ? undefined : x.chave.slice(2)}>
                          {x.nossa && (x.entrega ? <span className="shrink-0 text-tinta-2"><Tique entrega={x.entrega} /></span> : <span className="-mr-0.5 shrink-0 text-[14.5px] text-tinta-2">{tr("Você:")}</span>)}
                          {x.audio && <Mic className="h-3.5 w-3.5 shrink-0 text-tinta-2" />}
                          {x.automatica && <Bot className="h-3.5 w-3.5 shrink-0 text-[var(--wa-auto)]" aria-label={tr("resposta automática")} />}
                          <span className={`min-w-0 flex-1 truncate text-[14.5px] ${novo ? "text-tinta" : "text-tinta-2"}`}>{rotuloMidia(x.previa)?.nome ?? x.previa}</span>
                        </PreviaViva>
                        {x.rascunho && <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--wa-ia)]" aria-label={tr("rascunho da IA")} />}
                        {marca?.fixadaEm && <Pin className="h-3.5 w-3.5 shrink-0 text-tinta-2" aria-label={tr("fixada")} />}
                        {x.pausada && <Pause className="h-3.5 w-3.5 shrink-0 text-alerta" aria-label={tr("parada")} />}
                        {novo && <span className="num grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[var(--wa-verde)] px-1.5 text-[14px] font-bold text-[var(--wa-verde-texto)]" aria-label={tr("não lida")}>{x.naoLidas || ""}</span>}
                      </span>
                    </span>
                </LinhaConversa>
              );
            })}
            {todas && totalAvulsas > avulsas.length && (
              <li className="p-4 text-center">
                <Link href={q({ mais: String(limite / 150 + 1) })} scroll={false} className="btn btn-linha btn-sm">
                  {tr("Ver mais {0}", Math.min(150, totalAvulsas - avulsas.length))}
                </Link>
              </li>
            )}
          </ul>
        </aside>

        {/* conversa */}
        <section className={`min-h-0 flex-col ${aberta ? "flex" : "hidden lg:flex"}`}>
          {conversa ? (
            <>
              <header className="flex items-center gap-3 border-b border-linha bg-[var(--wa-selecionado)] px-3 py-2.5 sm:px-4">
                <Link href={q({})} className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5 lg:hidden" aria-label={tr("Voltar")}>
                  <ArrowLeft className="h-5 w-5" />
                </Link>
                <FichaContato
                  key={conversa.id}
                  alvo={{ negocioId: conversa.id }}
                  nome={conversa.nome}
                  foto={perfis.de(conversa.whatsappJid).foto}
                  acoes={
                    <>
                      <BotaoParar parada={conversa.conversaPausada} acao={pausarConversa.bind(null, conversa.id, !conversa.conversaPausada)} />
                      {conversa.whatsappJid && <SalvarContato jid={conversa.whatsappJid} nome={conversa.nome} />}
                    </>
                  }
                >
                  <span className="flex items-center gap-1.5 text-[16px] font-semibold">
                    <span className="truncate">{conversa.nome}</span>
                    {perfis.de(conversa.whatsappJid).verificado && <Verificado />}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 text-[14px] text-tinta-2">
                    <LinhaPresenca key={conversa.id} alvo={{ negocioId: conversa.id }} jid={conversa.whatsappJid} vivo={vivo}><span className="num">{numeroLegivel(conversa.whatsapp)}</span></LinhaPresenca>
                    {perfis.de(conversa.whatsappJid).comercial && <span className="hidden sm:inline">{tr("conta comercial")}</span>}
                    <SeloEtapa etapa={conversa.etapa} nome={NOME_ETAPA[conversa.etapa as Etapa] ?? conversa.etapa} />
                    {conversa.conversaPausada && <span className="text-alerta">{tr("parada")}</span>}
                    {conversa.respostaAutomatica && <span className="hidden text-[var(--wa-auto)] sm:inline">{tr("tem robô de atendimento")}</span>}
                  </span>
                </FichaContato>
                <Link href={`/negocios/${conversa.id}`} className="btn btn-linha btn-sm" title={tr("Abrir a ficha")}>
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{tr("Ficha")}</span>
                </Link>
              </header>
              <ConversaViva key={conversa.id} sabe={sabeAqui} alvo={{ negocioId: conversa.id }} nome={conversa.nome}>
              <Fixadas itens={itensNegocio} />
              <div className="rolagem-wa min-h-0 flex-1 overflow-y-auto bg-[var(--wa-fundo)] px-3 py-4 sm:px-8">
                <div className="mx-auto max-w-[820px]">
                  {cfg.somenteTeste && <p className="mx-auto mb-3 w-fit rounded-[8px] bg-[var(--wa-aviso)] px-3 py-1.5 text-center text-[14px] font-semibold text-[var(--wa-aviso-texto)]">{tr("Modo teste: só sai mensagem para os números de teste")}</p>}
                  {itensNegocio.length === 0 && <Selo>{tr("Nenhuma mensagem ainda. Mande a primeira.")}</Selo>}
                  <Mensagens itens={itensNegocio} jid={conversa.whatsappJid} extra={rascunho ? <div className="mt-3"><Rascunho key={rascunho.id} id={rascunho.id} texto={rascunho.texto} motivo={rascunho.transcricao} tokens={rascunho.tokens} temVoz={!!voz} /></div> : null} />
                  <RolarFim chave={String(itensNegocio.length + (rascunho ? 1 : 0))} />
                </div>
              </div>
              <Escrever
                key={conversa.id}
                acao={enviarDoPainel.bind(null, conversa.id)}
                negocioId={conversa.id}
                mensagens={soMensagens(itensNegocio)}
                temIa={!!ia}
                temVoz={!!voz}
                atalhos={atalhos}
                inicial={por === "cobranca" ? atalhos.find((x) => x.id === "cobranca")?.texto : undefined}
                cobrar={cobranca ? undefined : `/negocios/${conversa.id}?cobrar=1`}
                bloqueio={envio && !envio.pode && ["conversa_parada", "descartado", "sem_whatsapp", "modo_teste"].includes(envio.motivo ?? "") ? envio.mensagem : null}
              />
              </ConversaViva>
            </>
          ) : avulsa ? (
            <>
              <header className="flex items-center gap-3 border-b border-linha bg-[var(--wa-selecionado)] px-3 py-2.5 sm:px-4">
                <Link href="/conversas?ver=todas" className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5 lg:hidden" aria-label={tr("Voltar")}>
                  <ArrowLeft className="h-5 w-5" />
                </Link>
                <FichaContato
                  key={avulsa.id}
                  alvo={{ conversaId: avulsa.id }}
                  nome={avulsa.nome || perfis.de(avulsa.jid).comercial || numeroLegivel(avulsa.telefone) || tr("Sem nome")}
                  foto={perfis.de(avulsa.jid).foto}
                  acoes={
                    <>
                      <SalvarContato jid={avulsa.jid} nome={avulsa.nome ?? perfis.de(avulsa.jid).comercial ?? ""} />
                      <form action={apagarAvulsa.bind(null, avulsa.id)}>
                        <Confirmar className="btn btn-linha btn-sm" texto={tr("Tirar? Clique de novo")}>
                          <Trash2 className="h-3.5 w-3.5" />
                          {tr("Tirar do Garimpo")}
                        </Confirmar>
                      </form>
                    </>
                  }
                >
                  <span className="flex items-center gap-1.5 text-[16px] font-semibold">
                    <span className="truncate">{avulsa.nome || perfis.de(avulsa.jid).comercial || tr("Sem nome")}</span>
                    {perfis.de(avulsa.jid).verificado && <Verificado />}
                  </span>
                  <span className="flex flex-wrap gap-x-2 text-[14px] text-tinta-2">
                    <LinhaPresenca key={avulsa.id} alvo={{ conversaId: avulsa.id }} jid={avulsa.jid} vivo={vivo}><span className="num truncate">{numeroLegivel(avulsa.telefone) || avulsa.jid.split("@")[0]}</span></LinhaPresenca>
                    {perfis.de(avulsa.jid).comercial && <span>{tr("conta comercial")}</span>}
                  </span>
                </FichaContato>
                <Gaveta rotulo={<span className="flex items-center gap-1.5"><UserPlus className="h-3.5 w-3.5" /><span className="hidden sm:inline">{tr("Pôr na esteira")}</span></span>} icone={null} botao="btn btn-acao btn-sm" titulo={tr("Pôr na esteira")}>
                  <Form acao={virarNegocio.bind(null, avulsa.id)} className="flex flex-col gap-4">
                    <Campo rotulo={tr("Nome do negócio")}>
                      <input name="nome" defaultValue={avulsa.nome ?? ""} className="campo" placeholder={tr("Como o negócio se chama")} />
                    </Campo>
                    <Enviar>{tr("Criar negócio")}</Enviar>
                  </Form>
                </Gaveta>
              </header>
              <ConversaViva key={avulsa.id} sabe={sabeAqui} alvo={{ conversaId: avulsa.id }} nome={avulsa.nome || perfis.de(avulsa.jid).comercial || numeroLegivel(avulsa.telefone) || tr("Cliente")}>
              <Fixadas itens={itensAvulsa} />
              <div className="rolagem-wa min-h-0 flex-1 overflow-y-auto bg-[var(--wa-fundo)] px-3 py-4 sm:px-8">
                <div className="mx-auto max-w-[820px]">
                  <Selo>{tr("Fora da esteira: a IA não responde aqui")}</Selo>
                  <Mensagens itens={itensAvulsa} jid={avulsa.jid} />
                  <RolarFim chave={String(itensAvulsa.length)} />
                </div>
              </div>
              <Escrever key={avulsa.id} acao={enviarNaAvulsa.bind(null, avulsa.id)} conversaId={avulsa.id} mensagens={soMensagens(itensAvulsa)} temVoz={!!voz} />
              </ConversaViva>
            </>
          ) : (
            <div className="m-auto flex max-w-[360px] flex-col items-center gap-3 px-6 py-16 text-center">
              <span className="icone-chip h-14 w-14 rounded-2xl">
                <Icone nome="conversas" className="h-6 w-6" />
              </span>
              <p className="display text-[20px]">{tr("Escolha uma conversa")}</p>
              <div className="mt-1 flex flex-wrap justify-center gap-2">
                <Link href="/esteira" className="btn btn-linha">
                  {tr("Abrir a esteira")}
                </Link>
                <Link href="/conversas?ver=todas" className="btn btn-linha">
                  {tr("Ver todas as conversas")}
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
