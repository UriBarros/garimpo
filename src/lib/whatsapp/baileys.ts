import { tr } from "@/lib/i18n";
import type { Valores } from "@/lib/config";
import { fora, http, sem } from "@/lib/whatsapp/comum";
import type { ClienteWhatsapp, OpcoesMensagem, Situacao } from "@/lib/whatsapp/contrato";

/** O VERSAO de servicos/whatsapp/src/index.ts que este painel espera. */
const VERSAO_SERVICO = 4;

/** Baileys: o serviço local servicos/whatsapp, conectado por QR code. */
export function baileys(v: Valores): ClienteWhatsapp {
  const base = sem(String(v.url || "http://127.0.0.1:4320"));
  const h = { "content-type": "application/json", "x-whatsapp-token": String(v.token || "") };
  const situ = (s: Omit<Situacao, "provedor">): Situacao => ({ provedor: "baileys", ...s });
  const extras = (o?: OpcoesMensagem) => ({ citar: o?.citar ?? null, encaminhada: !!o?.encaminhada });
  const mandar = async (rota: string, corpo: unknown, timeoutMs: number) => {
    const r = await http<{ id: string; em: string }>(`${base}/${rota}`, { method: "POST", headers: h, body: JSON.stringify(corpo), timeoutMs });
    return { id: r.id, em: new Date(r.em) };
  };
  const pedir = async (rota: string, corpo: unknown) => void (await http(`${base}/${rota}`, { method: "POST", headers: h, body: JSON.stringify(corpo), timeoutMs: 30_000 }));
  return {
    id: "baileys",
    sabe: ["responder", "midia", "reagir", "editar", "apagar", "lida", "ligacao", "recusar", "contato", "antigas", "bloquear", "presenca", "digitar"],
    async entrarGrupo(codigo) {
      return (await http<{ resultado: "entrou" | "ja_estava" | "aguardando" }>(`${base}/entrar-grupo`, { method: "POST", headers: h, body: JSON.stringify({ codigo }), timeoutMs: 30_000 })).resultado;
    },
    async situacao() {
      try {
        const { versao = 0, ...e } = await http<Omit<Situacao, "provedor"> & { versao?: number }>(`${base}/estado`, { headers: h, timeoutMs: 4000 });
        return situ({ ...e, velho: versao < VERSAO_SERVICO });
      } catch (e) {
        return fora("baileys", tr("O serviço servicos/whatsapp não respondeu em {0}. Rode \"npm run tudo\" ou \"npm start\" dentro de servicos/whatsapp. ({1})", base, e instanceof Error ? e.message : String(e)));
      }
    },
    conectar: async () => situ(await http(`${base}/conectar`, { method: "POST", headers: h, body: "{}" })),
    desconectar: async () => situ(await http(`${base}/desconectar`, { method: "POST", headers: h, body: "{}" })),
    async verificar(numero) {
      const r = await http<{ achado: { jid: string } | null }>(`${base}/verificar`, { method: "POST", headers: h, body: JSON.stringify({ telefone: numero }), timeoutMs: 30_000 });
      return r.achado?.jid ?? null;
    },
    enviar: (destino, texto, o) => mandar("enviar", { jid: destino, texto, ...extras(o) }, 45_000),
    async perfil(destino) {
      const r = await http<{ base64: string | null; comercial: string | null; verificado: boolean; recado?: string | null }>(`${base}/perfil`, { method: "POST", headers: h, body: JSON.stringify({ jid: destino }), timeoutMs: 40_000 });
      return { foto: r.base64 ? Buffer.from(r.base64, "base64") : null, comercial: r.comercial, verificado: r.verificado, recado: r.recado ?? null };
    },
    salvarContato: (destino, nome) => pedir("contato", { jid: destino, nome }),
    pedirAntigas: (ref) => pedir("antigas", ref),
    enviarAudio: (destino, audio, mime, o) => mandar("enviar-audio", { jid: destino, base64: audio.toString("base64"), mimetype: mime, ...extras(o) }, 90_000),
    enviarMidia: (destino, a, o) => mandar("enviar-midia", { jid: destino, tipo: a.tipo, base64: a.dados.toString("base64"), mimetype: a.mime, nome: a.nome, legenda: a.legenda, ...extras(o) }, 180_000),
    reagir: (destino, ref, emoji) => pedir("reagir", { jid: destino, ...ref, emoji }),
    editar: (destino, ref, texto) => pedir("editar", { jid: destino, ...ref, texto }),
    apagar: (destino, ref) => pedir("apagar", { jid: destino, ...ref }),
    marcarLidas: (destino, ids) => pedir("lidas", { jid: destino, ids }),
    acompanhar: (destino) => pedir("acompanhar", { jid: destino }),
    digitar: async (destino, oque) => { await pedir("digitar", { jid: destino, oque }); return 8000; },
    bloquear: (destino, bloquear) => pedir("bloquear", { jid: destino, bloquear }),
    recusarLigacao: (l) => pedir("recusar-ligacao", l),
  };
}
