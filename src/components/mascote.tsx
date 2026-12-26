"use client";

import { validateAvatar, type AvatarDefinition } from "open-bot-avatar";
import { mountAvatar, type MountedAvatar } from "open-bot-avatar/dom";
import { useEffect, useRef } from "react";

import definicao from "@/lib/mascote.json";

/**
 * O mascote do Garimpo: uma bateia de ouro com olhos, feita com o Open Bot
 * Avatar (github.com/DominikScholz/open-bot-avatar). Fica parada (uma imagem) e
 * ganha vida com o mouse em cima; `vivo` é só para quando o sistema está trabalhando,
 * porque ela viva redesenha a cada quadro.
 */

const validada = validateAvatar(definicao);
const BATEIA = (validada.ok ? validada.value : definicao) as AvatarDefinition;
export const OURO = "#e9b43c";

export type EstadoMascote = "idle" | "thinking" | "working" | "waiting" | "blocked" | "done";

export function Mascote({
  tamanho = 48,
  estado = "idle",
  humor = "neutral",
  seguir = true,
  ladrilho = false,
  vivo = false,
  className = "",
}: {
  tamanho?: number;
  estado?: EstadoMascote;
  humor?: "neutral" | "happy";
  seguir?: boolean;
  /** Dentro do quadrado grafite, como na logo. */
  ladrilho?: boolean;
  /** Animada o tempo todo, e não só com o mouse em cima. */
  vivo?: boolean;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const avatar = useRef<MountedAvatar | null>(null);

  useEffect(() => {
    if (!host.current) return;
    avatar.current = mountAvatar(host.current, { definition: BATEIA, color: OURO, eyeColor: "#151515", followPointer: seguir, state: estado, mood: humor, depth: 7, label: "", still: !vivo });
    return () => {
      avatar.current?.destroy();
      avatar.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    avatar.current?.update({ state: estado, mood: humor, followPointer: seguir });
  }, [estado, humor, seguir]);

  const acordar = (sim: boolean) => !vivo && avatar.current?.update({ still: !sim });
  const mouse = { onPointerEnter: () => acordar(true), onPointerLeave: () => acordar(false) };
  const miolo = <div ref={host} style={{ width: ladrilho ? tamanho * 0.86 : tamanho, aspectRatio: "1" }} aria-hidden />;
  if (!ladrilho) return <span {...mouse} className={`inline-grid shrink-0 place-items-center ${className}`}>{miolo}</span>;
  return (
    <span
      {...mouse}
      className={`inline-grid shrink-0 place-items-center bg-[linear-gradient(135deg,#2b313b,#0f1217)] ${className}`}
      style={{ width: tamanho, height: tamanho, borderRadius: tamanho * 0.26 }}
    >
      {miolo}
    </span>
  );
}
