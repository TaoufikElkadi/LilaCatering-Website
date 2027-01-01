import { notFound } from 'next/navigation';
import { isLang } from '@/lib/i18n';

/**
 * Only /nl, /en and /fr exist. Without this check any first segment rendered
 * the site, and addresses such as /nl.js or /x.css/about, which the middleware
 * takes for files, showed it past the coming-soon gate.
 */
export default async function LangLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  if (!isLang((await params).lang)) notFound();
  return children;
}
