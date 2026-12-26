import { tr } from "@/lib/i18n";
/**
 * Catálogo de integrações: cada provedor, os campos que ele pede e onde achar
 * cada chave. As telas de instalação e de Conexões são montadas daqui; para
 * ligar um provedor novo, basta descrevê-lo aqui e escrever o cliente dele.
 */

export type Campo = {
  id: string;
  rotulo: string;
  /** Guardado cifrado; a tela só mostra os 4 últimos caracteres. */
  secreto?: boolean;
  tipo?: "texto" | "url" | "email" | "booleano" | "lista";
  dica?: string;
  exemplo?: string;
  opcional?: boolean;
  /** Valores sugeridos (a pessoa pode digitar outro). */
  sugestoes?: string[];
};

export type Provedor = {
  id: string;
  nome: string;
  /** Onde pegar as chaves. */
  ondePegar?: { texto: string; link: string };
  /** O que ligar no painel do provedor junto com o endereço do webhook. */
  webhook?: string;
  campos: Campo[];
  /** Precisa rodar um serviço junto (pasta servicos/). */
  servico?: string;
};

export type Grupo = {
  id: GrupoId;
  nome: string;
  pergunta: string;
  /** Um provedor ativo por vez (checkout, WhatsApp) ou um bloco só. */
  multiplo: boolean;
  provedores: Provedor[];
};

export type GrupoId = "checkout" | "whatsapp" | "rastro" | "email" | "ia" | "transcricao" | "voz" | "publicacao";

