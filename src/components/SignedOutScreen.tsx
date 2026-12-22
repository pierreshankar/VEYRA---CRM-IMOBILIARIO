import { Mail, MessageSquareText, ShieldCheck, Smartphone } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SignedOutScreenProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice?: string | null;
}

export function SignedOutScreen({
  onSignIn,
  isSigningIn,
  notice,
}: SignedOutScreenProps) {
  return (
    <div className="min-h-screen w-full bg-[#F5F7FA] flex flex-col lg:flex-row">
      {/* Left branding panel */}
      <div className="lg:w-[46%] bg-[#0B192C] text-white p-8 sm:p-12 flex flex-col justify-between">
        <BrandMark variant="light" showSlogan />

        <div className="my-12 lg:my-0 max-w-md space-y-6">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
            Conecte seus canais e automatize cada atendimento com clareza.
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Cada corretor entra com a própria conta para centralizar mensagens do Gmail, Instagram e WhatsApp Business, com respostas assistidas e aprovadas antes do envio.
          </p>

          <div className="space-y-3.5 pt-2 text-sm text-slate-200">
            <div className="flex items-start gap-3">
              <Mail className="w-5 h-5 text-[#5ED4E3] shrink-0 mt-0.5" />
              <span>
                <strong className="font-semibold text-white">Gmail:</strong> lê mensagens recebidas e responde e-mails de clientes com sua permissão.
              </span>
            </div>
            <div className="flex items-start gap-3">
              <MessageSquareText className="w-5 h-5 text-[#5ED4E3] shrink-0 mt-0.5" />
              <span>
                <strong className="font-semibold text-white">Instagram e WhatsApp Business:</strong> conecte contas Meta para receber webhooks e preparar respostas automáticas.
              </span>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#5ED4E3] shrink-0 mt-0.5" />
              <span>
                <strong className="font-semibold text-white">Controle por perfil:</strong> tokens ficam protegidos e ações reais de envio passam por confirmação humana por padrão.
              </span>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          veyra. · CRM imobiliário multicanal com inteligência artificial
        </p>
      </div>

      {/* Right sign-in card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-8 space-y-6">
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold text-[#101828]">
              Entrar no seu perfil
            </h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Use sua conta Google para acessar a Veyra e conectar sua caixa do Gmail. Depois, dentro da aba <strong>Canais &amp; Automação</strong>, você poderá vincular Instagram e WhatsApp Business.
            </p>
          </div>

          {notice && (
            <div
              role="alert"
              className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-4 py-3 text-xs font-medium text-[#DC2626] leading-relaxed"
            >
              {notice}
            </div>
          )}

          <GoogleSignInButton
            onClick={onSignIn}
            loading={isSigningIn}
            label="Entrar com Google"
            className="w-full py-3"
          />

          <div className="pt-4 border-t border-[#E2E8F0] flex items-start gap-2.5 text-xs text-[#64748B] leading-relaxed">
            <Smartphone className="w-4 h-4 text-[#147D8C] shrink-0 mt-0.5" />
            <span>
              Seu acesso ao Gmail é usado apenas para sincronizar mensagens e enviar respostas que você autorizar. Você pode sair e trocar de conta a qualquer momento.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
