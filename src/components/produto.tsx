"use client";

import { dinheiroNoCampo, regiao, tr } from "@/lib/i18n";
import { ImagePlus, X } from "lucide-react";
import { useState } from "react";

import { CampoMoeda } from "@/components/regiao";
import { Campo } from "@/components/ui";
import { TIPOS_OFERTA, type TipoOferta } from "@/lib/oferta";

export type ProdutoForm = { nome: string; tipo: string; descricao: string; publico: string; preco: string; moeda?: string; mensal: boolean; ramos: string; semSite: boolean; link: string; foto: string; modeloId: string; estoque: string; posVenda: string };
const VAZIO: ProdutoForm = { nome: "", tipo: "produto", descricao: "", publico: "", preco: "", mensal: false, ramos: "", semSite: false, link: "", foto: "", modeloId: "", estoque: "", posVenda: "" };

/** Reduz a foto no navegador: ela vai dentro da página, então abre em qualquer lugar. */
async function reduzir(arquivo: File): Promise<string> {
  const img = await createImageBitmap(arquivo);
  const e = Math.min(1, 1200 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * e);
  c.height = Math.round(img.height * e);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  for (const q of [0.82, 0.68, 0.5]) {
    const u = c.toDataURL("image/jpeg", q);
    if (u.length < 850_000) return u;
  }
  throw new Error("grande");
}

