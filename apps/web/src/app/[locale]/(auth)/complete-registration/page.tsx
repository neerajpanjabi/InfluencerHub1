import { Suspense } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CompleteRegistration } from '@/components/auth/complete-registration';

export async function generateMetadata() {
  return { title: (await getTranslations('registration'))('title') };
}
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return (
    <Suspense>
      <CompleteRegistration />
    </Suspense>
  );
}
