'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { motion, useInView, useMotionTemplate, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { useLanguage } from '@/components/LanguageProvider';
import ZelligeStar from '@/components/ZelligeStar';

type Principle = { title: string; text: string };

const EASE = [0.22, 1, 0.36, 1] as const;
const H2 = 'font-serif text-4xl leading-tight text-balance sm:text-5xl lg:text-6xl';
const BODY = 'font-serif text-base leading-relaxed text-[#2b2925] text-pretty sm:text-lg';

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';
const subscribeReduce = (notify: () => void) => {
  const query = window.matchMedia(REDUCE_QUERY);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};
/* Same first render on server and client, so the markup always hydrates cleanly. */
const useReducedMotion = () =>
  useSyncExternalStore(subscribeReduce, () => window.matchMedia(REDUCE_QUERY).matches, () => false);

/* The opening waits for the first-visit intro screen, which covers the page. */
function useIntroDone() {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const html = document.documentElement;
    const check = () => {
      if (html.getAttribute('data-intro') === 'play') return false;
      setDone(true);
      return true;
    };
    if (check()) return;
    const observer = new MutationObserver(() => {
      if (check()) observer.disconnect();
    });
    observer.observe(html, { attributes: true, attributeFilter: ['data-intro'] });
    return () => observer.disconnect();
  }, []);
  return done;
}

/* A line of type that rises from behind its own baseline, word by word. */
function RisingWords({ text, play, delay = 0 }: { text: string; play?: boolean; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <>
      <span className="sr-only">{text}</span>
      <motion.span
        aria-hidden="true"
        initial="hidden"
        {...(play === undefined
          ? { whileInView: 'shown', viewport: { once: true, margin: '0px 0px -12% 0px' } }
          : { animate: play ? 'shown' : 'hidden' })}
        transition={reduce ? { duration: 0 } : { staggerChildren: 0.07, delayChildren: delay }}
      >
        {text.split(' ').map((word, i, all) => (
          <span key={i}>
            <span className="-mb-[0.2em] inline-block overflow-hidden pb-[0.2em] align-top">
              <motion.span
                className="inline-block"
                variants={{ hidden: { y: '115%' }, shown: { y: '0%' } }}
                transition={{ duration: reduce ? 0 : 1, ease: EASE }}
              >
                {word}
              </motion.span>
            </span>
            {i < all.length - 1 && ' '}
          </span>
        ))}
      </motion.span>
    </>
  );
}

