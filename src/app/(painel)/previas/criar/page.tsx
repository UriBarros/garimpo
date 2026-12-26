import { tr } from "@/lib/i18n";
import { notFound } from "next/navigation";

import { salvarModeloMisturado } from "@/acoes/material";
import { CriarModelo } from "@/components/criar-modelo";
import { db } from "@/lib/db";
import { lerReceita, sortear } from "@/lib/mistura";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { get title() { return tr("Criar modelo"); } };

export default async function Criar({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await exigirUsuario();
  const { m } = await searchParams;
  const modelo = m ? await db.modelo.findUnique({ where: { id: m }, select: { id: true, nome: true, receita: true } }) : null;
  const receita = modelo ? lerReceita(modelo.receita) : null;
  if (m && !receita) notFound();
  return <CriarModelo inicial={receita ?? sortear("carro", 23)} nome={modelo?.nome ?? ""} salvar={salvarModeloMisturado.bind(null, modelo?.id ?? null)} />;
}
