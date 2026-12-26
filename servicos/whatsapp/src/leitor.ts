/**
 * O que cada mensagem do WhatsApp diz. Um lugar só, usado aqui e pelo painel (Evolution manda no
 * mesmo formato). Regra: nada some calado. Todo tipo está em DESTINO; o que não estiver aparece
 * na conversa como "só abre no celular".
 *
 * Sem dependência de propósito: lê o objeto da mensagem como dado simples.
 */

export type Botao = { tipo: "resposta" | "link" | "ligar" | "copiar" | "celular"; nome: string; valor?: string };
export type Cartao = {
  topo?: string;
  rodape?: string;
  /** Valores em centavos. */
  cobranca?: { numero?: string; moeda: string; total?: number; itens: { nome: string; quantidade?: number; valor?: number }[]; situacao?: string };
  pix?: { codigo?: string; chave?: string; recebedor?: string };
  botoes?: Botao[];
  lista?: { nome: string; linhas: { titulo: string; detalhe?: string; secao?: string }[] };
  contatos?: { nome: string; telefones: string[] }[];
  local?: { lat: number; lng: number; nome?: string; endereco?: string; aoVivo?: boolean };
  enquete?: { opcoes: { nome: string; votos?: number }[]; varias: boolean };
  evento?: { inicio?: string; fim?: string; local?: string; link?: string; cancelado?: boolean };
  /** Convite de grupo: só mostra. Entrar é decisão de quem lê. */
  convite?: { grupo: string; codigo?: string };
  cartoes?: { texto: string; cartao?: Cartao }[];
};
export type Lida = { texto: string; tipo: string; cartao?: Cartao };

export const SO_NO_CELULAR = "[só no celular]";
export const MAX_TEXTO = 65_000;

type No = Record<string, any>;

/**
 * mostra: vira mensagem · embrulho: o conteúdo está dentro · muda: altera outra mensagem ·
 * tecnica: controle do próprio WhatsApp, ou de canal, status e grupo, que não são conversa.
 */
type Destino = "mostra" | "embrulho" | "muda" | "tecnica";
const grupo = (d: Destino, nomes: string) => Object.fromEntries(nomes.trim().split(/\s+/).map((n) => [n, d]));
export const DESTINO: Record<string, Destino> = {
  ...grupo("mostra", `conversation extendedTextMessage imageMessage videoMessage ptvMessage audioMessage stickerMessage documentMessage contactMessage contactsArrayMessage
    locationMessage liveLocationMessage templateMessage highlyStructuredMessage interactiveMessage buttonsMessage listMessage buttonsResponseMessage listResponseMessage
    templateButtonReplyMessage interactiveResponseMessage productMessage orderMessage invoiceMessage requestPaymentMessage sendPaymentMessage declinePaymentRequestMessage
    cancelPaymentRequestMessage paymentInviteMessage groupInviteMessage newsletterAdminInviteMessage newsletterFollowerInviteMessageV2 pollCreationMessage pollCreationMessageV2
    pollCreationMessageV3 pollCreationMessageV5 pollResultSnapshotMessage pollResultSnapshotMessageV3 eventMessage scheduledCallCreationMessage scheduledCallEditMessage
    stickerPackMessage requestPhoneNumberMessage richResponseMessage placeholderMessage`),
  ...grupo("embrulho", `ephemeralMessage viewOnceMessage viewOnceMessageV2 viewOnceMessageV2Extension documentWithCaptionMessage deviceSentMessage groupMentionedMessage botInvokeMessage
    lottieStickerMessage pollCreationMessageV4 botForwardedMessage botTaskMessage questionMessage questionReplyMessage editedMessage`),
  ...grupo("muda", `reactionMessage encReactionMessage protocolMessage`),
  // associatedChildMessage é a cópia em HD de uma foto que já chegou (ver copiaEmHd); albumMessage só anuncia as fotos, que vêm uma a uma.
  ...grupo("tecnica", `senderKeyDistributionMessage fastRatchetKeySenderKeyDistributionMessage messageContextInfo call chat callLogMesssage bcallMessage stickerSyncRmrMessage
    pollUpdateMessage keepInChatMessage pinInChatMessage messageHistoryBundle messageHistoryNotice encCommentMessage commentMessage encEventResponseMessage secretEncryptedMessage
    albumMessage associatedChildMessage eventCoverImage pollCreationOptionImageMessage limitSharingMessage statusMentionMessage groupStatusMentionMessage statusAddYours
    groupStatusMessage groupStatusMessageV2 statusNotificationMessage statusQuestionAnswerMessage questionResponseMessage statusQuotedMessage statusStickerInteractionMessage`),
};

