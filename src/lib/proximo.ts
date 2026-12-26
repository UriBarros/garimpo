import { tr } from "@/lib/i18n";
/** O próximo passo de um negócio: cada função termina apontando para a seguinte. */
export type Proximo = { titulo: string; botao: string; tipo: "previa" | "link" | "cobrar" | "entregar"; href?: string; cobrancaId?: string };

export function proximoPasso(n: {
  id: string; etapa: string; whatsapp: string | null; semWhatsapp: boolean; produtoId: string | null;
  previas: { status: string; expiraEm: Date; visitas: number }[];
  cobrancas: { id: string; token: string; status: string; produtoId: string | null; entregueEm: Date | null; expiraEm: Date }[];
  mensagens: { tipo: string; automatica: boolean; texto: string }[];
}, temProduto: boolean, agora = new Date()): Proximo | null {
  const conversa = `/conversas?n=${n.id}`;
  const entregar = n.cobrancas.find((c) => c.status === "PAGA" && c.produtoId && !c.entregueEm);
  if (entregar) return { titulo: tr("Pagou. Falta entregar."), botao: tr("Já entreguei"), tipo: "entregar", cobrancaId: entregar.id };
  if (n.etapa === "DESCARTADO") return null;
  if (n.etapa === "FECHADO") return { titulo: tr("Cliente seu. Quem já comprou compra de novo."), botao: tr("Oferecer outra coisa"), tipo: "link", href: conversa };
  if (!temProduto) return { titulo: tr("Falta dizer o que você vende."), botao: tr("Cadastrar produto"), tipo: "link", href: "/produtos" };
  const ultima = n.mensagens.find((m) => !(m.tipo === "RESPOSTA_RECEBIDA" && m.automatica));
  const aberta = n.cobrancas.find((c) => (c.status === "ABERTA" || c.status === "PENDENTE") && c.expiraEm > agora);
  if (aberta && !n.mensagens.some((m) => m.tipo === "MENSAGEM_ENVIADA" && m.texto.includes(aberta.token))) return { titulo: tr("A cobrança está pronta. Falta mandar."), botao: tr("Mandar no WhatsApp"), tipo: "link", href: `${conversa}&por=cobranca` };
  if (ultima?.tipo === "RESPOSTA_RECEBIDA") return { titulo: tr("Está esperando sua resposta."), botao: tr("Responder"), tipo: "link", href: conversa };
  if (aberta) return { titulo: tr("O link de pagamento está com ele."), botao: tr("Ver conversa"), tipo: "link", href: conversa };
  if (n.etapa === "RESPONDEU") return { titulo: tr("Já respondeu. Se topou, mande a cobrança."), botao: tr("Cobrar"), tipo: "cobrar" };
  const previa = n.previas.find((p) => p.status !== "DESCARTADA" && p.expiraEm > agora);
  if (!previa) return { titulo: tr("Monte a página para mostrar o que você vende."), botao: tr("Montar página"), tipo: "previa" };
  if (n.semWhatsapp || !n.whatsapp) return { titulo: tr("Falta um número com WhatsApp."), botao: tr("Ver conversa"), tipo: "link", href: conversa };
  if (ultima) return { titulo: previa.visitas ? tr("Abriu a página e ainda não falou.") : tr("Chamado. Agora é esperar ou retomar."), botao: tr("Ver conversa"), tipo: "link", href: conversa };
  return { titulo: tr("A página está pronta. Chame."), botao: tr("Chamar no WhatsApp"), tipo: "link", href: conversa };
}
