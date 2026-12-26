import { tipoDeFora } from "@/lib/nichos";
import type { DESENHOS } from "@/lib/mistura-desenhos";

/**
 * Textos por ramo das páginas misturadas. Regra da casa: nada de depoimento,
 * preço, horário, prazo ou número inventado. O que é do negócio vem das
 * {{variáveis}}; o resto são frases que valem para qualquer um do ramo.
 */
export type Ramo = {
  id: string;
  nome: string;
  desenho: keyof typeof DESENHOS;
  acha: RegExp;
  fotos: string[];
  chamadas: string[];
  tituloServicos: string[];
  servicos: [string, string][];
  sobre: string[];
  passos: [string, string][];
  duvidas: [string, string][];
  fechos: string[];
};

const ONDE: [string, string] = ["Onde fica?", "{{#endereco}}{{endereco}}.{{/endereco}} O caminho está no botão do mapa, no fim da página."];
const MARCAR = (o: string): [string, string] => [`Como marco ${o}?`, "Pelo WhatsApp. Toque no botão, diga o que precisa e combine o melhor horário."];
const C = "/modelos/clinica/";
const E = "/modelos/editorial/";
const B = "/modelos/bento/";

export const RAMOS: Ramo[] = [
  {
    id: "dente", nome: "Dentista", desenho: "dente", acha: /dent|odonto|ortodon|sorris/i, fotos: [`${C}06.webp`, `${C}p39192339.webp`],
    chamadas: ["Seu sorriso cuidado com calma, do primeiro exame ao retorno.", "Consulta explicada passo a passo, sem susto na cadeira.", "Para voltar a sorrir sem pensar duas vezes."],
    tituloServicos: ["O que dá para cuidar aqui", "Do básico ao sorriso novo", "Cuidados para cada fase"],
    servicos: [["Limpeza e prevenção", "O cuidado que evita o tratamento maior lá na frente."], ["Restauração", "Para devolver a forma e o conforto de mastigar."], ["Clareamento", "Um tom mais claro, com acompanhamento."], ["Aparelho", "Avaliação para alinhar os dentes e a mordida."], ["Implante e prótese", "Opções para quem perdeu um ou mais dentes."]],
    sobre: ["Antes de qualquer tratamento, você entende o que tem e quais são as opções.", "Cada boca pede um plano. Aqui ele começa ouvindo você."],
    passos: [["Você chama", "Conte o que está sentindo ou o que quer mudar."], ["Avaliação", "Um exame para entender a situação antes de propor qualquer coisa."], ["Seu plano", "Você vê as opções e decide com tranquilidade."]],
    duvidas: [MARCAR("uma avaliação"), ["Estou com dor, e agora?", "Mande uma mensagem contando o que sente. Assim já dá para orientar o próximo passo."], ONDE],
    fechos: ["Vamos cuidar desse sorriso?", "Seu próximo sorriso começa com um oi"],
  },
  {
    id: "saude", nome: "Clínica e saúde", desenho: "saude", acha: /m[eé]dic|cl[ií]nic|fisio|sa[uú]de|psic|terap|hospital|dermat|pediat|cardio|fono|quiro/i, fotos: [`${C}p39192339.webp`, `${C}p19963293.webp`, `${C}06.webp`, `${C}p5407246.webp`, `${C}p5407251.webp`, `${C}p5407237.webp`],
    chamadas: ["Tempo para ouvir, explicar e combinar o próximo passo.", "Cuidado de perto, com cada etapa explicada.", "Saúde sem pressa e sem palavra difícil."],
    tituloServicos: ["Do que cuidamos aqui", "Como podemos ajudar", "Cuidado para cada momento"],
    servicos: [["Primeira consulta", "Uma conversa para entender sua história e o que você sente."], ["Acompanhamento", "Retornos para ver a evolução e ajustar o que for preciso."], ["Prevenção", "Cuidar antes que vire problema."], ["Orientação", "Você sai sabendo o que fazer em casa."]],
    sobre: ["Um bom cuidado começa com uma boa conversa.", "Aqui você é atendido pelo nome e entende cada decisão."],
    passos: [["Você chama", "Uma mensagem basta para tirar dúvidas e ver horários."], ["A gente conversa", "Tempo para ouvir você e entender o que está acontecendo."], ["Próximos passos", "Tudo explicado com clareza antes de você ir embora."]],
    duvidas: [MARCAR("uma consulta"), ["O que levo na primeira vez?", "Exames recentes e a lista de remédios que você usa, se houver."], ONDE],
    fechos: ["Quando precisar, é só chamar", "Cuidar de você começa por aqui"],
  },
  {
    id: "direito", nome: "Advocacia", desenho: "direito", acha: /advog|advoc|jur[ií]d|direito/i, fotos: [`${E}p5669602.webp`, `${E}p37001468.webp`, `${E}07.webp`, `${E}03.webp`, `${E}p5669619.webp`, `${E}08.webp`],
    chamadas: ["Clareza em cada etapa, do primeiro contato à decisão.", "Entenda seus caminhos antes de escolher um.", "Orientação jurídica em palavras que todo mundo entende."],
    tituloServicos: ["Áreas de atuação", "Em que podemos orientar", "Cada caso tem seu caminho"],
    servicos: [["Família", "Divórcio, guarda, pensão e inventário."], ["Trabalho", "Orientação sobre direitos e deveres nas relações de trabalho."], ["Contratos", "Leitura, elaboração e revisão antes da assinatura."], ["Consumidor", "Problemas com compras, serviços, bancos e planos."]],
    sobre: ["Antes do processo vem a conversa. É nela que o caso fica claro.", "Você acompanha cada passo e sabe o porquê de cada um."],
    passos: [["Primeiro contato", "Você resume a situação por mensagem."], ["Conversa", "Uma reunião para entender os fatos e os documentos."], ["Orientação", "Você conhece os caminhos possíveis e decide."]],
    duvidas: [MARCAR("uma conversa"), ["Que documentos preciso?", "Depende do caso. Comece contando o que aconteceu e você recebe a lista certa."], ONDE],
    fechos: ["A conversa começa aqui", "Conte o seu caso"],
  },
  {
    id: "nutricao", nome: "Nutrição", desenho: "comida", acha: /nutri|natural|emagre|bem.?estar/i, fotos: [`${B}p3985872.webp`, `${B}06.webp`, `${B}p236557.webp`, `${B}p14219446.webp`, `${B}01.webp`, `${B}p29286056.webp`],
    chamadas: ["Comida de verdade, na rotina que você tem.", "Um plano que cabe no seu gosto e na sua semana.", "Comer bem sem viver de dieta."],
    tituloServicos: ["Por onde começar", "Um plano para cada rotina", "Como podemos ajudar"],
    servicos: [["Reeducação alimentar", "Mudar a relação com a comida, um passo de cada vez."], ["Nutrição esportiva", "Alimentação pensada para o treino e a recuperação."], ["Gestantes", "Cuidado antes, durante e depois da gravidez."], ["Família", "Refeições que funcionam para todo mundo da casa."]],
    sobre: ["O melhor plano é o que você consegue seguir.", "Sua rotina vem primeiro. O cardápio se adapta a ela."],
    passos: [["Conversa", "Sua rotina, seus horários e o que você gosta de comer."], ["Plano", "Um cardápio montado para a sua semana."], ["Ajustes", "O plano muda junto com a sua rotina."]],
    duvidas: [MARCAR("uma consulta"), ["Vou ter que cortar tudo?", "A ideia é partir do que você já come e ajustar aos poucos."], ONDE],
    fechos: ["Vamos falar da sua rotina?", "Seu próximo prato começa aqui"],
  },
  {
    id: "pet", nome: "Pet", desenho: "pet", acha: /\bpet|veterin|canin|felin|banho e tosa|ra[cç][aã]o/i, fotos: [],
    chamadas: ["Para quem trata bicho como gente da casa.", "Seu melhor amigo em boas mãos.", "Carinho, cuidado e um rabo abanando na saída."],
    tituloServicos: ["Tudo para o seu bicho", "Cuidado do focinho ao rabo", "O que seu amigo encontra aqui"],
    servicos: [["Banho", "Limpo, seco e cheiroso, no ritmo dele."], ["Tosa", "Do corte higiênico ao completo."], ["Saúde", "Orientação para manter vacinas e cuidados em dia."], ["Produtos", "Ração, petiscos e o que faltar em casa."]],
    sobre: ["Cada bicho tem um jeito. A gente aprende o do seu.", "Eles não falam, mas dá para perceber quando estão à vontade."],
    passos: [["Chame", "Conte a raça, o porte e o que ele precisa."], ["Traga", "Recebemos com calma, ainda mais se for a primeira vez."], ["Busque", "Você é avisado quando ele estiver pronto."]],
    duvidas: [MARCAR("um horário"), ["Meu bicho é medroso, tem problema?", "Avise antes. Assim ele é recebido no tempo dele."], ONDE],
    fechos: ["Traz ele pra cá", "Seu amigo merece esse cuidado"],
  },
  {
    id: "carro", nome: "Oficina e auto", desenho: "carro", acha: /oficin|mec[aâ]n|auto|pneu|carro|moto|funil|lava.?(jato|r[aá]pido)|vidro/i, fotos: [],
    chamadas: ["Seu carro resolvido e você sabendo o que foi feito.", "Diagnóstico primeiro, serviço depois.", "Para rodar tranquilo na segunda-feira."],
    tituloServicos: ["O que a gente resolve", "Do barulho estranho à revisão", "Serviços da oficina"],
    servicos: [["Revisão", "Checagem geral antes da viagem ou no tempo certo."], ["Freios e suspensão", "Barulho, vibração ou pedal baixo: melhor olhar logo."], ["Motor", "Diagnóstico para achar a causa, e não só o sintoma."], ["Elétrica", "Bateria, partida, luzes e painel."], ["Óleo e filtros", "A troca que faz o motor durar."]],
    sobre: ["Você entende o problema antes de aprovar o serviço.", "Explicação clara, sem empurrar peça."],
    passos: [["Conte o sintoma", "Mande uma mensagem ou um áudio do barulho."], ["Diagnóstico", "O carro é avaliado e você recebe a explicação."], ["Serviço", "Só começa depois do seu ok."]],
    duvidas: [["Preciso marcar?", "Vale chamar no WhatsApp antes, para você não esperar."], ["Recebo o orçamento antes?", "Peça pelo WhatsApp. O serviço só começa com a sua aprovação."], ONDE],
    fechos: ["Fez barulho? Chama", "Bora resolver esse carro"],
  },
  {
    id: "treino", nome: "Academia", desenho: "treino", acha: /academia|crossfit|pilates|treino|fitness|luta|jiu|yoga|personal/i, fotos: [],
    chamadas: ["O treino que você consegue manter.", "Comece do seu ponto, no seu ritmo.", "Menos desculpa, mais constância."],
    tituloServicos: ["Escolha seu jeito de treinar", "Treino para cada objetivo", "O que tem por aqui"],
    servicos: [["Musculação", "Força e saúde para qualquer idade."], ["Funcional", "Movimento que ajuda no dia a dia."], ["Aulas em grupo", "Companhia para não faltar."], ["Orientação", "Ajuda para montar e ajustar o seu treino."]],
    sobre: ["O melhor treino é o que você repete na semana que vem.", "Ninguém começa pronto. Aqui você começa do jeito que está."],
    passos: [["Chame", "Diga seu objetivo e os horários que tem livres."], ["Conheça", "Venha ver o espaço e tirar suas dúvidas."], ["Comece", "Um treino para o seu momento."]],
    duvidas: [["Nunca treinei, posso começar?", "Pode. Conte isso na primeira conversa para o treino partir do seu nível."], ["Posso conhecer antes?", "Combine uma visita pelo WhatsApp."], ONDE],
    fechos: ["Seu primeiro treino começa com um oi", "Vem treinar com a gente"],
  },
  {
    id: "mesa", nome: "Restaurante e padaria", desenho: "mesa", acha: /restaur|pizz|lanch|padar|confeit|bar\b|caf[eé]|hamb|comida|a[cç]a[ií]|sorvet|doce|churras|marmit/i, fotos: [],
    chamadas: ["Para comer bem e voltar na semana que vem.", "Feito aqui, servido na hora certa.", "O sabor que o bairro já conhece."],
    tituloServicos: ["O que sai da cozinha", "Tem para cada fome", "Peça, sente ou leve"],
    servicos: [["Para comer aqui", "Mesa posta e tempo para aproveitar."], ["Para levar", "Peça antes e só passe para buscar."], ["Encomendas", "Aniversário, reunião ou aquele domingo em família."], ["Novidades", "Pergunte o que saiu hoje."]],
    sobre: ["Receita boa é a que faz a pessoa pedir de novo.", "Cozinha é repetição, cuidado e gente que gosta do que faz."],
    passos: [["Escolha", "Pergunte o que tem hoje."], ["Peça", "Mande seu pedido pelo WhatsApp."], ["Aproveite", "Venha comer ou passe para buscar."]],
    duvidas: [["Como faço um pedido?", "Pelo WhatsApp. Diga o que quer e se vem comer ou buscar."], ["Fazem encomenda?", "Mande a data e a quantidade para confirmar."], ONDE],
    fechos: ["Bateu a fome?", "Seu lugar à mesa está aqui"],
  },
  {
    id: "beleza", nome: "Beleza e estética", desenho: "beleza", acha: /sal[aã]o|cabel|est[eé]tic|beleza|barbe(?![cq])|manicur|unha|sobrancel|maqui|spa\b|massag/i, fotos: [],
    chamadas: ["Um tempo seu, do começo ao fim.", "Saia daqui se reconhecendo no espelho.", "Beleza que combina com a sua rotina."],
    tituloServicos: ["Cuidados para você", "Escolha o seu momento", "O que fazemos aqui"],
    servicos: [["Corte", "Pensado para o seu rosto e para o seu dia a dia."], ["Cor", "Do retoque à mudança, com conversa antes."], ["Tratamentos", "Cuidado para o cabelo e a pele voltarem a responder."], ["Unhas", "Mãos e pés prontos para a semana."], ["Ocasiões", "Para o dia em que tudo precisa estar no lugar."]],
    sobre: ["Primeiro a gente escuta o que você quer. Depois pega a tesoura.", "Bom resultado é o que continua bonito em casa."],
    passos: [["Conte sua ideia", "Mande uma foto do que gostou."], ["Combine o horário", "Escolha o melhor dia para você."], ["Aproveite", "Chegue, relaxe e curta o resultado."]],
    duvidas: [MARCAR("um horário"), ["Não sei o que combina comigo", "Mande uma foto e o que você gostaria de mudar. A conversa começa daí."], ONDE],
    fechos: ["Reserve um tempo para você", "Vamos marcar o seu horário?"],
  },
  {
    id: "obra", nome: "Obra e reforma", desenho: "obra", acha: /constru|reform|marcen|eletric|encan|pintur|pedreir|arquitet|gesso|serralh|m[oó]veis|telhad|jardin|ar.?condicion/i, fotos: [],
    chamadas: ["Da ideia no papel ao serviço entregue.", "Sua casa do jeito que você imaginou.", "Combinado antes, cumprido depois."],
    tituloServicos: ["O que a gente faz", "Do conserto ao projeto inteiro", "Serviços para sua casa ou empresa"],
    servicos: [["Projeto novo", "Medida, desenho e escolha do material."], ["Reforma", "Renovar sem perder o que já é bom."], ["Reparo", "Aquele conserto que ficou para depois."], ["Manutenção", "Cuidar agora para não refazer tudo."]],
    sobre: ["Serviço bem feito começa com uma visita e uma trena.", "O que foi combinado fica escrito, para ninguém ter surpresa."],
    passos: [["Mande a ideia", "Uma foto e a medida aproximada já ajudam."], ["Visita e orçamento", "O serviço é visto de perto antes do valor."], ["Mão na massa", "Você acompanha até a entrega."]],
    duvidas: [["Como peço um orçamento?", "Mande fotos e uma descrição pelo WhatsApp."], ["Atendem em qual região?", "{{#cidade}}Em {{cidade}}. {{/cidade}}Mande seu bairro pelo WhatsApp para confirmar."], ONDE],
    fechos: ["Bora tirar a ideia do papel?", "Conte o que você quer fazer"],
  },
  {
    id: "escola", nome: "Escola e cursos", desenho: "escola", acha: /escola|curso|col[eé]gio|idioma|ingl[eê]s|aula|m[uú]sica|creche|ensino/i, fotos: [`${E}03.webp`, `${E}07.webp`, `${E}02.webp`],
    chamadas: ["Aprender fica mais leve com gente por perto.", "O próximo passo do seu aprendizado.", "Um lugar para perguntar sem vergonha."],
    tituloServicos: ["Caminhos para aprender", "Encontre sua turma", "O que você pode estudar"],
    servicos: [["Para começar", "Turmas para quem parte do zero."], ["Para avançar", "Conteúdo para quem já sabe um pouco."], ["Acompanhamento", "Ajuda onde você trava."], ["Prática", "Aprender fazendo, desde o início."]],
    sobre: ["Ninguém aprende igual. Por isso a conversa vem antes da matrícula.", "Errar faz parte da aula."],
    passos: [["Conte seu objetivo", "O que você quer aprender e por quê."], ["Conheça", "Veja como funciona antes de decidir."], ["Comece", "Entre na turma certa para o seu momento."]],
    duvidas: [["Como faço a matrícula?", "Chame no WhatsApp e diga qual curso interessa."], ["Não sei meu nível", "Sem problema. Uma conversa ajuda a descobrir por onde começar."], ONDE],
    fechos: ["Vamos começar?", "Sua próxima aula está aqui"],
  },
  {
    id: "geral", nome: "Outro negócio", desenho: "loja", acha: /./, fotos: [],
    chamadas: ["Atendimento de perto, de quem é daqui.", "Diga o que precisa e a gente resolve junto.", "Bom serviço e conversa direta."],
    tituloServicos: ["Como podemos ajudar", "O que você encontra aqui", "Feito para você"],
    servicos: [["Atendimento", "Você fala com gente e recebe uma resposta clara."], ["Orientação", "Ajuda para escolher o que faz sentido para você."], ["Sob medida", "Cada pedido é visto com atenção."], ["Pós-atendimento", "Ficou alguma dúvida? É só chamar."]],
    sobre: ["Negócio de bairro se faz com conversa e palavra cumprida.", "A gente gosta de resolver e de ver o cliente voltar."],
    passos: [["Chame", "Diga o que você procura."], ["Combine", "Tire as dúvidas e acerte os detalhes."], ["Pronto", "Resolvido, do jeito combinado."]],
    duvidas: [["Como falo com vocês?", "Pelo WhatsApp, no botão desta página."], ["Atendem com hora marcada?", "Mande uma mensagem para confirmar o melhor horário."], ONDE],
    fechos: ["Vamos conversar?", "É só chamar"],
  },
];

