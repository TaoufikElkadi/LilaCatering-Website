import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import Hero from '@/components/Hero';
import { buildAlternates, pageMetadata } from '@/lib/seo';
import { DEFAULT_LANG, isLang } from '@/lib/i18n';
import { getPrices } from '@/lib/priceStore';
import { toPublicPrices } from '@/lib/price-config';

// Price labels in the builder come from the live price store; re-read it at
// most once a minute. (The total itself is always live via POST /api/quote.)
export const revalidate = 60;

// Lazy load components below the fold so they don't block the initial load.
// ssr: true keeps them server-rendered for SEO; only their JS is code-split & deferred.
// Trusted-by logos hidden for now
// const CompanyLogos = dynamic(() => import('@/components/CompanyLogos'), {
//   ssr: true,
//   loading: () => <div className="h-32 bg-[#f7f3ec]" />,
// });

const OurStorySection = dynamic(() => import('@/components/OurStorySection'), {
  ssr: true,
  loading: () => <div className="h-96 bg-[#f6f2ec]" />,
});

// Removed for now (owner, 2026-11-28): "Van Marokko naar uw tafel" section.
// const Craft = dynamic(() => import('@/components/Craft'), {
//   ssr: true,
//   loading: () => <div className="h-96 bg-[#f7f3ec]" />,
// });

// Retired: the Craft section above now carries this copy (same kicker, headline,
// description and the same three pillars). Component kept for its dish carousel.
// const CulturalAuthenticity = dynamic(() => import('@/components/CulturalAuthenticity'), {
//   ssr: true,
//   loading: () => <div className="h-96 bg-[#f7f3ec]" />,
// });

const Services = dynamic(() => import('@/components/Services'), {
  ssr: true,
  loading: () => <div className="h-96 bg-[#ebe6dc]" />,
});

const IftarSection = dynamic(() => import('@/components/IftarSection'), {
  ssr: true,
  loading: () => <div className="h-96 bg-[#f7f3ec]" />,
});

const Testimonials = dynamic(() => import('@/components/Testimonials'), {
  ssr: true,
  loading: () => <div className="h-64 bg-[#f7f3ec]" />,
});

const MenuBuilder = dynamic(() => import('@/components/MenuBuilder'), {
  ssr: true,
  loading: () => <div className="h-96 bg-[#f7f3ec]" />,
});

const Gallery = dynamic(() => import('@/components/Gallery'), {
  ssr: true,
  loading: () => <div className="h-96 bg-[#ebe6dc]" />,
});

export async function generateStaticParams() {
  return [
    { lang: 'nl' },
    { lang: 'en' },
    { lang: 'fr' },
  ];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang: langParam } = await params;
  const lang = isLang(langParam) ? langParam : DEFAULT_LANG;
  return {
    ...pageMetadata(lang, 'home'),
    alternates: buildAlternates(lang, '/'),
  };
}

export default async function Home() {
  // Only the public subset goes to the browser: never the guest multiplier
  // tiers or the discount codes.
  const prices = toPublicPrices(await getPrices());
  return (
    <main className="min-h-screen">
      <Hero />
      {/* Trusted-by logos hidden for now */}
      {/* <CompanyLogos /> */}
      {/* The sections below flow into one another (shared colours at every
          seam, art that crosses the boundaries), so they are NOT wrapped in
          <Reveal>: fading a whole section would flash a band of page
          background at its edges. Each section animates its own content. */}
      <OurStorySection />
      <Services />
      {/* z-10: the iftar art bleeds past the band onto the sections above and
          below, so this wrapper has to paint over both. */}
      <div className="relative z-10"><IftarSection /></div>
      {/* The 2px overlaps hide the hairline of page background that
          fractional section heights leave. */}
      <div className="-mt-[2px]"><Testimonials /></div>
      <div className="-mt-[2px]"><MenuBuilder prices={prices} /></div>
      <div className="-mt-[2px]"><Gallery /></div>
    </main>
  );
}


