import { z } from "zod";

export const CAMPOS_PRODUTO = {
  nome: z.string().trim().min(2).max(120),
  tipo: z.enum(["produto", "digital", "servico", "sistema", "site", "marketing", "social", "outro"]),
  descricao: z.string().trim().max(1500),
  publico: z.string().trim().max(400),
  preco: z.number().int().min(100).nullable(),
  mensal: z.boolean(),
  ramos: z.array(z.string().trim().min(2).max(80)).max(20).transform((r) => r.join("\n")),
  semSite: z.boolean(),
  link: z.string().url().regex(/^https?:\/\//).max(400).nullable(),
  estoque: z.number().int().min(0).nullable(),
  posVenda: z.string().trim().max(1500),
  ativo: z.boolean(),
};
