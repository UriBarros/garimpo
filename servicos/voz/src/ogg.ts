/**
 * Ogg/Opus sem dependência: é o formato da nota de voz do WhatsApp.
 *
 *   montarOgg(pacotes, canais, preSkip)  pacotes Opus → arquivo .ogg
 *
 * O Chrome grava em WebM; o Firefox já grava em Ogg. O som (Opus) é o mesmo,
 * só muda a caixa. Por isso dá para trocar a caixa aqui, sem ffmpeg.
 * Este arquivo é copiado em servicos/voz/src/ogg.ts (mantenha os dois iguais).
 */

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();

function crc(b: Uint8Array) {
  let c = 0;
  for (let i = 0; i < b.length; i++) c = ((c << 8) ^ TABELA_CRC[((c >>> 24) & 0xff) ^ b[i]]) >>> 0;
  return c >>> 0;
}

function pagina(dados: Uint8Array, granulo: bigint, serie: number, seq: number, tipo: number) {
  const segs: number[] = [];
  let resto = dados.length;
  while (resto >= 255) {
    segs.push(255);
    resto -= 255;
  }
  segs.push(resto);
  const cab = new Uint8Array(27 + segs.length);
  const v = new DataView(cab.buffer);
  cab.set([0x4f, 0x67, 0x67, 0x53], 0); // OggS
  cab[4] = 0;
  cab[5] = tipo;
  v.setBigUint64(6, granulo, true);
  v.setUint32(14, serie, true);
  v.setUint32(18, seq, true);
  cab[26] = segs.length;
  cab.set(segs, 27);
  const p = new Uint8Array(cab.length + dados.length);
  p.set(cab, 0);
  p.set(dados, cab.length);
  new DataView(p.buffer).setUint32(22, crc(p), true);
  return p;
}

/** Amostras (a 48 kHz) de um pacote Opus, pelo byte TOC. */
export function amostrasDoPacote(p: Uint8Array) {
  if (!p.length) return 0;
  const cfg = p[0] >> 3;
  const ms = cfg < 12 ? [10, 20, 40, 60][cfg % 4] : cfg < 16 ? [10, 20][cfg % 2] : [2.5, 5, 10, 20][cfg % 4];
  const c = p[0] & 3;
  const quadros = c === 0 ? 1 : c === 3 ? (p[1] ?? 0) & 0x3f : 2;
  return Math.round(ms * 48) * quadros;
}

const texto = (s: string) => new TextEncoder().encode(s);

export function cabecalhoOpus(canais: number, preSkip: number, taxaOriginal = 48000) {
  const h = new Uint8Array(19);
  const v = new DataView(h.buffer);
  h.set(texto("OpusHead"), 0);
  h[8] = 1;
  h[9] = canais;
  v.setUint16(10, preSkip, true);
  v.setUint32(12, taxaOriginal, true);
  v.setInt16(16, 0, true);
  h[18] = 0;
  return h;
}

export function montarOgg(pacotes: Uint8Array[], opts: { canais?: number; preSkip?: number; cabecalho?: Uint8Array } = {}): Uint8Array {
  const serie = Math.floor(Math.random() * 0xffffffff) >>> 0;
  const cab = opts.cabecalho ?? cabecalhoOpus(opts.canais ?? 1, opts.preSkip ?? 312);
  const vendor = texto("garimpo");
  const tags = new Uint8Array(8 + 4 + vendor.length + 4);
  tags.set(texto("OpusTags"), 0);
  new DataView(tags.buffer).setUint32(8, vendor.length, true);
  tags.set(vendor, 12);
  const paginas: Uint8Array[] = [pagina(cab, 0n, serie, 0, 0x02), pagina(tags, 0n, serie, 1, 0)];
  let granulo = 0n;
  pacotes.forEach((p, i) => {
    granulo += BigInt(amostrasDoPacote(p));
    paginas.push(pagina(p, granulo, serie, i + 2, i === pacotes.length - 1 ? 0x04 : 0));
  });
  const total = paginas.reduce((n, p) => n + p.length, 0);
  const saida = new Uint8Array(total);
  let pos = 0;
  for (const p of paginas) {
    saida.set(p, pos);
    pos += p.length;
  }
  return saida;
}