export const ramoPorId = (id: string) => RAMOS.find((r) => r.id === id) ?? RAMOS.at(-1)!;
/** Categoria em outra língua: o tipo do nicho diz o ramo da página. */
const RAMO_DO_TIPO: Record<string, string> = {
  odonto: "dente", farmacia: "saude", saude: "saude", barbearia: "beleza", beleza: "beleza", estetica: "beleza", nutricao: "nutricao", pet: "pet", academia: "treino", pizzaria: "mesa", lanchonete: "mesa", cafe: "mesa", padaria: "mesa",
  sorvete: "mesa", bar: "mesa", restaurante: "mesa", lavajato: "carro", auto: "carro", construcao: "obra", moveis: "obra", creche: "escola", escola: "escola", advocacia: "direito",
};
/** O ramo que combina com a categoria do Google (ou com o nome, quando não veio categoria). */
export const ramoDe = (...textos: (string | null | undefined)[]) => {
  // "Clínica veterinária" é pet e "autoescola" é escola: o ramo mais específico vem antes.
  const ordem = ["dente", "pet", "beleza", "escola", "treino", "nutricao", "direito", "saude", "carro", "mesa", "obra"].map(ramoPorId);
  for (const t of textos) {
    const r = t && (ordem.find((x) => x.acha.test(t)) ?? ordem.find((x) => x.id === RAMO_DO_TIPO[tipoDeFora(t) ?? ""]));
    if (r) return r;
  }
  return RAMOS.at(-1)!;
};

/** Negócio inventado de cada ramo, só para mostrar o modelo no painel. Nunca vai para cliente. */
export const EXEMPLOS_RAMO: Record<string, [string, string]> = {
  dente: ["Sorriso Bom", "Dentista"], saude: ["Clínica Bem Viver", "Clínica médica"], direito: ["Prado Advocacia", "Escritório de advocacia"], nutricao: ["Camila Nunes", "Nutricionista"],
  pet: ["Pet Mania", "Pet shop"], carro: ["Oficina do Zé", "Oficina mecânica"], treino: ["Academia Força", "Academia"], mesa: ["Padaria Pão da Vila", "Padaria"],
  beleza: ["Studio Aurora", "Salão de beleza"], obra: ["Marcenaria Ipê", "Marcenaria"], escola: ["Escola Caminho", "Escola de idiomas"], geral: ["Ateliê Lume", "Loja"],
};