export function CamposProduto({ p = VAZIO, modelos, meuWhatsapp }: { p?: ProdutoForm; modelos: { id: string; nome: string }[]; meuWhatsapp: string }) {
  const [tipo, setTipo] = useState(p.tipo as TipoOferta);
  const [foto, setFoto] = useState(p.foto);
  const [erro, setErro] = useState("");
  const [semSite, setSemSite] = useState(p.semSite);
  const t = TIPOS_OFERTA.find((x) => x.id === tipo);
  return (
    <>
      <fieldset className="pd-tipos">
        <legend className="sr-only">{tr("Tipo")}</legend>
        {TIPOS_OFERTA.map((x) => (
          <label key={x.id}>
            <input type="radio" name="tipo" value={x.id} checked={tipo === x.id} onChange={() => { setTipo(x.id); if (!p.nome) setSemSite(x.id === "site"); }} />
            {x.nome}
          </label>
        ))}
      </fieldset>
      <div className="pd-foto">
        <input type="hidden" name="foto" value={foto} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {foto && <img src={foto} alt="" />}
        <label>
          <ImagePlus size={18} aria-hidden /> {foto ? tr("Trocar foto") : tr("Foto")}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={async (e) => {
              const a = e.target.files?.[0];
              e.target.value = "";
              if (!a) return;
              setErro("");
              await reduzir(a).then(setFoto).catch(() => setErro(tr("Não consegui abrir essa foto.")));
            }}
          />
        </label>
        {foto && (
          <button type="button" onClick={() => setFoto("")} aria-label={tr("Tirar foto")}>
            <X size={16} />
          </button>
        )}
      </div>
      {erro && <p role="alert" className="text-[14px] text-erro">{erro}</p>}
      <Campo rotulo={tr("Nome")}>
        <input name="nome" required maxLength={120} defaultValue={p.nome} className="campo" />
      </Campo>
      <Campo rotulo={tr("O que é e o que está incluso")} dica={tr("Aparece na página do cliente e é o que a IA sabe dizer.")}>
        <textarea name="descricao" rows={4} maxLength={1500} defaultValue={p.descricao} className="campo" placeholder={t?.exemplo} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo={tr("Preço")}>
          <input name="preco" inputMode="decimal" defaultValue={p.preco} className="campo num" placeholder={tr("A combinar")} />
        </Campo>
        <Campo rotulo={tr("Moeda")}>
          <CampoMoeda valor={p.moeda} />
        </Campo>
        {tipo === "produto" ? (
          <Campo rotulo={tr("Estoque")}>
            <input name="estoque" type="number" min={0} defaultValue={p.estoque} className="campo num" placeholder={tr("Não controlar")} />
          </Campo>
        ) : (
          <label className="pd-marca">
            <input type="checkbox" name="mensal" defaultChecked={p.mensal} />{" "}{tr("Por mês")}
          </label>
        )}
      </div>
      <Campo rotulo={tr("Quem compra: ramos, um por linha")} dica={tr("Viram sugestão no Rastro e no Piloto.")}>
        <textarea name="ramos" rows={3} maxLength={800} defaultValue={p.ramos} className="campo" placeholder={tr("restaurante\npadaria")} />
      </Campo>
      <label className="pd-marca">
        <input type="checkbox" name="semSite" checked={semSite} onChange={(e) => setSemSite(e.target.checked)} />{" "}{tr("Só interessa quem não tem site")}
      </label>
      <details className="pd-mais">
        <summary>{tr("Página, WhatsApp e depois da venda")}</summary>
        <Campo rotulo={tr("Página que o cliente recebe")}>
          <select name="modeloId" defaultValue={p.modeloId} className="campo">
            <option value="">{tipo === "site" ? tr("Um site montado para cada negócio") : tr("Vitrine com este produto")}</option>
            {modelos.map((m) => (
              <option key={m.id} value={m.id}>
                {tr(m.nome)}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo={tr("WhatsApp que recebe o pedido")}>
          <input name="meuWhatsapp" inputMode="tel" defaultValue={meuWhatsapp} className="campo num" placeholder={tr("Com o código do país, se for de fora")} />
        </Campo>
        <Campo rotulo={tr("Link seu, se já tiver")}>
          <input name="link" type="url" maxLength={400} defaultValue={p.link} className="campo" placeholder="https://" />
        </Campo>
        <Campo rotulo={tr("Para quem é")}>
          <input name="publico" maxLength={400} defaultValue={p.publico} className="campo" />
        </Campo>
        <Campo rotulo={tr("Mensagem quando pagar")} dica={tipo === "digital" ? tr("Ponha aqui o link de acesso. {nome} e {produto} são trocados.") : tr("{nome} e {produto} são trocados. Vazio não manda nada.")}>
          <textarea name="posVenda" rows={3} maxLength={1500} defaultValue={p.posVenda} className="campo" />
        </Campo>
      </details>
    </>
  );
}

/** Cobrança: escolher o produto já preenche o que e quanto. */
export function CamposCobranca({ produtos, inicial = "" }: { produtos: { id: string; nome: string; preco: string; moeda: string }[]; inicial?: string }) {
  const [id, setId] = useState(produtos.some((p) => p.id === inicial) ? inicial : "");
  const de = (x: string) => produtos.find((p) => p.id === x);
  const [titulo, setTitulo] = useState(de(id)?.nome ?? "");
  const [valor, setValor] = useState(de(id)?.preco ?? "");
  const [moeda, setMoeda] = useState(de(id)?.moeda ?? regiao().moeda);
  return (
    <>
      {produtos.length > 0 && (
        <Campo rotulo={tr("Produto")}>
          <select
            name="produtoId"
            value={id}
            className="campo"
            onChange={(e) => {
              const p = de(e.target.value);
              setId(e.target.value);
              if (p) {
                setTitulo(p.nome);
                setValor(p.preco);
                setMoeda(p.moeda);
              }
            }}
          >
            <option value="">{tr("Cobrança avulsa")}</option>
            {produtos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </Campo>
      )}
      <Campo rotulo={tr("O que está cobrando")}>
        <input name="titulo" className="campo" value={titulo} onChange={(e) => setTitulo(e.target.value)} required />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo={tr("Valor")}>
          <input name="valor" className="campo num" inputMode="decimal" placeholder={dinheiroNoCampo(0)} value={valor} onChange={(e) => setValor(e.target.value)} required />
        </Campo>
        <Campo rotulo={tr("Moeda")}>
          <CampoMoeda valor={moeda} aoMudar={setMoeda} />
        </Campo>
        <Campo rotulo={tr("Vale por (dias)")}>
          <input name="validade" type="number" min={1} max={90} defaultValue={7} className="campo num" />
        </Campo>
      </div>
    </>
  );
}