function Fade({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      transition={reduce ? { duration: 0 } : { duration: 0.9, delay, ease: EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* A photo that is uncovered from the bottom up and then drifts slightly inside its frame. */
function DriftPhoto({ src, alt, sizes, position, className = '' }: { src: string; alt: string; sizes: string; position?: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? ['0%', '0%'] : ['-3.5%', '3.5%']);
  // Watched on the outer box: a fully clipped element never counts as in view.
  const seen = useInView(ref, { once: true, amount: 0.15 });
  return (
    <div ref={ref} className={className}>
      <motion.div
        initial={{ clipPath: 'inset(100% 0% 0% 0%)' }}
        animate={{ clipPath: seen ? 'inset(0% 0% 0% 0%)' : 'inset(100% 0% 0% 0%)' }}
        transition={{ duration: reduce ? 0 : 1.3, ease: EASE }}
        className="relative h-full w-full overflow-hidden"
      >
        <motion.div style={{ y }} className="absolute inset-x-0 -inset-y-[4%]">
          <Image src={src} alt={alt} fill sizes={sizes} quality={82} className="object-cover" style={{ objectPosition: position }} />
        </motion.div>
      </motion.div>
    </div>
  );
}

/* The dining room opens from a framed picture to the full width while scrolling. */
function OpeningPhoto({ src, alt }: { src: string; alt: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 95%', 'start 15%'] });
  const side = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [16, 0]);
  const top = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [9, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], reduce ? [1, 1] : [1.1, 1]);
  const clipPath = useMotionTemplate`inset(${top}% ${side}% ${top}% ${side}%)`;
  return (
    <div ref={ref}>
      <motion.div style={{ clipPath }} className="relative h-[440px] overflow-hidden sm:h-[560px] lg:h-[min(84vh,820px)]">
        <motion.div style={{ scale }} className="absolute inset-0">
          <Image src={src} alt={alt} fill sizes="100vw" quality={82} className="object-cover object-[50%_50%] lg:object-[50%_38%]" />
        </motion.div>
      </motion.div>
    </div>
  );
}

/* The coiled pastry turns a few degrees with the scroll. */
function TurningPastry({ src, alt }: { src: string; alt: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const rotate = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [-9, 9]);
  return (
    <div ref={ref} className="relative h-[390px] overflow-hidden sm:h-[560px] lg:h-auto">
      <motion.div style={{ rotate, x: '-50%', y: '-50%' }} className="absolute left-1/2 top-1/2 aspect-[2/3] w-[125%] lg:h-[128%] lg:w-auto lg:min-w-[125%]">
        <Image src={src} alt={alt} fill sizes="(min-width: 1024px) 60vw, 125vw" quality={82} className="object-cover" />
      </motion.div>
    </div>
  );
}

function QuoteWord({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.2, 1]);
  return <motion.span style={{ opacity }}>{children}</motion.span>;
}

/* The line comes into focus word by word at reading pace of the scroll. */
function Quote({ text }: { text: string }) {
  const ref = useRef<HTMLQuoteElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 88%', 'end 52%'] });
  const words = text.split(' ');
  return (
    <blockquote ref={ref} className="mx-auto max-w-[1020px] text-balance text-center font-serif text-[clamp(27px,8.2vw,32px)] leading-tight sm:text-5xl sm:leading-tight">
      {reduce
        ? words.join(' ')
        : words.map((word, i) => (
            <span key={i}>
              <QuoteWord progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>{word}</QuoteWord>
              {i < words.length - 1 && ' '}
            </span>
          ))}
    </blockquote>
  );
}

export default function About() {
  const { t, lang } = useLanguage();
  const reduce = useReducedMotion();
  const ready = useIntroDone();
  const s = (key: string) => t(`aboutStory.${key}`) as string;
  const principles = (t('aboutStory.principles') as Principle[]) ?? [];
  const story = (t('aboutStory.story') as string[]) ?? [];

  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const heroY = useTransform(heroProgress, [0, 1], reduce ? ['0%', '0%'] : ['0%', '14%']);

  return (
    <main className="relative overflow-x-clip bg-[#f6f2ec] text-[#1f1f1f]">
      {/* Opening: the dishes being carried in, with the title on a plain sheet */}
      <section ref={heroRef} className="relative bg-[#f6f2ec] pt-16 sm:pt-[72px] lg:bg-[#EBE6DC] lg:pt-[124px]">
        <div className="relative h-[60svh] min-h-[400px] overflow-hidden sm:h-[64svh] lg:h-[calc(100svh-180px)] lg:ml-auto lg:min-h-[500px] lg:max-h-[960px] lg:w-[62%]">
          <motion.div style={{ y: heroY }} className="absolute inset-0">
            <motion.div
              initial={{ scale: 1.06 }}
              animate={{ scale: ready ? 1 : 1.06 }}
              transition={{ duration: reduce ? 0 : 2.4, ease: EASE }}
              className="absolute inset-0"
            >
              <Image src="/gallery/g-40.jpg" alt={s('alts.bowls')} fill priority sizes="(min-width: 1024px) 62vw, 100vw" quality={82} className="object-cover object-[50%_62%] lg:object-[50%_74%]" />
            </motion.div>
          </motion.div>
        </div>
        <motion.div
          initial={{ y: 28 }}
          animate={{ y: ready ? 0 : 28 }}
          transition={{ duration: reduce ? 0 : 1.1, ease: EASE }}
          className="relative -mt-[88px] mr-[28%] max-[359px]:mr-[8%] bg-[#f6f2ec] px-6 pt-6 sm:mr-[40%] sm:px-10 lg:absolute lg:bottom-0 lg:left-[max(0px,calc((100vw-1280px)/2-16px))] lg:mr-0 lg:mt-0 lg:w-[min(664px,50vw)] lg:px-14 lg:pb-9 lg:pt-11"
        >
          <h1 className="font-serif text-5xl leading-tight sm:text-6xl lg:text-[76px]">
            <RisingWords text={s('title')} play={ready} delay={0.15} />
          </h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: ready ? 1 : 0 }}
            transition={reduce ? { duration: 0 } : { duration: 1.2, delay: 0.7 }}
            className="mt-3 w-[calc(100vw-3rem)] max-w-[620px] text-pretty font-serif text-base leading-relaxed text-[#2b2925] sm:w-[calc(100vw-5rem)] sm:text-lg lg:w-auto"
          >
            {s('intro')}
          </motion.p>
        </motion.div>
      </section>

      {/* Our journey */}
      <section className="mx-auto grid max-w-[1280px] items-center gap-9 px-6 py-16 sm:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)] lg:gap-[110px] lg:py-32">
        <div>
          <h2 className={H2}><RisingWords text={s('journey')} /></h2>
          {story.map((p, i) => (
            <Fade key={p} delay={0.1 + i * 0.12} className="mt-5 lg:mt-7"><p className={BODY}>{p}</p></Fade>
          ))}
        </div>
        <figure>
          <DriftPhoto
            src="/our-story-yassine.jpg"
            alt={t('ourStorySection.imageAlt') as string}
            sizes="(min-width: 1024px) 540px, 100vw"
            position="50% 40%"
            className="aspect-[5/7]"
          />
          <Fade delay={0.35}>
            <figcaption className="flex flex-col gap-1 pt-4 sm:flex-row sm:items-baseline sm:justify-between">
              <span className="font-serif text-lg">{t('ourStorySection.founderName')}</span>
              <span className="text-[11px] uppercase tracking-[0.22em] text-[#7a5a2b]">{t('ourStorySection.founderRole')}</span>
            </figcaption>
          </Fade>
        </figure>
      </section>

      {/* Tradition and comfort */}
      <section>
        <OpeningPhoto src="/gallery/g-39.jpg" alt={s('alts.table')} />
        <div className="mx-auto grid max-w-[1280px] gap-5 px-6 py-16 sm:px-10 lg:grid-cols-2 lg:gap-[110px] lg:py-28">
          <h2 className={H2}><RisingWords text={s('tradTitle')} /></h2>
          <Fade delay={0.15} className="lg:pt-3"><p className={BODY}>{s('trad')}</p></Fade>
        </div>
      </section>

      {/* Culinary philosophy */}
      <section className="grid bg-[#EBE6DC] lg:grid-cols-[43%_minmax(0,1fr)]">
        <TurningPastry src="/gallery/g-32.jpg" alt={s('alts.pastry')} />
        <div className="px-6 py-14 sm:px-10 lg:py-28 lg:pl-[100px] lg:pr-[max(2.5rem,calc((100vw-1200px)/2))]">
          <h2 className={H2}><RisingWords text={s('philTitle')} /></h2>
          <ul className="mt-6 lg:mt-10">
            {principles.map((p, i) => (
              <li key={p.title} className="relative py-6">
                <motion.span
                  aria-hidden="true"
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true, margin: '0px 0px -8% 0px' }}
                  transition={reduce ? { duration: 0 } : { duration: 1.2, delay: i * 0.08, ease: EASE }}
                  className="absolute inset-x-0 top-0 h-px origin-left bg-[#C19A5B]/60"
                />
                <Fade delay={0.12 + i * 0.08}>
                  <h3 className="font-serif text-lg uppercase leading-snug tracking-[0.06em] sm:text-xl">{p.title}</h3>
                  <p className="mt-2 text-pretty text-base leading-relaxed text-[#4a4742]">{p.text}</p>
                </Fade>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Hospitality */}
      <section className="px-6 py-20 sm:px-10 lg:py-40">
        <Quote text={s('quote')} />
      </section>

      {/* The people */}
      <section className="grid items-center bg-[#EBE6DC] lg:grid-cols-2">
        <DriftPhoto
          src="/gallery/g-18.jpg"
          alt={s('alts.tea')}
          sizes="(min-width: 1024px) 50vw, 100vw"
          position="50% 25%"
          className="h-[520px] sm:h-[680px] lg:order-2 lg:h-[860px]"
        />
        <div className="px-6 py-14 sm:px-10 lg:py-0 lg:pl-[max(2.5rem,calc((100vw-1200px)/2))] lg:pr-[100px]">
          <h2 className={H2}><RisingWords text={s('teamTitle')} /></h2>
          <Fade delay={0.15} className="mt-5 lg:mt-7"><p className={BODY}>{s('team')}</p></Fade>
        </div>
      </section>

      {/* Invitation */}
      <section className="flex flex-col items-center px-6 py-20 text-center sm:px-10 lg:py-32">
        <ZelligeStar className="mb-7 h-16 w-16 lg:h-20 lg:w-20" />
        <h2 className={`${H2} max-w-[900px]`}><RisingWords text={s('ctaTitle')} /></h2>
        <Fade delay={0.15} className="mt-4 lg:mt-6"><p className={BODY}>{s('ctaText')}</p></Fade>
        <Fade delay={0.25} className="mt-8 w-full sm:w-auto lg:mt-10">
          <Link
            href={`/${lang}#menu-builder`}
            className="group flex min-h-[60px] w-full items-center justify-center gap-3 rounded-[4px] bg-gradient-to-r from-[#cda769] via-[#C19A5B] to-[#b8905a] px-10 text-xs font-medium uppercase tracking-[0.2em] text-[#1f1f1f] sm:tracking-[0.28em] transition-transform duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7a5a2b] active:scale-[0.98] sm:w-auto"
          >
            {s('ctaButton')}
            <ChevronRight aria-hidden="true" className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-x-1" />
          </Link>
        </Fade>
      </section>
    </main>
  );
}
