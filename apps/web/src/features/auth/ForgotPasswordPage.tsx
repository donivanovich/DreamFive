import { useLocation, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, KeyRound, MailCheck, Moon, Send, ShieldAlert, Sun } from 'lucide-react';
import { type SyntheticEvent, useEffect, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast-context';
import { useDreamFiveState } from '@/hooks/use-dreamfive-state';
import { useI18n } from '@/hooks/use-i18n';
import { cn } from '@/lib/utils';
import { authApi } from '@/services/dreamfive-api';

export function ForgotPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { appearance, updateAppearance } = useDreamFiveState();
  const { t, f } = useI18n();
  const { showToast } = useToast();

  const [email, setEmail] = useState(() =>
    (new URLSearchParams(location.searchStr).get('email') ?? '').trim(),
  );
  const [sendingLink, setSendingLink] = useState(false);
  const [linkRequested, setLinkRequested] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [cooldownSeconds]);

  const handleRequestLink = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      showToast({ tone: 'error', message: t.forgotPassword.emailPlaceholder });
      return;
    }

    setSendingLink(true);
    try {
      const res = await authApi.requestForgotPassword({ email: cleanEmail });
      setEmail(cleanEmail);
      setLinkRequested(true);
      setCooldownSeconds(res.cooldownSeconds);
      showToast({ tone: 'info', message: t.forgotPassword.linkSentToast });
    } catch (error) {
      showToast({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Unable to send recovery email.',
      });
    } finally {
      setSendingLink(false);
    }
  };

  const goBackToLogin = () => {
    const cleanEmail = email.trim();
    void navigate({
      to: '/auth',
      search: cleanEmail ? { email: cleanEmail } : {},
    });
  };

  return (
    <div className="mx-auto max-w-lg">
      <Card className="border-primary/35">
        <CardHeader className="flex-col items-stretch gap-2 pb-4">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-xl">
              <KeyRound className="h-5 w-5 text-primary" />
              {t.forgotPassword.pageTitle}
            </CardTitle>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  void updateAppearance({
                    themeMode: appearance.themeMode === 'dark' ? 'light' : 'dark',
                  });
                }}
                aria-label={t.appearance.themeModeLabel}
                title={
                  appearance.themeMode === 'dark' ? t.appearance.lightMode : t.appearance.darkMode
                }
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-border bg-surface-deep text-muted-foreground transition-colors hover:text-foreground"
              >
                {appearance.themeMode === 'dark' ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>

              <div className="inline-flex rounded border border-border bg-surface-deep p-0.5 text-[11px] font-semibold">
                {(['en', 'es'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      void updateAppearance({ language: lang });
                    }}
                    className={cn(
                      'cursor-pointer rounded px-1.5 py-0.5 uppercase transition-colors',
                      appearance.language === lang
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            {t.forgotPassword.pageDesc}
          </p>
        </CardHeader>

        <CardContent className="space-y-4">
          <form
            onSubmit={(event) => {
              void handleRequestLink(event);
            }}
            className="space-y-3.5"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
              >
                {t.forgotPassword.emailLabel}
              </label>
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder={t.forgotPassword.emailPlaceholder}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                }}
                required
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={sendingLink || cooldownSeconds > 0 || !email.trim()}
            >
              <Send className="h-4 w-4" />
              {sendingLink
                ? t.forgotPassword.sendingLinkBtn
                : cooldownSeconds > 0
                  ? f(t.forgotPassword.resendInBtn, { seconds: cooldownSeconds })
                  : t.forgotPassword.sendLinkBtn}
            </Button>
          </form>

          {linkRequested ? (
            <div className="space-y-1 rounded-md border border-primary/35 bg-primary/10 px-3.5 py-3 text-xs text-foreground">
              <div className="flex items-center gap-2 font-semibold text-primary">
                <MailCheck className="h-4 w-4 shrink-0" />
                <span>{t.forgotPassword.linkSentTitle}</span>
              </div>
              <p className="leading-relaxed text-muted-foreground">
                {t.forgotPassword.linkSentBanner}
              </p>
            </div>
          ) : null}

          <div className="flex items-start gap-2 rounded-md border border-border bg-surface-deep px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>{t.forgotPassword.securityNote}</span>
          </div>

          <div className="border-t border-border pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={goBackToLogin}
            >
              <ArrowLeft className="h-4 w-4" />
              {t.forgotPassword.backToLoginBtn}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
