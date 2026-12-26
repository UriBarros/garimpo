import "server-only";

import { fusoDoPais, idiomaDoPais, linguaDoPais, paisAtual } from "@/lib/i18n";
import { paisDoNumero } from "@/lib/telefone";

/** De onde é o cliente: o país gravado, o do telefone ou, sem nada disso, onde você está procurando. */
type Cliente = { pais?: string | null; whatsapp?: string | null } | null | undefined;
export const paisDoCliente = (n: Cliente) => n?.pais ?? paisDoNumero(n?.whatsapp) ?? paisAtual();
/** O horário de envio vale no relógio de quem recebe. */
export const fusoDoCliente = (n: Cliente) => fusoDoPais(paisDoCliente(n));
/** Páginas e textos prontos: o idioma do Garimpo mais perto da língua dele. */
export const idiomaDoCliente = (n: Cliente) => idiomaDoPais(paisDoCliente(n));
/** Para a IA, que escreve em qualquer língua. */
export const linguaDoCliente = (n: Cliente) => linguaDoPais(paisDoCliente(n));
