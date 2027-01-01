/** Shown for addresses that don't exist, with or without the site around it. */
export default function NotFound() {
  return (
    <main className="flex min-h-[80vh] flex-col items-center justify-center bg-[#f7f3ec] px-6 py-32 text-center text-[#1f1f1f]">
      <h1 className="font-serif text-[34px] leading-tight lg:text-[48px]">Deze pagina bestaat niet</h1>
      <p className="mt-4 max-w-md text-[16px] leading-relaxed text-[#6c655b]">
        This page does not exist. Cette page n’existe pas.
      </p>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full load, so the gate and language apply */}
      <a
        href="/"
        className="mt-8 inline-flex min-h-[54px] items-center justify-center rounded-[2px] bg-[#9E7F57] px-8 text-[16px] text-white transition-colors hover:bg-[#8B6E49]"
      >
        Naar de homepage
      </a>
    </main>
  );
}