/** Tira os embrulhos ("temporária", "documento com legenda"…). */
export function desembrulhar(m: No | null | undefined): No | null {
  let x = m ?? null;
  for (let i = 0; x && i < 6; i++) {
    const k: string | undefined = Object.keys(x).find((n) => DESTINO[n] === "embrulho" && x![n]?.message);
    if (!k) break;
    x = x[k].message as No;
  }
  return x;
}

/** Visualização única. Empresa também embrulha cobrança e botões assim: esses são mensagem comum. */
export function ehVistaUnica(m: No | null | undefined): boolean {
  let embrulhada = false;
  for (let x: No | null = m ?? null, i = 0; x && i < 6; i++) {
    embrulhada ||= !!(x.viewOnceMessage || x.viewOnceMessageV2 || x.viewOnceMessageV2Extension);
    const k: string | undefined = Object.keys(x).find((n) => DESTINO[n] === "embrulho" && x![n]?.message);
    if (!k) break;
    x = x[k].message as No;
  }
  const c = desembrulhar(m);
  const arq = c?.imageMessage ?? c?.videoMessage ?? c?.audioMessage ?? c?.ptvMessage;
  if (arq) return embrulhada || !!arq.viewOnce;
  // Embrulho vazio: o conteúdo não veio.
  return embrulhada && !!c && !Object.keys(c).some((n) => DESTINO[n] === "mostra");
}

const HD = new Set<unknown>([5, 10, "HD_VIDEO_DUAL_UPLOAD", "HD_IMAGE_DUAL_UPLOAD"]);
/** Foto ou vídeo em HD chega duas vezes: primeiro a versão leve, depois esta, que aponta para ela (`de`). */
export function copiaEmHd(m: No | null | undefined) {
  const dentro = m?.associatedChildMessage?.message as No | undefined;
  const elo = m?.messageContextInfo?.messageAssociation ?? dentro?.messageContextInfo?.messageAssociation;
  const de = elo?.parentMessageKey?.id as string | undefined;
  const arquivo = de && HD.has(elo.associationType) ? arquivoDa(dentro) : null;
  return arquivo ? { de: de!, arquivo } : null;
}

/** Quem ela responde e se veio encaminhada, seja qual for o tipo. */
export const contextoDe = (m: No | null | undefined): No | null => {
  const c = desembrulhar(m);
  return c ? ((Object.values(c).find((v) => v && typeof v === "object" && (v as No).contextInfo) as No | undefined)?.contextInfo ?? null) : null;
};

export type TipoArquivo = "audio" | "imagem" | "video" | "figurinha" | "documento";
/** O arquivo da mensagem, inclusive o que vem no topo de um cartão. `no` é o pedaço que o Baileys sabe baixar. */
export function arquivoDa(m: No | null | undefined): { tipo: TipoArquivo; mime: string; tamanho: number; no: No } | null {
  const c = desembrulhar(m);
  if (!c || ehVistaUnica(m)) return null;
  const modelo = modeloDe(c);
  const produto = c.productMessage?.product?.productImage;
  for (const x of [c, c.interactiveMessage?.header, modelo, modelo?.header, c.buttonsMessage, produto ? { imageMessage: produto } : null] as (No | null | undefined)[])
    for (const [chave, tipo, mime] of [["imageMessage", "imagem", "image/jpeg"], ["videoMessage", "video", "video/mp4"], ["ptvMessage", "video", "video/mp4"], ["audioMessage", "audio", "audio/ogg; codecs=opus"], ["stickerMessage", "figurinha", "image/webp"], ["documentMessage", "documento", "application/octet-stream"]] as const) {
      const a = x?.[chave];
      if (a) return { tipo, mime: a.mimetype || mime, tamanho: Number(a.fileLength ?? 0), no: { [chave === "ptvMessage" ? "videoMessage" : chave]: a } };
    }
  return null;
}

