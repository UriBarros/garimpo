"use client";

import { tr } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { createContext, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

/** Gaveta/expansível em volta: o formulário fecha ela quando salva. */
export const Fechavel = createContext<(() => void) | null>(null);

export type Resultado = { ok: boolean; mensagem?: string; ir?: string; dados?: Record<string, unknown> } | null;

/** Rede caiu no meio da ação (Garimpo reiniciando, sem internet): avisa em vez de derrubar a tela. */
export async function tentar(acao: Promise<Resultado>): Promise<Resultado> {
  try {
    return await acao;
  } catch (e) {
    // fetch sem resposta é TypeError; o resto (redirecionamento do Next, por exemplo) segue o caminho dele.
    if (e instanceof TypeError) return { ok: false, mensagem: tr("O Garimpo não respondeu. Confira se deu certo antes de repetir.") };
    throw e;
  }
}

/** Botão de envio que mostra "aguarde" enquanto a ação roda. */
export function Enviar({ children, className = "btn btn-acao", pendente = tr("Aguarde…"), name, value }: { children: ReactNode; className?: string; pendente?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value} aria-busy={pending}>
      {pending ? pendente : children}
    </button>
  );
}

/**
 * Formulário ligado a uma server action que devolve { ok, mensagem, ir }.
 * Mostra a mensagem embaixo e navega quando a ação manda.
 */
export function Form({
  acao,
  children,
  className = "",
  limparAoSalvar = false,
  fecharAoSalvar = false,
  depois,
}: {
  fecharAoSalvar?: boolean;
  acao: (antes: Resultado, f: FormData) => Promise<Resultado>;
  children: ReactNode;
  className?: string;
  limparAoSalvar?: boolean;
  depois?: (r: Resultado) => void;
}) {
  const deuErro = useRef(false);
  const [estado, despachar] = useActionState(async (antes: Resultado, f: FormData) => {
    const r = await tentar(acao(antes, f));
    deuErro.current = !!r && !r.ok;
    return r;
  }, null);
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  // O React limpa o formulário depois de todo envio. Deu erro: o que a pessoa escreveu fica.
  useEffect(() => {
    const form = ref.current;
    const segurar = (e: Event) => deuErro.current && e.preventDefault();
    form?.addEventListener("reset", segurar);
    return () => form?.removeEventListener("reset", segurar);
  }, []);
  const fechar = useContext(Fechavel);
  useEffect(() => {
    if (!estado) return;
    if (estado.ok && limparAoSalvar) ref.current?.reset();
    if (estado.ok && fecharAoSalvar && fechar) fechar();
    if (estado.ir) router.push(estado.ir);
    else if (estado.ok) router.refresh();
    depois?.(estado);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);
  return (
    <form ref={ref} action={despachar} className={className}>
      {children}
      {estado?.mensagem && (
        <p role={estado.ok ? "status" : "alert"} className={`entra mt-3 text-[14px] ${estado.ok ? "text-ok" : "text-erro"}`}>
          {estado.mensagem}
        </p>
      )}
    </form>
  );
}

/** Em http sem localhost o navegador não libera a área de transferência: usa o jeito antigo. */
export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const a = document.createElement("textarea");
    a.value = texto;
    a.style.cssText = "position:fixed;opacity:0";
    document.body.append(a);
    a.select();
    const deu = document.execCommand("copy");
    a.remove();
    return deu;
  }
}

export function Copiar({ texto, rotulo = tr("Copiar"), className = "btn btn-linha btn-sm" }: { texto: string; rotulo?: string; className?: string }) {
  const [feito, setFeito] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        if (!(await copiar(texto))) return;
        setFeito(true);
        setTimeout(() => setFeito(false), 1600);
      }}
    >
      {feito ? tr("Copiado") : rotulo}
    </button>
  );
}

/** Recarrega a página a cada N segundos enquanto estiver visível (QR, conversas). */
export function Atualizar({ segundos = 5 }: { segundos?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, segundos * 1000);
    return () => clearInterval(t);
  }, [router, segundos]);
  return null;
}

/** Botão que confirma antes (sem window.confirm): primeiro clique arma, segundo executa. */
export function Confirmar({ children, className = "btn btn-perigo btn-sm", texto = tr("Clique de novo para confirmar") }: { children: ReactNode; className?: string; texto?: string }) {
  const [armado, setArmado] = useState(false);
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!armado) return;
    const t = setTimeout(() => setArmado(false), 3000);
    return () => clearTimeout(t);
  }, [armado]);
  return (
    <button
      type={armado ? "submit" : "button"}
      className={className}
      disabled={pending}
      onClick={(e) => {
        if (!armado) {
          e.preventDefault();
          setArmado(true);
        }
      }}
    >
      {armado ? texto : children}
    </button>
  );
}
