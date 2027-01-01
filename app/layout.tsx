import type { Metadata } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import "./fonts.css";
import "./globals.css";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import ScrollToTop from "@/components/ScrollToTop";
import WhatsAppButton from "@/components/WhatsAppButton";
import SmoothScroll from "@/components/SmoothScroll";
import IntroLoader from "@/components/IntroLoader";
import { INTRO_BOOT_SCRIPT } from "@/lib/intro";
import { LanguageProvider } from "@/components/LanguageProvider";
import { baseMetadataForLang } from "@/lib/seo";
import { isLang, DEFAULT_LANG } from "@/lib/i18n";
import { getTranslation, type Lang } from "@/utils/translations";
import { getSiteUrl } from "@/lib/site";

// One typeface for the whole site: Playfair (2.0). Its optical-size axis cuts
// the high-contrast display forms for headlines and sturdier text forms for
// body copy and small caps labels automatically, so a single family covers
// every role.
//
// Only the characters the site uses are preloaded (79 KB); app/fonts.css holds
// the other faces of this family.
const playfair = localFont({
  src: "./fonts/playfair-core.woff2",
  weight: "300 900",
  style: "normal",
  display: "swap",
  variable: "--font-site",
  adjustFontFallback: false,
  fallback: ["'Playfair Fallback'"],
  declarations: [
    { prop: "font-family", value: "Playfair" },
    {
      prop: "unicode-range",
      value:
        "U+0020-007E, U+00A0, U+00A9, U+00AB, U+00AE, U+00B0, U+00B2, U+00B7, U+00BB, U+00BD, U+00C0, U+00C2, U+00C4, U+00C6-00CB, U+00CE-00CF, U+00D4, U+00D6-00D7, U+00D9, U+00DB-00DC, U+00DF-00E2, U+00E4, U+00E6-00EB, U+00ED-00EF, U+00F1, U+00F3-00F4, U+00F6, U+00F9-00FC, U+0152-0153, U+2013-2014, U+2018-2019, U+201C-201E, U+2022, U+2026, U+20AC, U+2212",
    },
  ],
});

async function getRequestLang(): Promise<Lang> {
  const h = await headers();
  const fromHeader = h.get("x-lang");
  if (isLang(fromHeader)) return fromHeader;
  return DEFAULT_LANG;
}

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getRequestLang();
  return baseMetadataForLang(lang);
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const lang = await getRequestLang();
  const h = await headers();
  // No site chrome on the coming-soon page, on /admin, and when the middleware
  // did not run (a missing file such as /x.js: only the not-found page shows).
  const bare = h.get("x-coming-soon") === "1" || h.get("x-admin") === "1" || !h.get("x-lang");
  const site = getSiteUrl();
  const schemaOrg = {
    "@context": "https://schema.org",
    "@type": "FoodEstablishment",
    name: "Lila Catering",
    url: site ? String(site) : undefined,
    servesCuisine: "Moroccan",
    email: "info@lilacatering.com",
    telephone: "020 363 5478",
    address: {
      "@type": "PostalAddress",
      streetAddress: "De Dollard 11",
      postalCode: "1454 AT",
      addressLocality: "Watergang",
      addressCountry: "NL",
    },
    sameAs: [
      "https://www.instagram.com/lilacatering/",
      "https://www.facebook.com/lilacatering/",
      "https://www.tiktok.com/@lilacatering",
    ],
    slogan: String(getTranslation(lang, "footer.tagline") || ""),
    inLanguage: lang,
  };

  return (
    <html lang={lang} className={playfair.variable} suppressHydrationWarning>
      <body suppressHydrationWarning>
        {/* Wallet/crypto extensions inject their own <script> as body's first
            child before hydration, so React attribute-diffs it against this one.
            Nothing here changes between server and client, so suppressing is safe. */}
        <script
          type="application/ld+json"
          suppressHydrationWarning
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaOrg) }}
        />
        {bare ? (
          children
        ) : (
          <LanguageProvider initialLang={lang}>
            {/* Runs before the intro paints: hides it if already seen this session. */}
            <script
              suppressHydrationWarning
              // eslint-disable-next-line react/no-danger
              dangerouslySetInnerHTML={{ __html: INTRO_BOOT_SCRIPT }}
            />
            <IntroLoader />
            <SmoothScroll>
              <Navigation />
              {children}
              <Footer />
              <ScrollToTop />
              <WhatsAppButton />
            </SmoothScroll>
          </LanguageProvider>
        )}
      </body>
    </html>
  );
}