const modeloDe = (c: No): No | null => {
  const t = c.templateMessage ?? c.highlyStructuredMessage?.hydratedHsm;
  return t ? (t.hydratedTemplate ?? t.hydratedFourRowTemplate ?? t.interactiveMessageTemplate ?? null) : null;
};
const json = (s: unknown): No => {
  try {
    const x = JSON.parse(String(s ?? "")) as unknown;
    return x && typeof x === "object" ? (x as No) : {};
  } catch {
    return {};
  }
};
const txt = (s: unknown, max = 300) => (typeof s === "string" && s.trim() ? s.trim().slice(0, max) : undefined);
/** Só endereço de verdade vira link: "javascript:" vindo de mensagem não. */
const link = (s: unknown) => (typeof s === "string" && /^https?:\/\//i.test(s.trim()) ? s.trim().slice(0, 2000) : undefined);
/** { value, offset } do WhatsApp → centavos. */
const centavos = (a: No | null | undefined) => {
  const v = Number(a?.value), o = Number(a?.offset || 100);
  return a && Number.isFinite(v) && o > 0 ? Math.round((v / o) * 100) : undefined;
};
const milesimos = (v: unknown) => (v != null && Number.isFinite(Number(v)) ? Math.round(Number(v) / 10) : undefined);
const quando = (s: unknown) => (Number(s) > 0 ? new Date(Number(s) * 1000).toISOString() : undefined);

/** Sem campo vazio: o que não existe não ocupa o banco. */
function enxuto<T extends object>(o: T): T | undefined {
  const e = Object.entries(o).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length));
  return e.length ? (Object.fromEntries(e) as T) : undefined;
}

const SITUACAO: Record<string, string> = { pending: "pendente", processing: "em andamento", partially_shipped: "enviado em parte", shipped: "enviado", completed: "concluído", canceled: "cancelado", captured: "pago", failed: "não passou" };

/** Os botões modernos: cada um é um nome e um JSON próprio. */
function fluxo(botoes: No[] | undefined): Cartao {
  const c: Cartao = { botoes: [] };
  for (const b of botoes ?? []) {
    const p = json(b.buttonParamsJson);
    const nome = txt(p.display_text, 80);
    if (b.name === "quick_reply" && nome) c.botoes!.push({ tipo: "resposta", nome });
    else if (b.name === "cta_url" && link(p.url)) c.botoes!.push({ tipo: "link", nome: nome ?? "Abrir", valor: link(p.url) });
    else if (b.name === "cta_call" && txt(p.phone_number)) c.botoes!.push({ tipo: "ligar", nome: nome ?? "Ligar", valor: txt(p.phone_number, 30) });
    else if (b.name === "cta_copy" && txt(p.copy_code)) c.botoes!.push({ tipo: "copiar", nome: nome ?? "Copiar código", valor: txt(p.copy_code, 2000) });
    else if (b.name === "single_select") c.lista = lista(p.title, p.sections);
    else if (/^(review_and_pay|review_order|payment_info|payment_status)$/.test(b.name ?? "")) {
      const pix = ((p.payment_settings ?? []) as No[]).map((s) => s.pix_dynamic_code ?? s.pix_static_code).find(Boolean) as No | undefined;
      const pago = /^(captured|paid)$/.test(String(p.payment_status ?? p.payment?.status ?? ""));
      const estado = pago ? "captured" : String(p.order?.status ?? "");
      const itens = ((p.order?.items ?? []) as No[]).slice(0, 30).flatMap((i) => (txt(i.name) ? [enxuto({ nome: txt(i.name)!, quantidade: Number(i.quantity) || undefined, valor: centavos(i.sale_amount ?? i.amount) })!] : []));
      const total = centavos(p.total_amount);
      if (total !== undefined || itens.length || txt(p.reference_id)) c.cobranca = enxuto({ numero: txt(p.reference_id, 60), moeda: txt(p.currency, 3) ?? "BRL", total, situacao: estado && estado !== "pending" ? (SITUACAO[estado] ?? txt(estado, 40)) : undefined, itens })!;
      c.cobranca && (c.cobranca.itens ??= []);
      if (pix && (txt(pix.code) || txt(pix.key))) c.pix = enxuto({ codigo: txt(pix.code, 2000), chave: txt(pix.key, 120), recebedor: txt(pix.merchant_name, 120) });
    // Formulário, catálogo, link estranho: tocar aqui mandaria uma resposta que a empresa não espera.
    } else if (nome) c.botoes!.push({ tipo: "celular", nome });
  }
  return c;
}

