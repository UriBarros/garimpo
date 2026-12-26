import { AppWindow, Clapperboard, Download, Gem, Globe, Megaphone, Package, Wrench, type LucideIcon } from "lucide-react";

const ICONES: Record<string, LucideIcon> = { produto: Package, digital: Download, servico: Wrench, sistema: AppWindow, site: Globe, marketing: Megaphone, social: Clapperboard, outro: Gem };

export function IconeTipo({ tipo, tamanho = 46 }: { tipo: string; tamanho?: number }) {
  const I = ICONES[tipo] ?? Gem;
  return <I size={tamanho} strokeWidth={1.4} aria-hidden />;
}
