import { escutar, type AoVivo } from "@/lib/ao-vivo";
import { ligacoesTocando } from "@/lib/ligacoes";
import { presencasAgora } from "@/lib/presenca";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** Avisos para o painel aberto (Server-Sent Events). Não leva conteúdo de mensagem: a tela busca o dela. */
export async function GET(req: Request) {
  if (!(await usuarioAtual())) return new Response(null, { status: 401 });
  const tocando = await ligacoesTocando();
  const texto = new TextEncoder();
  const fluxo = new ReadableStream<Uint8Array>({
    start(c) {
      let aberto = true;
      const fechar = () => {
        if (!aberto) return;
        aberto = false;
        clearInterval(pulso);
        parar();
        try { c.close(); } catch { /* o navegador já fechou */ }
      };
      const mandar = (s: string) => {
        if (!aberto) return;
        try { c.enqueue(texto.encode(s)); } catch { fechar(); }
      };
      const passar = (a: AoVivo) => (a.tipo === "fim" ? fechar() : mandar(`data: ${JSON.stringify(a)}\n\n`));
      const pulso = setInterval(() => mandar(": oi\n\n"), 25_000);
      const parar = escutar(passar);
      req.signal.addEventListener("abort", fechar);
      mandar("retry: 3000\n\n");
      for (const ligacao of tocando) passar({ tipo: "ligacao", ligacao });
      const { deles, ia } = presencasAgora();
      for (const p of deles) passar({ tipo: "presenca", ...p });
      for (const x of ia) passar({ tipo: "ia", ...x });
    },
  });
  return new Response(fluxo, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" } });
}