function lista(nome: unknown, secoes: unknown): Cartao["lista"] {
  const linhas = ((Array.isArray(secoes) ? secoes : []) as No[]).flatMap((s) => ((s.rows ?? []) as No[]).flatMap((r) => (txt(r.title) ? [enxuto({ titulo: txt(r.title)!, detalhe: txt(r.description), secao: txt(s.title) })!] : [])));
  return linhas.length ? { nome: txt(nome, 80) ?? "Opções", linhas: linhas.slice(0, 60) } : undefined;
}

/** Nome e telefones de um vCard. */
export function lerVcard(v: unknown, nome?: unknown): { nome: string; telefones: string[] } {
  const linhas = String(v ?? "").replace(/\\n/g, "\n").split(/\r?\n/);
  const fn = linhas.find((l) => /^FN[;:]/i.test(l))?.replace(/^[^:]*:/, "");
  return { nome: txt(nome, 120) ?? txt(fn, 120) ?? "Contato", telefones: [...new Set(linhas.filter((l) => /^(item\d+\.)?TEL/i.test(l)).map((l) => (l.match(/waid=(\d+)/i)?.[1] ?? l.replace(/^[^:]*:/, "")).replace(/\D/g, "")).filter((t) => t.length > 5))].slice(0, 5) };
}

function interativa(i: No): Lida {
  const f = fluxo(i.nativeFlowMessage?.buttons);
  const cartoes = ((i.carouselMessage?.cards ?? []) as No[]).slice(0, 10).map((c) => { const l = interativa(c); return l.cartao ? { texto: l.texto === SO_NO_CELULAR ? "" : l.texto, cartao: l.cartao } : { texto: l.texto }; });
  const cartao = enxuto<Cartao>({ topo: txt(i.header?.title), rodape: txt(i.footer?.text), ...f, cartoes });
  return montar(txt(i.body?.text, MAX_TEXTO), cartao, "interativa", i.header);
}

/** Sem texto, a prévia diz o que é. Sem nada, avisa. */
function montar(texto: string | undefined, cartao: Cartao | undefined, tipo: string, midia?: No | null): Lida {
  const c = cartao ?? {};
  const nome = texto ?? c.topo ?? (c.pix || c.cobranca ? "[cobrança]" : midia?.imageMessage ? "[imagem]" : midia?.videoMessage ? "[vídeo]" : midia?.documentMessage ? "[documento]" : c.cartoes || c.botoes || c.lista ? "[opções]" : SO_NO_CELULAR);
  return { texto: nome, tipo, ...(cartao ? { cartao } : {}) };
}

const lugar = (l: No, aoVivo = false): Cartao["local"] => (l.degreesLatitude != null && l.degreesLongitude != null ? enxuto({ lat: Number(l.degreesLatitude), lng: Number(l.degreesLongitude), nome: txt(l.name), endereco: txt(l.address), aoVivo: aoVivo || l.isLive || undefined }) : undefined);
const doc = (d: No) => d.caption || `[documento${d.fileName ? `: ${d.fileName}` : ""}]`;

