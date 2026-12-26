import {
  MousePointerClick,
  Package,
  BadgeDollarSign,
  BookOpen,
  Bot,
  Brain,
  CircleDollarSign,
  Clock,
  Compass,
  CreditCard,
  FileCode2,
  Flame,
  GitBranch,
  Handshake,
  KeyRound,
  Kanban,
  LayoutTemplate,
  Link2,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MessagesSquare,
  Plug,
  Plus,
  QrCode,
  Radar,
  RefreshCw,
  Repeat,
  Search,
  Send,
  Shield,
  ShieldBan,
  Sparkles,
  Star,
  Sunrise,
  Target,
  Thermometer,
  Trophy,
  Upload,
  UserRound,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";

const MAPA = {
  esteira: Kanban,
  rastro: Radar,
  conversas: MessagesSquare,
  previas: LayoutTemplate,
  skills: Brain,
  lista: ShieldBan,
  cobrancas: Wallet,
  conexoes: Plug,
  chaves: KeyRound,
  mais: Plus,
  busca: Search,
  mapa: MapPin,
  estrela: Star,
  enviar: Send,
  mensagem: MessageCircle,
  relogio: Clock,
  dinheiro: CircleDollarSign,
  cobrar: BadgeDollarSign,
  cartao: CreditCard,
  qr: QrCode,
  email: Mail,
  github: GitBranch,
  upload: Upload,
  recarregar: RefreshCw,
  link: Link2,
  usuario: UserRound,
  cadeado: Lock,
  escudo: Shield,
  aquecedor: Thermometer,
  livro: BookOpen,
  robo: Bot,
  alvo: Target,
  chama: Flame,
  aperto: Handshake,
  repetir: Repeat,
  bussola: Compass,
  fluxo: Workflow,
  brilho: Sparkles,
  codigo: FileCode2,
  trofeu: Trophy,
  cursor: MousePointerClick,
  sol: Sunrise,
  caixa: Package,
} satisfies Record<string, LucideIcon>;

export type NomeIcone = keyof typeof MAPA;

export function Icone({ nome, className = "h-4 w-4", strokeWidth = 1.8 }: { nome: NomeIcone; className?: string; strokeWidth?: number }) {
  const C = MAPA[nome];
  return <C className={className} strokeWidth={strokeWidth} aria-hidden />;
}

/** Ícone de uma skill pelo assunto dela. */
export function iconeDaSkill(slug: string, descricao = ""): NomeIcone {
  const t = slug.toLowerCase();
  void descricao;
  if (/operador|api|garimpo/.test(t)) return "robo";
  if (/prospec|fria|abordag/.test(t)) return "alvo";
  if (/pesquisa|dossi|lead/.test(t)) return "busca";
  if (/negocia|fechamento|whatsapp/.test(t)) return "aperto";
  if (/obje/.test(t)) return "escudo";
  if (/follow|reconquist|cad[eê]ncia/.test(t)) return "repetir";
  if (/lista.negra|governan/.test(t)) return "lista";
  if (/psicolog|perfil/.test(t)) return "bussola";
  if (/arquitet|24.?7|opera/.test(t)) return "fluxo";
  return "livro";
}
