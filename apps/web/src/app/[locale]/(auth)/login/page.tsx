import { Suspense } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { LoginChooser } from '@/components/auth/login-chooser';

export async function generateMetadata() {
  return { title: (await getTranslations('nav'))('login') };
}
export default async function Login({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return (
    <Suspense>
      <LoginChooser />
    </Suspense>
  );
}