/** null = não é mensagem para ler (controle do WhatsApp ou mudança em outra). */
export function lerMensagem(bruta: No | null | undefined): Lida | null {
  if (!bruta) return null;
  if (ehVistaUnica(bruta)) return { texto: "[visualização única]", tipo: "vista_unica" };
  const m = desembrulhar(bruta)!;
  const simples = (texto: unknown, tipo = "texto"): Lida => ({ texto: txt(texto, MAX_TEXTO) ?? SO_NO_CELULAR, tipo });

  if (m.conversation) return { texto: m.conversation, tipo: "texto" };
  if (m.extendedTextMessage?.text) return { texto: m.extendedTextMessage.text, tipo: "texto" };
  if (m.imageMessage) return { texto: m.imageMessage.caption || "[imagem]", tipo: "imagem" };
  if (m.videoMessage ?? m.ptvMessage) return { texto: (m.videoMessage ?? m.ptvMessage).caption || "[vídeo]", tipo: "video" };
  if (m.audioMessage) return { texto: "[áudio]", tipo: "audio" };
  if (m.documentMessage) return { texto: doc(m.documentMessage), tipo: "documento" };
  if (m.stickerMessage) return { texto: "[figurinha]", tipo: "figurinha" };
  if (m.stickerPackMessage) return simples(`Pacote de figurinhas: ${m.stickerPackMessage.name || "sem nome"}`, "figurinha");

  if (m.contactMessage) return { texto: "[contato]", tipo: "contato", cartao: { contatos: [lerVcard(m.contactMessage.vcard, m.contactMessage.displayName)] } };
  if (m.contactsArrayMessage) return { texto: "[contato]", tipo: "contato", cartao: { contatos: ((m.contactsArrayMessage.contacts ?? []) as No[]).slice(0, 20).map((c) => lerVcard(c.vcard, c.displayName)) } };
  const onde = m.locationMessage ?? m.liveLocationMessage;
  if (onde) return { texto: txt(onde.caption ?? onde.comment) ?? "[localização]", tipo: "localizacao", cartao: enxuto<Cartao>({ local: lugar(onde, !!m.liveLocationMessage) }) };

  if (m.interactiveMessage) return interativa(m.interactiveMessage);
  if (m.templateMessage || m.highlyStructuredMessage) {
    const t = modeloDe(m);
    if (!t) return simples(null, "interativa");
    if (t.body || t.nativeFlowMessage) return interativa(t);
    const botoes = ((t.hydratedButtons ?? []) as No[]).flatMap((b): Botao[] => {
      const r = b.quickReplyButton, u = b.urlButton, c = b.callButton;
      if (r && txt(r.displayText)) return [{ tipo: "resposta", nome: txt(r.displayText, 80)! }];
      if (u && link(u.url)) return [{ tipo: "link", nome: txt(u.displayText, 80) ?? "Abrir", valor: link(u.url) }];
      return c && txt(c.phoneNumber) ? [{ tipo: "ligar", nome: txt(c.displayText, 80) ?? "Ligar", valor: txt(c.phoneNumber, 30) }] : [];
    });
    return montar(txt(t.hydratedContentText, MAX_TEXTO), enxuto<Cartao>({ topo: txt(t.hydratedTitleText), rodape: txt(t.hydratedFooterText), botoes }), "interativa", t);
  }
  if (m.buttonsMessage) {
    const b = m.buttonsMessage;
    const botoes = ((b.buttons ?? []) as No[]).flatMap((x): Botao[] => (txt(x.buttonText?.displayText) ? [{ tipo: "resposta", nome: txt(x.buttonText.displayText, 80)! }] : []));
    return montar(txt(b.contentText, MAX_TEXTO), enxuto<Cartao>({ topo: txt(b.text), rodape: txt(b.footerText), botoes }), "interativa", b);
  }
  if (m.listMessage) {
    const l = m.listMessage;
    return montar(txt(l.description, MAX_TEXTO), enxuto<Cartao>({ topo: txt(l.title), rodape: txt(l.footerText), lista: lista(l.buttonText, l.sections) }), "interativa");
  }
  if (m.buttonsResponseMessage) return simples(m.buttonsResponseMessage.selectedDisplayText ?? m.buttonsResponseMessage.selectedButtonId);
  if (m.templateButtonReplyMessage) return simples(m.templateButtonReplyMessage.selectedDisplayText ?? m.templateButtonReplyMessage.selectedId);
  if (m.listResponseMessage) return simples(m.listResponseMessage.title ?? m.listResponseMessage.description);
  if (m.interactiveResponseMessage) return simples(m.interactiveResponseMessage.body?.text ?? "Respondeu um formulário");

  if (m.productMessage) {
    const p = m.productMessage.product ?? {};
    const valor = milesimos(p.salePriceAmount1000 ?? p.priceAmount1000);
    const abrir = link(p.url);
    return montar(txt(m.productMessage.body, MAX_TEXTO) ?? txt(p.description, MAX_TEXTO), enxuto<Cartao>({ rodape: txt(m.productMessage.footer), cobranca: { moeda: p.currencyCode || "BRL", itens: [enxuto({ nome: txt(p.title) ?? "Produto", valor })!] }, botoes: abrir ? [{ tipo: "link", nome: "Ver produto", valor: abrir }] : [] }), "produto");
  }
  if (m.orderMessage) {
    const o = m.orderMessage;
    return montar(txt(o.message, MAX_TEXTO) ?? "Pedido pelo catálogo", { cobranca: enxuto({ numero: txt(o.orderId, 60), moeda: o.totalCurrencyCode || "BRL", total: milesimos(o.totalAmount1000), itens: [enxuto({ nome: txt(o.orderTitle) ?? "Pedido", quantidade: Number(o.itemCount) || undefined })!] })! }, "pedido");
  }
  if (m.requestPaymentMessage) {
    const r = m.requestPaymentMessage;
    const nota = lerMensagem(r.noteMessage);
    return montar(nota?.texto ?? "Pedido de pagamento", { cobranca: enxuto({ moeda: r.currencyCodeIso4217 || r.amount?.currencyCode || "BRL", total: centavos(r.amount) ?? milesimos(r.amount1000), itens: [] })! }, "pagamento");
  }
  if (m.sendPaymentMessage) return simples(`Pagamento feito pelo WhatsApp${m.sendPaymentMessage.noteMessage ? `: ${lerMensagem(m.sendPaymentMessage.noteMessage)?.texto ?? ""}` : ""}`, "pagamento");
  if (m.declinePaymentRequestMessage) return simples("Recusou o pedido de pagamento", "pagamento");
  if (m.cancelPaymentRequestMessage) return simples("Cancelou o pedido de pagamento", "pagamento");
  if (m.paymentInviteMessage) return simples("Convite para usar pagamentos no WhatsApp", "pagamento");
  if (m.invoiceMessage) return simples(m.invoiceMessage.note ?? "Fatura", "pagamento");

  if (m.groupInviteMessage) return { texto: txt(m.groupInviteMessage.caption, MAX_TEXTO) ?? "Convite para um grupo", tipo: "convite", cartao: { convite: enxuto({ grupo: txt(m.groupInviteMessage.groupName, 120) ?? "Grupo", codigo: txt(m.groupInviteMessage.inviteCode, 60) })! } };
  const canal = m.newsletterAdminInviteMessage ?? m.newsletterFollowerInviteMessageV2;
  if (canal) return simples(canal.caption || `Convite para o canal ${canal.newsletterName ?? ""}`, "convite");

  const enq = m.pollCreationMessage ?? m.pollCreationMessageV2 ?? m.pollCreationMessageV3 ?? m.pollCreationMessageV5;
  if (enq) return { texto: txt(enq.name, 1000) ?? "Enquete", tipo: "enquete", cartao: { enquete: { opcoes: ((enq.options ?? []) as No[]).slice(0, 20).map((o) => ({ nome: txt(o.optionName, 200) ?? "?" })), varias: enq.selectableOptionsCount !== 1 } } };
  const fim = m.pollResultSnapshotMessage ?? m.pollResultSnapshotMessageV3;
  if (fim) return { texto: txt(fim.name, 1000) ?? "Resultado da enquete", tipo: "enquete", cartao: { enquete: { opcoes: ((fim.pollVotes ?? []) as No[]).slice(0, 20).map((o) => ({ nome: txt(o.optionName, 200) ?? "?", votos: Number(o.optionVoteCount ?? 0) })), varias: true } } };
  if (m.eventMessage) {
    const e = m.eventMessage;
    return { texto: [txt(e.name, 300) ?? "Evento", txt(e.description, 4000)].filter(Boolean).join("\n"), tipo: "evento", cartao: { evento: enxuto({ inicio: quando(e.startTime), fim: quando(e.endTime), local: txt(e.location?.name ?? e.location?.address), link: link(e.joinLink), cancelado: e.isCanceled || undefined }) ?? {} } };
  }
  if (m.scheduledCallCreationMessage) return { texto: txt(m.scheduledCallCreationMessage.title) ?? "Ligação marcada", tipo: "evento", cartao: { evento: enxuto({ inicio: quando(Number(m.scheduledCallCreationMessage.scheduledTimestampMs) / 1000) }) ?? {} } };
  if (m.scheduledCallEditMessage) return simples("Ligação marcada foi cancelada", "evento");
  if (m.requestPhoneNumberMessage) return simples("Pediu o seu número de telefone");
  if (m.richResponseMessage) return simples(((m.richResponseMessage.submessages ?? []) as No[]).map((s) => s.messageText).filter(Boolean).join("\n"));

  const nomes = Object.keys(m).filter((k) => m[k] != null);
  // Texto vazio, reação, chave de cifra, voto: nada para ler. Qualquer outra coisa é novidade do WhatsApp.
  if (!nomes.some((k) => !DESTINO[k] || k === "placeholderMessage")) return null;
  return { texto: SO_NO_CELULAR, tipo: "desconhecida" };
}

