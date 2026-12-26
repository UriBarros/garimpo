import { relogio } from "@/lib/i18n";
/**
 * Regras puras da conversa: reconhecer resposta automática (menu, ausência,
 * boas-vindas) e pedido explícito (parar / falar com uma pessoa).
 */

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** O mesmo que as regras em português, para quem responde em outra língua. O texto chega sem acento e em minúsculas. */
const OUTRAS_LINGUAS = {
  automatica:
    /\b(auto(?:matic|mated)?[- ]?(?:reply|response|message)|virtual assistant|thank(?:s| you) for (?:contacting|reaching out|your message|messaging)|we(?:'ll| will) (?:get back|reply|respond)|(?:our )?(?:business|opening|office) hours|currently (?:closed|unavailable|away)|how (?:can|may) (?:i|we) help|please (?:select|choose) an option|(?:press|type|reply with) \d|respuesta automatica|mensaje automatico|asistente virtual|gracias por (?:contactar|comunicarte|comunicarse|escribir|tu mensaje|su mensaje)|(?:te|le|les) responderemos|en breve (?:te|le|un)|horario de atencion|fuera de(?:l)? horario|como (?:puedo|podemos) ayudar|(?:elige|elija|seleccione) una opcion|(?:marque|escriba|digite) \d|reponse automatique|message automatique|merci de (?:nous avoir|votre message)|automatische (?:antwort|nachricht)|(?:vielen )?dank fur (?:ihre|deine) nachricht|risposta automatica|messaggio automatico|grazie per averci contattato)\b/,
  humano:
    /\b(?:(?:talk|speak|chat) (?:to|with) (?:a |an |some)?(?:real |actual )?(?:human|person|someone|agent|representative)|human agent|(?:hablar|comunicarme) con (?:una? )?(?:persona|humano|asesor|agente|alguien)|parler a (?:un humain|une personne|quelqu.un)|mit einem (?:menschen|mitarbeiter) (?:sprechen|reden)|parlare con (?:una persona|un operatore))\b/,
  parar:
    /\b(?:not interested|no interest|unsubscribe|opt[- ]?out|(?:stop|quit) (?:messaging|texting|contacting|sending|writing|calling)|(?:don.?t|do not) (?:message|text|contact|write|call|send)(?: to)? me|(?:remove|delete) (?:me|my number)|take me off|leave me alone|no (?:me|nos) interesa|no (?:estoy|estamos) interesad[oa]s?|(?:deja|deje|dejen|para|pare) de (?:escribir|enviar|mandar|llamar|contactar)\w*|no me (?:escriba|escribas|escriban|envie|envies|manden|mandes|contacte|contactes|llame|llames)|(?:borra|borre|elimina|elimine|quita|quite) mi numero|dar(?:me)? de baja|pas interesse?e?|(?:arretez|cessez) de m|ne (?:m.ecrivez|me contactez) plus|desabonner|kein interesse|nicht interessiert|(?:bitte )?keine nachrichten|(?:non sono|non siamo) interessat[oi]|non (?:mi )?(?:scrivete|scriva|contattate)|cancellami)\b/,
};
/** A mensagem inteira é só a palavra que as operadoras do mundo todo usam para sair. */
const PALAVRA_DE_PARAR = /^(?:stop|stopall|unsubscribe|cancel|quit|end|baja|alto|arret|stopp|basta)[.! ]*$/;

export function pareceAutomatica(corpo: string): boolean {
  const t = normalizar(corpo);
  const linkAgenda = /(?:https?:\/\/|www\.)\S*(?:topagenda|booksy|trinks|vagaro|agenda(?:click|pro)?|salao99|avec)\S*/i.test(corpo);
  const horario =
    /\b(?:seg(?:unda)?(?:\s*(?:a|ate|-)\s*sex(?:ta)?)?|sab(?:ado)?|dom(?:ingo)?)\b[^\n]{0,45}\b\d{1,2}(?::\d{2})?\s*(?:h|:|-|as)\s*\d{0,2}/.test(t) &&
    /(?:\n|;|\|).{0,20}\b(?:sab(?:ado)?|dom(?:ingo)?|seg(?:unda)?)\b/.test(t);
  const menu = /(?:^|\n)\s*(?:opcao\s*)?[1-9][.)\-:]?\s+.{2,}(?:\n\s*(?:opcao\s*)?[1-9][.)\-:]?\s+.{2,})+/i.test(t);
  return (
    /\b(mensagem automatica|resposta automatica|atendimento (automatico|virtual)|assistente virtual|seja (muito )?bem-vind[oa]|bem-vind[oa] (ao|a|a nossa|em)|como (posso|podemos) ajudar|agradece (o )?seu contato|obrigad[oa] por (entrar em contato|sua mensagem)|recebemos (sua|a sua) mensagem|sua mensagem (foi )?recebida|responderemos (em breve|assim que possivel)|retornaremos (em breve|assim que possivel)|logo (responderemos|retornaremos)|aguarde (um momento|nosso atendimento)|horario de (atendimento|funcionamento)|fora do horario|digite|escolha uma opcao|menu de opcoes|em breve (um|nosso) atendente|link para agendar|baixe? o app)\b/.test(t) ||
    OUTRAS_LINGUAS.automatica.test(t) ||
    linkAgenda ||
    horario ||
    menu
  );
}

/** Automática pelo texto, ou pela pressa: a 1ª resposta em menos de 10 s não foi digitada. */
export function respostaAutomatica(e: { texto: string; primeiraResposta: boolean; recebidaEm: Date; nossaUltimaEm: Date | null }): boolean {
  if (pareceAutomatica(e.texto)) return true;
  if (!e.primeiraResposta || !e.nossaUltimaEm) return false;
  const ms = e.recebidaEm.getTime() - e.nossaUltimaEm.getTime();
  return ms >= 0 && ms < 10_000;
}

export function pedidoExplicito(corpo: string): "humano" | "parar" | null {
  const t = normalizar(corpo);
  if (OUTRAS_LINGUAS.humano.test(t)) return "humano";
  if (OUTRAS_LINGUAS.parar.test(t) || PALAVRA_DE_PARAR.test(t.trim())) return "parar";
  if (/\b(quero|preciso|posso|gostaria de)\b.{0,35}\b(falar|conversar)\b.{0,25}\b(humano|pessoa|atendente)\b|\b(atendimento humano|falar com humano)\b/.test(t)) return "humano";
  if (/\b(nao (tenho|temos) interesse|sem interesse|(pare|para|parem|parar) de (me )?(mandar|enviar|chamar)|nao (me )?(mande|manda|envie|envia|chame|chama)( mais)?( mensage(m|ns))?|(me )?(remova|remove|tira|tire|retira|retire|exclua) (meu|o meu|esse) (numero|contato)|me (remova|remove|tira|tire|retira|retire) (da|dessa|desta) lista|nao quero)\b/.test(t)) return "parar";
  return null;
}

/** Meia-noite de hoje no fuso escolhido (padrão: São Paulo). */
export function inicioDoDia(agora = new Date(), fuso = relogio()): Date {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: fuso }).format(agora);
  const off = new Intl.DateTimeFormat("en-US", { timeZone: fuso, timeZoneName: "longOffset" }).formatToParts(agora).find((p) => p.type === "timeZoneName")?.value.replace("GMT", "") || "+00:00";
  return new Date(`${dia}T00:00:00${off === "" ? "+00:00" : off}`);
}