export const GRUPOS: Grupo[] = [
  {
    id: "checkout",
    get nome() { return tr("Checkout"); },
    get pergunta() { return tr("Onde você recebe os pagamentos?"); },
    multiplo: true,
    provedores: [
      {
        id: "mercadopago",
        get nome() { return tr("Mercado Pago"); },
        ondePegar: { get texto() { return tr("Suas integrações → Credenciais de produção"); }, link: "https://www.mercadopago.com.br/developers/panel/app" },
        campos: [
          { id: "accessToken", get rotulo() { return tr("Access token"); }, secreto: true, exemplo: "APP_USR-…" },
          { id: "webhookSecret", get rotulo() { return tr("Assinatura secreta do webhook"); }, secreto: true, opcional: true, get dica() { return tr("Em Webhooks → Assinatura secreta. Sem ela, o pagamento é conferido direto na API."); } },
        ],
      },
      {
        id: "stripe",
        nome: "Stripe",
        ondePegar: { get texto() { return tr("Developers → API keys"); }, link: "https://dashboard.stripe.com/apikeys" },
        campos: [
          { id: "secretKey", get rotulo() { return tr("Secret key"); }, secreto: true, exemplo: "sk_live_…" },
          { id: "webhookSecret", get rotulo() { return tr("Signing secret do webhook"); }, secreto: true, opcional: true, exemplo: "whsec_…", get dica() { return tr("Evento checkout.session.completed apontando para /api/webhooks/stripe."); } },
        ],
      },
      {
        id: "asaas",
        nome: "Asaas",
        ondePegar: { get texto() { return tr("Integrações → Chave de API"); }, link: "https://www.asaas.com/customerApiAccessToken/index" },
        campos: [
          { id: "apiKey", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "$aact_…" },
          { id: "sandbox", get rotulo() { return tr("Usar o sandbox (teste)"); }, tipo: "booleano", opcional: true },
          { id: "webhookToken", get rotulo() { return tr("Token do webhook"); }, secreto: true, opcional: true, get dica() { return tr("O mesmo token que você puser no webhook do Asaas (/api/webhooks/asaas)."); } },
        ],
      },
      {
        id: "pix_manual",
        get nome() { return tr("Pix direto"); },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave Pix"); }, get exemplo() { return tr("e-mail, celular, CPF/CNPJ ou aleatória"); } },
          { id: "nome", get rotulo() { return tr("Nome de quem recebe"); }, get exemplo() { return tr("Maria Souza"); } },
          { id: "cidade", get rotulo() { return tr("Cidade"); }, get exemplo() { return tr("São Paulo"); } },
        ],
      },
    ],
  },
  {
    id: "whatsapp",
    nome: "WhatsApp",
    get pergunta() { return tr("Por onde o sistema conversa no WhatsApp?"); },
    multiplo: true,
    provedores: [
      {
        id: "baileys",
        get nome() { return tr("Baileys (QR code)"); },
        servico: "servicos/whatsapp",
        campos: [
          { id: "url", get rotulo() { return tr("Endereço do serviço"); }, tipo: "url", exemplo: "http://127.0.0.1:4320" },
          { id: "token", get rotulo() { return tr("Token do serviço"); }, secreto: true, get dica() { return tr("O mesmo WHATSAPP_TOKEN do servicos/whatsapp/.env (o setup gera os dois iguais)."); } },
        ],
      },
      {
        id: "evolution",
        get nome() { return tr("Evolution API"); },
        webhook: "Ligue os eventos MESSAGES_UPSERT, MESSAGES_UPDATE, MESSAGES_EDITED, MESSAGES_DELETE, PRESENCE_UPDATE e CALL.",
        ondePegar: { get texto() { return tr("Documentação da Evolution API"); }, link: "https://doc.evolution-api.com" },
        campos: [
          { id: "url", get rotulo() { return tr("URL da Evolution"); }, tipo: "url", exemplo: "https://evolution.seudominio.com" },
          { id: "apiKey", get rotulo() { return tr("API key"); }, secreto: true },
          { id: "instancia", get rotulo() { return tr("Nome da instância"); }, exemplo: "prospeccao" },
        ],
      },
      {
        id: "meta",
        get nome() { return tr("API oficial da Meta"); },
        webhook: "Assine os campos messages e calls.",
        ondePegar: { get texto() { return tr("Meta for Developers → WhatsApp → Configuração da API"); }, link: "https://developers.facebook.com/apps" },
        campos: [
          { id: "phoneNumberId", get rotulo() { return tr("Phone number ID"); }, exemplo: "1234567890" },
          { id: "token", get rotulo() { return tr("Token de acesso permanente"); }, secreto: true },
          { id: "verifyToken", get rotulo() { return tr("Verify token do webhook"); }, get dica() { return tr("Qualquer texto; use o mesmo ao cadastrar /api/whatsapp/meta na Meta."); } },
          { id: "appSecret", get rotulo() { return tr("App secret"); }, secreto: true, get dica() { return tr("Prova que a mensagem veio da Meta. Sem ele, nenhuma resposta entra."); } },
          { id: "template", get rotulo() { return tr("Template da 1ª mensagem"); }, opcional: true, get dica() { return tr("Nome do template aprovado (com 1 variável de texto). Vazio = envia texto livre."); } },
        ],
      },
      {
        id: "zapi",
        get nome() { return tr("Z-API"); },
        webhook: "O mesmo endereço em Ao receber, em Status da mensagem e em Status do chat.",
        ondePegar: { get texto() { return tr("Painel da Z-API → Instâncias"); }, link: "https://app.z-api.io" },
        campos: [
          { id: "instancia", get rotulo() { return tr("ID da instância"); } },
          { id: "token", get rotulo() { return tr("Token da instância"); }, secreto: true },
          { id: "clientToken", get rotulo() { return tr("Client-Token (segurança da conta)"); }, secreto: true, opcional: true },
        ],
      },
    ],
  },
  {
    id: "rastro",
    nome: "Rastro",
    get pergunta() { return tr("Onde o Rastro procura negócios? Todas as fontes que você ligar buscam juntas."); },
    multiplo: true,
    provedores: [
      {
        id: "rastro",
        get nome() { return tr("Rastro (Chromium grátis)"); },
        servico: "servicos/rastro",
        campos: [
          { id: "url", get rotulo() { return tr("Endereço do Rastro"); }, tipo: "url", exemplo: "http://127.0.0.1:4310" },
          { id: "token", get rotulo() { return tr("Token do Rastro"); }, secreto: true, get dica() { return tr("O mesmo RASTRO_TOKEN do servicos/rastro/.env."); } },
        ],
      },
      {
        id: "google_places",
        get nome() { return tr("Google Places API"); },
        ondePegar: { get texto() { return tr("Google Cloud → Places API (New) → Credenciais"); }, link: "https://console.cloud.google.com/apis/credentials" },
        campos: [
          { id: "apiKey", get rotulo() { return tr("API key do Google Places"); }, secreto: true, exemplo: "AIzaSy…" },
        ],
      },
      {
        id: "serper",
        get nome() { return tr("Serper (Google Maps API)"); },
        ondePegar: { get texto() { return tr("Serper → API Key"); }, link: "https://serper.dev/api-key" },
        campos: [
          { id: "apiKey", get rotulo() { return tr("API key do Serper"); }, secreto: true, exemplo: "a1b2c3…" },
        ],
      },
      {
        id: "osm",
        get nome() { return tr("OpenStreetMap (grátis, sem Chromium)"); },
        campos: [
          { id: "servidor", get rotulo() { return tr("Servidor Overpass (opcional)"); }, tipo: "url", opcional: true, exemplo: "https://overpass-api.de/api/interpreter", get dica() { return tr("Deixe em branco para usar o servidor público padrão."); } },
        ],
      },
    ],
  },
  {
    id: "email",
    get nome() { return tr("E-mail"); },
    get pergunta() { return tr("Por onde sai o e-mail de recuperar senha?"); },
    multiplo: false,
    provedores: [
      {
        id: "resend",
        get nome() { return tr("Resend"); },
        ondePegar: { get texto() { return tr("Resend → API Keys"); }, link: "https://resend.com/api-keys" },
        campos: [
          { id: "apiKey", get rotulo() { return tr("API key"); }, secreto: true, exemplo: "re_…" },
          { id: "remetente", get rotulo() { return tr("Remetente"); }, tipo: "email", exemplo: "Garimpo <avisos@seudominio.com>", get dica() { return tr("Domínio verificado no Resend. Para testar: onboarding@resend.dev"); } },
        ],
      },
    ],
  },
  {
    id: "ia",
    get nome() { return tr("IA"); },
    get pergunta() { return tr("Qual IA escreve as respostas das conversas?"); },
    multiplo: true,
    provedores: [
      {
        id: "anthropic",
        get nome() { return tr("Claude (Anthropic)"); },
        ondePegar: { get texto() { return tr("Console da Anthropic → API keys"); }, link: "https://console.anthropic.com/settings/keys" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "sk-ant-…" },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "claude-sonnet-5-5", sugestoes: ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"], get dica() { return tr("Haiku é o mais barato; Sonnet é o equilíbrio."); } },
        ],
      },
      {
        id: "openai",
        get nome() { return tr("ChatGPT (OpenAI)"); },
        ondePegar: { get texto() { return tr("OpenAI → API keys"); }, link: "https://platform.openai.com/api-keys" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "sk-…" },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "gpt-5-mini", sugestoes: ["gpt-5-mini", "gpt-5", "gpt-4.1"] },
        ],
      },
      {
        id: "google",
        get nome() { return tr("Gemini (Google)"); },
        ondePegar: { get texto() { return tr("Google AI Studio → Get API key"); }, link: "https://aistudio.google.com/apikey" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "AIza…" },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "gemini-2.5-flash", sugestoes: ["gemini-2.5-flash", "gemini-2.5-pro"] },
        ],
      },
      {
        id: "xai",
        get nome() { return tr("Grok (xAI)"); },
        ondePegar: { get texto() { return tr("console.x.ai → API keys"); }, link: "https://console.x.ai" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "xai-…" },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "grok-4.3", sugestoes: ["grok-4.3", "grok-4.7"] },
        ],
      },
      {
        id: "deepseek",
        get nome() { return tr("DeepSeek"); },
        ondePegar: { get texto() { return tr("DeepSeek → API keys"); }, link: "https://platform.deepseek.com/api_keys" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "sk-…" },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "deepseek-v4-flash", sugestoes: ["deepseek-v4-flash", "deepseek-v4-pro"] },
        ],
      },
      {
        id: "openrouter",
        get nome() { return tr("OpenRouter"); },
        ondePegar: { get texto() { return tr("OpenRouter → Keys"); }, link: "https://openrouter.ai/settings/keys" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "sk-or-…" },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "anthropic/claude-sonnet-5.5", sugestoes: ["anthropic/claude-sonnet-5.5", "openai/gpt-5-mini", "google/gemini-2.5-flash"] },
        ],
      },
      {
        id: "compativel",
        get nome() { return tr("Outra (compatível com OpenAI)"); },
        campos: [
          { id: "url", get rotulo() { return tr("Endereço base"); }, tipo: "url", exemplo: "http://127.0.0.1:11434/v1", get dica() { return tr("Até o /v1 (sem /chat/completions)."); } },
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, opcional: true, get dica() { return tr("Ollama e LM Studio não pedem."); } },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "llama3.3" },
        ],
      },
    ],
  },
  {
    id: "transcricao",
    get nome() { return tr("Transcrição"); },
    get pergunta() { return tr("Quem transforma os áudios recebidos em texto?"); },
    multiplo: true,
    provedores: [
      {
        id: "groq",
        get nome() { return tr("Groq (Whisper)"); },
        ondePegar: { get texto() { return tr("Groq Console → API Keys"); }, link: "https://console.groq.com/keys" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "gsk_…" },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "whisper-large-v3-turbo", sugestoes: ["whisper-large-v3-turbo", "whisper-large-v3"], opcional: true },
        ],
      },
      {
        id: "elevenlabs",
        get nome() { return tr("ElevenLabs (Scribe)"); },
        ondePegar: { get texto() { return tr("ElevenLabs → Developers → API Keys"); }, link: "https://elevenlabs.io/app/developers/api-keys" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "sk_…" },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "scribe_v2", sugestoes: ["scribe_v2", "scribe_v1"], opcional: true },
        ],
      },
      {
        id: "openai",
        get nome() { return tr("OpenAI"); },
        ondePegar: { get texto() { return tr("OpenAI → API keys"); }, link: "https://platform.openai.com/api-keys" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "sk-…" },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "gpt-transcribe", sugestoes: ["gpt-transcribe", "gpt-4o-mini-transcribe", "whisper-1"], opcional: true },
        ],
      },
      {
        id: "deepgram",
        get nome() { return tr("Deepgram"); },
        ondePegar: { get texto() { return tr("Deepgram Console → API Keys"); }, link: "https://console.deepgram.com" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "nova-3", opcional: true },
        ],
      },
      {
        id: "compativel",
        get nome() { return tr("Whisper próprio"); },
        campos: [
          { id: "url", get rotulo() { return tr("Endereço base"); }, tipo: "url", exemplo: "http://127.0.0.1:8000/v1" },
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, opcional: true },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, get exemplo() { return tr("Systran/faster-whisper-large-v3"); }, opcional: true },
        ],
      },
    ],
  },
  {
    id: "voz",
    get nome() { return tr("Voz"); },
    get pergunta() { return tr("Quem fala quando o sistema manda áudio?"); },
    multiplo: true,
    provedores: [
      {
        id: "local",
        get nome() { return tr("Voz grátis (no seu computador)"); },
        servico: "servicos/voz",
        campos: [
          { id: "url", get rotulo() { return tr("Endereço do serviço"); }, tipo: "url", exemplo: "http://127.0.0.1:4330" },
          { id: "token", get rotulo() { return tr("Token do serviço"); }, secreto: true, get dica() { return tr("O mesmo VOZ_TOKEN do servicos/voz/.env (o setup gera os dois iguais)."); } },
          { id: "voz", get rotulo() { return tr("Voz"); }, exemplo: "dii", sugestoes: ["dii", "faber", "jeff", "cadu", "miro"], get dica() { return tr("dii: feminina · faber: masculina aguda · jeff: média · cadu: grave · miro: bem grave."); } },
          { id: "velocidade", get rotulo() { return tr("Velocidade"); }, opcional: true, exemplo: "1.0", sugestoes: ["0.9", "1.0", "1.1", "1.2"] },
        ],
      },
      {
        id: "elevenlabs",
        get nome() { return tr("ElevenLabs"); },
        ondePegar: { get texto() { return tr("ElevenLabs → Developers → API Keys"); }, link: "https://elevenlabs.io/app/developers/api-keys" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "sk_…" },
          { id: "voz", get rotulo() { return tr("ID da voz"); }, exemplo: "JBFqnCBsd6RMkjVDRZzb", get dica() { return tr("Em Voices → ⋯ → Copy voice ID. O teste lista as vozes da sua conta."); } },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "eleven_v3", sugestoes: ["eleven_v3", "eleven_multilingual_v2", "eleven_flash_v2_5"], opcional: true, get dica() { return tr("v3 é o mais expressivo; flash é o mais rápido e barato."); } },
        ],
      },
      {
        id: "openai",
        get nome() { return tr("OpenAI"); },
        ondePegar: { get texto() { return tr("OpenAI → API keys"); }, link: "https://platform.openai.com/api-keys" },
        campos: [
          { id: "chave", get rotulo() { return tr("Chave de API"); }, secreto: true, exemplo: "sk-…" },
          { id: "voz", get rotulo() { return tr("Voz"); }, exemplo: "coral", sugestoes: ["coral", "nova", "shimmer", "alloy", "ash", "sage", "verse", "onyx"] },
          { id: "modelo", get rotulo() { return tr("Modelo"); }, exemplo: "gpt-4o-mini-tts", opcional: true },
          { id: "jeito", get rotulo() { return tr("Jeito de falar"); }, opcional: true, get exemplo() { return tr("Fale como um brasileiro simpático, sem pressa."); } },
        ],
      },
    ],
  },
  {
    id: "publicacao",
    get nome() { return tr("Publicação"); },
    get pergunta() { return tr("Onde as prévias ficam no ar?"); },
    multiplo: false,
    provedores: [
      {
        id: "cloudflare_pages",
        get nome() { return tr("Cloudflare Pages"); },
        ondePegar: { get texto() { return tr("Cloudflare → criar token com Cloudflare Pages: Edit (abre já preenchido)"); }, link: "https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys=%5B%7B%22key%22%3A%22page%22%2C%22type%22%3A%22edit%22%7D%5D&name=Garimpo%20-%20pr%C3%A9vias" },
        campos: [
          { id: "accountId", get rotulo() { return tr("Account ID"); }, exemplo: "0123456789abcdef0123456789abcdef", get dica() { return tr("Na página inicial do Cloudflare, menu ⋯ da conta → Copy account ID (ou na lateral de Workers & Pages)."); } },
          { id: "apiToken", get rotulo() { return tr("API token"); }, secreto: true, get dica() { return tr("Account → Cloudflare Pages → Edit. Veja o passo a passo acima."); } },
          { id: "projeto", get rotulo() { return tr("Nome do projeto"); }, exemplo: "garimpo-previas", opcional: true, get dica() { return tr("Letras minúsculas, números e hífen. Se não existir, o Garimpo cria. Vazio = garimpo-previas."); } },
          { id: "automatico", get rotulo() { return tr("Publicar sozinho cada prévia nova"); }, tipo: "booleano", opcional: true },
        ],
      },
    ],
  },
];

export const grupo = (id: GrupoId) => GRUPOS.find((g) => g.id === id)!;
export const provedor = (g: GrupoId, id: string) => grupo(g).provedores.find((p) => p.id === id) ?? null;