const real = (c: number, moeda: string) => { try { return (c / 100).toLocaleString("pt-BR", { style: "currency", currency: moeda }); } catch { return `${moeda} ${(c / 100).toFixed(2)}`; } };
/** O cartão em uma linha, para a IA e a API saberem o que a pessoa viu. O código Pix inteiro não vai. */
export function resumoCartao(c: Cartao): string {
  return [
    c.topo,
    c.cobranca && `cobrança${c.cobranca.numero ? ` ${c.cobranca.numero}` : ""}: ${c.cobranca.itens.map((i) => `${i.quantidade ? `${i.quantidade}x ` : ""}${i.nome}${i.valor != null ? ` ${real(i.valor, c.cobranca!.moeda)}` : ""}`).join(", ")}${c.cobranca.total != null ? ` total ${real(c.cobranca.total, c.cobranca.moeda)}` : ""}${c.cobranca.situacao ? ` (${c.cobranca.situacao})` : ""}`,
    c.pix && `Pix${c.pix.recebedor ? ` para ${c.pix.recebedor}` : ""}`,
    c.lista && `opções: ${c.lista.linhas.map((l) => l.titulo).join(" | ")}`,
    c.botoes?.length && `botões: ${c.botoes.map((b) => b.nome).join(" | ")}`,
    c.contatos && `contato: ${c.contatos.map((x) => `${x.nome} ${x.telefones.join(" ")}`).join("; ")}`,
    c.local && `local: ${[c.local.nome, c.local.endereco, `${c.local.lat},${c.local.lng}`].filter(Boolean).join(", ")}`,
    c.enquete && `enquete: ${c.enquete.opcoes.map((o) => o.nome).join(" | ")}`,
    c.evento && `evento${c.evento.inicio ? ` em ${c.evento.inicio}` : ""}${c.evento.cancelado ? " cancelado" : ""}`,
    c.convite && `convite para o grupo ${c.convite.grupo}`,
    c.cartoes && c.cartoes.map((x) => [x.texto, x.cartao && resumoCartao(x.cartao)].filter(Boolean).join(": ")).join(" / "),
    c.rodape,
  ].filter(Boolean).join("; ").slice(0, 1500);
}

export function lerCartao(s: string | null | undefined): Cartao | null {
  const c = s ? (json(s) as Cartao) : null;
  return c && Object.keys(c).length ? c : null;
}
