import { tr } from "@/lib/i18n";
import { erro, rota } from "@/lib/api";
import { lerMidia } from "@/lib/midia";

export const dynamic = "force-dynamic";

/** Áudio, foto, vídeo ou documento das conversas. Login do painel ou Authorization: Bearer gar_… */
export const GET = rota<{ arquivo: string }>(async (req, _q, { arquivo }) => {
  const m = await lerMidia(arquivo);
  if (!m) return erro(404, "nao_encontrado", tr("Arquivo não existe (ou foi apagado do disco)."));
  const total = m.dados.length;
  const faixa = req.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  // Tipo desconhecido (documento qualquer) só baixa: nada que um cliente mandou abre como página aqui.
  const base: Record<string, string> = { "x-content-type-options": "nosniff", ...(m.mime === "application/pdf" ? {} : { "content-security-policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; media-src 'self'; img-src 'self'" }), ...(m.mime === "application/octet-stream" ? { "content-disposition": `attachment; filename="${arquivo}"` } : {}), "content-type": m.mime, "accept-ranges": "bytes", "cache-control": "private, max-age=86400" };
  if (faixa && (faixa[1] || faixa[2])) {
    // "bytes=-500" são os 500 finais.
    const ini = faixa[1] ? Number(faixa[1]) : Math.max(0, total - Number(faixa[2]));
    const fim = faixa[1] && faixa[2] ? Math.min(Number(faixa[2]), total - 1) : total - 1;
    if (ini > fim) return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}` } });
    return new Response(new Uint8Array(m.dados.subarray(ini, fim + 1)), { status: 206, headers: { ...base, "content-range": `bytes ${ini}-${fim}/${total}`, "content-length": String(fim - ini + 1) } });
  }
  return new Response(new Uint8Array(m.dados), { headers: { ...base, "content-length": String(total) } });
});
