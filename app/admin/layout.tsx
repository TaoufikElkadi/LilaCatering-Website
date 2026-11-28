import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Prijsbeheer · Lila Catering',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  alternates: { canonical: null, languages: {} },
};

export const viewport: Viewport = { themeColor: '#F5F2EB' };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-[#F5F2EB] font-serif text-[#241E19] antialiased">{children}</div>;
}
