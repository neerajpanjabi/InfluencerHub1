'use client';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Building2, ChevronRight, Sparkles } from 'lucide-react';
import { Link, useRouter } from '@/i18n/routing';
import { Alert } from '@/components/ui/misc';

/** First step of logging in: pick business or influencer, then the matching sign-in page. */
export function LoginChooser() {
  const t = useTranslations('auth');
  const router = useRouter();
  const sp = useSearchParams();
  const qs = sp.toString();
  const next = sp.get('next') ?? '';
  const qErr = sp.get('error');

  // Coming from a portal page (e.g. /business/orders) already tells us which account it is.
  useEffect(() => {
    const path = next.replace(/^\/(en|ar)(?=\/|$)/, '');
    if (!qErr && path.startsWith('/business')) router.replace(`/login/business?${qs}`);
    else if (!qErr && path.startsWith('/influencer')) router.replace(`/login/influencer?${qs}`);
  }, [next, qErr, qs, router]);

  const opts = [
    { href: `/login/business${qs ? `?${qs}` : ''}`, icon: Building2, title: t('loginAsBusiness'), body: t('loginAsBusinessBody') },
    { href: `/login/influencer${qs ? `?${qs}` : ''}`, icon: Sparkles, title: t('loginAsInfluencer'), body: t('loginAsInfluencerBody') },
  ];
  return (
    <div>
      <h1 className="font-display text-3xl text-navy-900">{t('loginChooseTitle')}</h1>
      <p className="mt-2 text-sm text-stone-500">{t('loginChooseSubtitle')}</p>
      {qErr && (
        <Alert tone="danger" className="mt-6">
          {t.has(`errors.${qErr}`) ? t(`errors.${qErr}` as any) : t('errors.oauth_failed')}
        </Alert>
      )}
      <div className="mt-8 space-y-3">
        {opts.map((o) => (
          <Link key={o.href} href={o.href} className="group flex items-center gap-4 rounded-lg border border-stone-200 bg-white p-5 transition hover:border-gold-500 hover:shadow-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-500">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-navy-900 text-gold-400">
              <o.icon className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-lg text-navy-900">{o.title}</span>
              <span className="text-sm text-stone-500">{o.body}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-stone-400 transition group-hover:text-gold-600 rtl:rotate-180" />
          </Link>
        ))}
      </div>
      <p className="mt-8 text-center text-sm text-stone-500">
        {t('noAccount')}{' '}
        <Link href="/register" className="font-medium text-navy-900 underline">
          {t('createAccount')}
        </Link>
      </p>
    </div>
  );
}
