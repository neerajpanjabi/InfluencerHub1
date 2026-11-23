'use client';
import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, ReceiptText } from 'lucide-react';
import { useRouter } from '@/i18n/routing';
import { api, newIdempotencyKey } from '@/lib/api';
import { fmtMoney } from '@/lib/format';
import { useMe } from '@/hooks/use-me';
import { useErrorMessage } from '@/hooks/use-error';
import { Button } from '@/components/ui/button';
import { Alert, Dialog, Skeleton } from '@/components/ui/misc';
import { InvoiceView } from '@/components/portal/invoice-view';

interface FeeStatus {
  status: 'NOT_REQUIRED' | 'PENDING' | 'PAID' | 'WAIVED';
  userType: 'BUSINESS' | 'INFLUENCER';
  required: boolean;
  fee: string | null;
  vat: string | null;
  total: string | null;
  invoice: { id: string; number: string } | null;
}

/** Shown to new accounts until the one-time registration fee is paid (or waived by an admin). */
export function CompleteRegistration() {
  const t = useTranslations('registration');
  const locale = useLocale();
  const router = useRouter();
  const qc = useQueryClient();
  const err = useErrorMessage();
  const sp = useSearchParams();
  const returnedFromCheckout = sp.get('paid') === '1';
  const { data: me, isLoading: meLoading } = useMe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const started = useRef(Date.now());

  useEffect(() => {
    if (meLoading) return;
    if (!me) router.replace('/login');
    else if (me.type === 'ADMIN') router.replace('/admin');
  }, [me, meLoading, router]);

  const fee = useQuery<FeeStatus>({
    queryKey: ['registration-fee'],
    queryFn: () => api<FeeStatus>('/registration-fee'),
    enabled: !!me && me.type !== 'ADMIN',
    // After returning from checkout, poll until the payment webhook has been applied.
    refetchInterval: (q) => (returnedFromCheckout && q.state.data?.status === 'PENDING' && Date.now() - started.current < 60_000 ? 2000 : false),
  });
  const receipt = useQuery({ queryKey: ['registration-receipt', fee.data?.invoice?.id], queryFn: () => api(`/registration-fee/invoices/${fee.data!.invoice!.id}`), enabled: showReceipt && !!fee.data?.invoice });

  const done = fee.data && fee.data.status !== 'PENDING';
  const home = me?.type === 'BUSINESS' ? (me.businessProfile?.onboardingCompleted ? '/business' : '/business/onboarding') : me?.influencerProfile?.onboardingCompleted ? '/influencer' : '/influencer/onboarding';

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ status: string; checkoutUrl?: string }>('/registration-fee/checkout', { body: { idempotencyKey: newIdempotencyKey(), locale } });
      if (r.checkoutUrl) window.location.href = r.checkoutUrl;
      else await fee.refetch();
    } catch (e) {
      setError(err(e));
    } finally {
      setBusy(false);
    }
  };
  const goOn = async () => {
    await qc.invalidateQueries({ queryKey: ['me'] });
    router.replace(home);
  };
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    qc.clear();
    router.replace('/');
  };
  const m = (v: string | null) => fmtMoney(v, locale, { decimals: true });

  if (meLoading || !me || fee.isLoading) return <Skeleton className="h-80 w-full" />;
  if (fee.error) return <Alert tone="danger">{err(fee.error)}</Alert>;
  const d = fee.data!;
  const confirming = returnedFromCheckout && d.status === 'PENDING';
  const slow = confirming && Date.now() - started.current >= 60_000;

  return (
    <div>
      {done ? (
        <div>
          <CheckCircle2 className="h-10 w-10 text-success" aria-hidden />
          <h1 className="mt-4 font-display text-3xl text-navy-900">{d.status === 'PAID' ? t('paidTitle') : t('waivedTitle')}</h1>
          <p className="mt-2 text-sm text-stone-500">{d.status === 'PAID' ? t('paidBody') : t('waivedBody')}</p>
          <div className="mt-8 space-y-3">
            <Button size="lg" className="w-full" onClick={goOn}>
              {t('continue')}
            </Button>
            {d.invoice && (
              <Button variant="outline" className="w-full" onClick={() => setShowReceipt(true)}>
                <ReceiptText className="h-4 w-4" /> {t('receipt', { number: d.invoice.number })}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div>
          <span className="eyebrow">InfluenceHub</span>
          <h1 className="mt-2 font-display text-3xl text-navy-900">{t('title')}</h1>
          <p className="mt-2 text-sm text-stone-500">{d.userType === 'BUSINESS' ? t('bodyBusiness') : t('bodyInfluencer')}</p>
          {sp.get('cancelled') === '1' && !confirming && (
            <Alert tone="warning" className="mt-6">
              {t('cancelled')}
            </Alert>
          )}
          {error && (
            <Alert tone="danger" className="mt-6">
              {error}
            </Alert>
          )}
          <dl className="mt-8 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white text-sm tabular-nums">
            <div className="flex justify-between px-5 py-3">
              <dt className="text-stone-600">{t('fee')}</dt>
              <dd>{m(d.fee)}</dd>
            </div>
            <div className="flex justify-between px-5 py-3">
              <dt className="text-stone-600">{t('vat')}</dt>
              <dd>{m(d.vat)}</dd>
            </div>
            <div className="flex justify-between px-5 py-4 font-medium text-navy-900">
              <dt>{t('total')}</dt>
              <dd className="text-lg">{m(d.total)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-stone-500">{t('oneTime')}</p>
          {confirming ? (
            <Alert tone={slow ? 'warning' : 'info'} className="mt-6">
              {slow ? t('confirmingSlow') : t('confirming')}
            </Alert>
          ) : (
            <Button size="lg" className="mt-6 w-full" loading={busy} onClick={pay}>
              <Lock className="h-4 w-4" /> {t('payNow', { total: d.total ?? '' })}
            </Button>
          )}
          <p className="mt-3 text-center text-xs text-stone-500">{t('secure')}</p>
        </div>
      )}
      <div className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-4 text-xs text-stone-500">
        <span className="min-w-0 break-all">{t('signedInAs', { email: me.email })}</span>
        <button type="button" onClick={logout} className="font-medium text-navy-700 hover:underline">
          {t('signOut')}
        </button>
      </div>
      <Dialog open={showReceipt} onClose={() => setShowReceipt(false)} title={t('receiptTitle')} wide>
        {receipt.data ? <InvoiceView inv={receipt.data} locale={locale} /> : <Skeleton className="h-40" />}
      </Dialog>
    </div>
  );
}
