import NICHOS from "@/lib/nichos.json";
import { dadosDoPais, type Pais } from "@/lib/i18n";

/** O que se digita no Maps para cada tipo de negócio, na língua de cada país. As chaves são as de icones-negocio.ts. */
type Termos = Record<string, string>;
const TABELA = NICHOS as Record<string, Termos>;
export const TIPOS_DE_NICHO = Object.keys(TABELA);

const lingua = (pais: Pais) => dadosDoPais(pais).lingua.split("-")[0];
const igual = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[\s-]+/g, " ").trim();

export const termoDoTipo = (tipo: string, pais: Pais): string | null => TABELA[tipo]?.[lingua(pais)] ?? TABELA[tipo]?.en ?? null;

let indice: Map<string, string> | null = null;
/** De qual tipo é um termo digitado em qualquer uma das línguas da tabela. */
export function tipoDoTermo(termo: string): string | null {
  if (!indice) {
    indice = new Map();
    for (const [tipo, t] of Object.entries(TABELA)) for (const v of Object.values(t)) if (!indice.has(igual(v))) indice.set(igual(v), tipo);
  }
  return indice.get(igual(termo)) ?? null;
}

/** O Maps devolve a categoria na língua do país. O português está nas regras de cada tela; aqui, inglês, espanhol e o que é parecido em outras. */
const DE_FORA: [tipo: string, re: RegExp][] = [
  ["odonto", /dent(al|ist|aire|ure)|zahn|orthodon/],
  ["farmacia", /pharmac|drug ?store|drogueri|apothek/],
  ["pet", /veterinar|animal (hospital|clinic)|mascota|dog (groom|train|walk)|groomer|tier(arzt|handlung)|toelettatura/],
  ["barbearia", /barber|barbier/],
  ["estetica", /aesthetic|esthetic|estetic|med(ical)? spa|skin care|kosmetik/],
  ["beleza", /beauty|hair|nail|peluquer|salon de belleza|unas|friseur|coiffeur|parrucch|massage|tattoo|tatuaje/],
  ["nutricao", /nutrition|dietiti|nutricionista|dietist/],
  ["academia", /\bgym|gimnasio|fitness|martial art|artes marciales|yoga|pilates|palestra|salle de sport/],
  ["saude", /clinic|medical|medico|doctor|physician|physio|fisioterap|chiropract|psycholog|psicolog|hospital|health|salud|arzt|praxis|medecin/],
  ["advocacia", /\blaw\b|lawyer|attorney|legal|abogad|rechtsanwalt|avocat|avvocat|notar/],
  ["contabilidade", /account(ant|ing)|bookkeep|tax (prep|consult)|contador|contable|steuerberat|comptable|commercialista/],
  ["imobiliaria", /real estate|realtor|property manage|inmobiliari|immobili|agence immo/],
  ["pizzaria", /pizz/],
  ["lanchonete", /burger|fast food|sandwich|hot dog|hamburgues|comida rapida|taquer|imbiss/],
  ["cafe", /coffee|\bcafe|cafeteria|espresso/],
  ["padaria", /baker|pastr|\bcakes?\b|panader|pasteler|reposteri|backerei|konditor|boulanger|patisser|panific|panetter/],
  ["sorvete", /ice cream|helader|gelat|eisdiele|frozen yogurt/],
  ["restaurante", /restauran|ristorant|steak|barbecue|\bbbq\b|diner|bistro|trattoria|cocina|comedor|sushi|catering food/],
  ["bar", /\bbar\b|\bpub\b|brewer|cervecer|cocktail|night ?club/],
  ["lavajato", /car wash|auto detail|lavado de (autos|coches)|autowasch/],
  ["auto", /auto (repair|body|parts|service)|car (repair|dealer|service)|mechanic|tire|\btyre|taller|mecanic|repuestos|autowerkstatt|garage/],
  ["mercado", /grocer|supermark|supermercado|convenience store|butcher|carnicer|fruter|bodega|abarrotes|lebensmittel|epicerie/],
  ["hotel", /hotel|hostel|hostal|motel|guest ?house|lodging|bed & breakfast|inn\b|posada|pension\b/],
  ["joias", /jewel|joyer|watch (store|repair)|relojer|juwelier|bijout|gioieller/],
  ["otica", /optic|optomet|eyewear|optik/],
  ["moda", /cloth|apparel|fashion|shoe|boutique|tailor|ropa|zapat|calzado|bekleidung|sastrer/],
  ["flores", /flor(ist|er)|flower|landscap|garden|jardiner|blumen|fleurist/],
  ["creche", /pre ?school|kindergarten|day ?care|child care|guarderia|jardin infantil|toy store|jugueter/],
  ["escola", /school|academy|tutor|university|college|driving|escuela|colegio|cursos|autoescuela|schule/],
  ["foto", /photo|fotograf|videograph/],
  ["grafica", /print(ing)? (shop|service)|\bsigns?\b|imprenta|druckerei|imprimer|tipografia/],
  ["eletronicos", /phone|computer|electronics|celulares|informatic|handy|electronica/],
  ["moveis", /furniture|mattress|interior design|home goods|muebl|colchon|mobel/],
  ["eventos", /event|party|wedding|cater|banquet|fiesta|boda|salon de fiestas/],
  ["construcao", /construct|contractor|plumb|electrician|roof|paint|carpent|cabinet|hvac|remodel|handyman|building|hardware|glass|architect|construcc|plomer|fontaner|electricista|pintor|carpinter|ferreter|albanil|arquitect|klempner|elektriker|schreiner|plombier/],
  ["posto", /gas station|petrol|gasoliner|tankstelle/],
  ["igreja", /church|chapel|iglesia|kirche|eglise|chiesa/],
  ["transporte", /transport|moving company|mudanza|trucking|courier|logisti|spedition/],
  ["escritorio", /consult|agency|agencia|marketing|insurance|seguros|office|versicherung/],
];
/** O tipo de uma categoria escrita em outra língua. */
export function tipoDeFora(texto: string): string | null {
  const t = igual(texto);
  return tipoDoTermo(texto) ?? DE_FORA.find(([, re]) => re.test(t))?.[0] ?? null;
}

/** "padaria" procurando na Alemanha vira "Bäckerei". Termo que não está na tabela segue como foi digitado. */
export function termoNoPais(termo: string, pais: Pais): string {
  const tipo = tipoDoTermo(termo);
  // Já está na língua de lá (pode ter mais de um jeito de dizer): não mexe.
  if (!tipo || igual(TABELA[tipo][lingua(pais)] ?? "") === igual(termo)) return termo;
  return termoDoTipo(tipo, pais) ?? termo;
}
