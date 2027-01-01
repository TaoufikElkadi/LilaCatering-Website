'use client';

import { useRef, useEffect, useState } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import imageLoader from '@/lib/image-loader';
import { useLanguage } from './LanguageProvider';

// Inline, language-aware micro-copy for the hero / reservation bar.
const L = {
  tagline: {
    nl: ['Authentieke Marokkaanse', 'keuken & gastvrijheid'],
    en: ['Authentic Moroccan', 'cuisine & hospitality'],
    fr: ['Cuisine marocaine', 'authentique & hospitalité'],
  },
  date: { nl: 'Datum', en: 'Date', fr: 'Date' },
  guests: { nl: 'Aantal gasten', en: 'Guests', fr: 'Convives' },
  eventType: { nl: 'Type evenement', en: 'Event type', fr: "Type d'événement" },
  reserve: { nl: 'Reserveren', en: 'Reserve', fr: 'Réserver' },
  cta: { nl: 'Reserveer uw evenement', en: 'Book your event', fr: 'Réservez votre événement' },
  eventOptions: {
    nl: ['Bruiloft', 'Privédiner', 'Zakelijk evenement', 'Feest'],
    en: ['Wedding', 'Private dinner', 'Corporate event', 'Celebration'],
    fr: ['Mariage', 'Dîner privé', 'Événement pro', 'Fête'],
  },
} as const;

const MUSIC_VOLUME = 0.45;
const POSTER = '/hero-reel-poster-v4.jpg';

/**
 * True when the visitor has asked for less data, or is on a radio too slow to
 * justify multi-megabyte decoration. Gates the hero video (and with it the music).
 */
function prefersLightData(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g' || conn.effectiveType === '3g';
}

export default function Hero() {
  const { lang } = useLanguage();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isVideoLoaded, setIsVideoLoaded] = useState(false);
  const [enableVideo, setEnableVideo] = useState(false);
  // Phones opt into music through the speaker button. Keep the existing
  // first-interaction behaviour for the desktop reel.
  const [soundOn, setSoundOn] = useState(true);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  // Set once the visitor has interacted: unmuting before that would make the
  // browser pause the video.
  const activatedRef = useRef(false);

  // Returns whether the video is now audibly playing. If the browser refuses
  // to play unmuted (no activation it recognises), fall back to muted playback
  // so the visuals never stall, and report false so the next gesture retries.
  const applySound = async (): Promise<boolean> => {
    const video = videoRef.current;
    if (!video) return false;
    video.volume = MUSIC_VOLUME;
    const wantSound = soundOnRef.current && activatedRef.current;
    video.muted = !wantSound;
    try {
      await video.play();
      return wantSound;
    } catch {
      video.muted = true;
      video.play().catch(() => { /* still awaiting a gesture */ });
      return false;
    }
  };

  useEffect(() => {
    if (window.matchMedia('(max-width: 1023px)').matches) {
      soundOnRef.current = false;
      setSoundOn(false);
      return;
    }
    // Only events browsers accept as activation for audio: Safari ignores
    // pointerdown/touchstart, so click/touchend/keydown are the reliable ones.
    // Scrolling is not activation at all. Listeners stay until sound starts.
    const events = ['click', 'touchend', 'keydown'] as const;
    const onInteract = async () => {
      activatedRef.current = true;
      if (!soundOnRef.current) return detach();
      if (await applySound()) detach();
    };
    const detach = () => events.forEach((e) => document.removeEventListener(e, onInteract));
    events.forEach((e) => document.addEventListener(e, onInteract));
    return detach;
  }, []);

  const toggleSound = () => {
    activatedRef.current = true;
    soundOnRef.current = !soundOnRef.current;
    setSoundOn(soundOnRef.current);
    applySound();
  };

  useEffect(() => {
    if (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    // On Save-Data or a slow radio the poster alone is the better hero, so the
    // video never starts downloading. Everyone else gets it straight away.
    if (!prefersLightData()) setEnableVideo(true);
  }, []);

  useEffect(() => {
    if (!enableVideo) return;
    const video = videoRef.current;
    if (!video) return;

    // Muted unless the visitor already interacted before the video mounted.
    video.volume = MUSIC_VOLUME;
    video.muted = !(soundOnRef.current && activatedRef.current);
    video.playsInline = true;
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');
    video.setAttribute('x5-playsinline', 'true');

    const mobile = window.matchMedia('(max-width: 1023px)');
    let inView = true;
    const playVideo = async () => {
      if (document.hidden || (mobile.matches && !inView)) return;
      try {
        await video.play();
      } catch {
        /* autoplay may be blocked; resumes on interaction */
      }
    };

    // Only reveal the video once it is actually playing. If autoplay is
    // blocked (iOS Low Power Mode, data saver) it stays hidden over the
    // poster, so the native play-button overlay never shows.
    const handleLoadedData = () => playVideo();
    const handleCanPlay = () => playVideo();
    const handlePlaying = () => setIsVideoLoaded(true);

    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => {
        inView = entry.isIntersecting;
        if (inView && video.paused) playVideo();
        if (!inView && mobile.matches) video.pause();
      }),
      { threshold: 0.1 }
    );
    observer.observe(video);

    if (!video.paused) setIsVideoLoaded(true);
    else if (video.readyState >= 3) playVideo();

    // The video carries music now, so it must not keep playing in a hidden tab.
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (video.paused) playVideo();
      } else {
        video.pause();
      }
    };
    const handleInteraction = () => {
      if (video.paused) playVideo();
    };

    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('loadeddata', handleLoadedData);
    video.addEventListener('playing', handlePlaying);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('touchstart', handleInteraction, { once: true });
    document.addEventListener('touchmove', handleInteraction, { once: true });
    document.addEventListener('click', handleInteraction, { once: true });

    return () => {
      observer.disconnect();
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('loadeddata', handleLoadedData);
      video.removeEventListener('playing', handlePlaying);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('touchstart', handleInteraction);
      document.removeEventListener('touchmove', handleInteraction);
      document.removeEventListener('click', handleInteraction);
    };
  }, [enableVideo]);

  const tagline = L.tagline[lang];
  const eventOptions = L.eventOptions[lang];

  return (
    // Whole pixels on phones: with a fraction Chrome counts the film as a larger
    // picture than the poster and reports the page's main image (LCP) seconds late.
    <section data-hero className="relative h-[92svh] max-lg:h-[round(down,92svh,1px)] min-h-[480px] lg:h-[118vh] lg:min-h-[780px] w-full overflow-hidden bg-[#ebe6dc] sm:bg-black text-white">
      {/* The hero ends with a hard edge on the next section. */}
      <div className="absolute inset-0 bg-black">
        <Image
          src={POSTER}
          alt=""
          aria-hidden="true"
          fill
          priority
          fetchPriority="high"
          sizes="(max-width: 639px) 160vw, 100vw"
          quality={70}
          className="object-cover"
        />
        {enableVideo && (
          <video
            ref={videoRef}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
              isVideoLoaded ? 'opacity-100' : 'opacity-0'
            }`}
            // The file the image above has already loaded, so it costs nothing extra.
            poster={imageLoader({ src: POSTER, width: 1920 })}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            disablePictureInPicture
            controls={false}
            style={{ pointerEvents: 'none' }}
          >
            {/* Lila's own reel in full HD. It opens on the hall with the round table,
                the same frame as the poster. AV1 first (smaller, same quality),
                H.264 for browsers without it. */}
            <source src="/hero-reel-v4-av1.mp4" type='video/mp4; codecs="av01.0.08M.10, mp4a.40.2"' />
            <source src="/hero-reel-v4.mp4" type='video/mp4; codecs="avc1.640032, mp4a.40.2"' />
          </video>
        )}
        {/* No overall tint — only soft top/bottom gradients so the nav, tagline
            and reservation bar stay legible over the video. */}
        <div className="absolute inset-x-0 top-0 h-40 sm:h-52 bg-gradient-to-b from-black/50 to-transparent pointer-events-none" />
      </div>

      {/* Soft focal glow behind the logo so it stays legible over bright video
          frames, without tinting the whole video. */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 lg:top-[42%] -translate-x-1/2 -translate-y-1/2 w-full h-full lg:w-[760px] lg:h-[620px] lg:max-w-[92vw] bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.45),rgba(0,0,0,0.2)_45%,transparent_70%)]" />

      {isVideoLoaded && (
        <button
          type="button"
          onClick={toggleSound}
          aria-label={{ nl: 'Geluid', en: 'Sound', fr: 'Son' }[lang]}
          aria-pressed={soundOn}
          className="absolute z-20 bottom-[6.25rem] right-5 lg:bottom-auto lg:top-[calc(100vh-9rem)] lg:right-6 flex items-center justify-center w-11 h-11 rounded-full bg-black/40 backdrop-blur-sm border border-white/30 text-white/90 hover:bg-black/60 hover:border-white/50 transition-colors"
        >
          {soundOn ? <Volume2 className="w-[18px] h-[18px]" /> : <VolumeX className="w-[18px] h-[18px]" />}
        </button>
      )}

      {/* Foreground: the FIRST viewport holds the centered logo + reservation bar
          (so the bar is always fully visible); the section itself runs on below
          the fold, where the video dissolves into the next section's cream. */}
      <div className="relative z-10 h-full lg:h-screen flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center pt-14 lg:pt-0 text-center px-5 lg:px-6">
        {/* Location / tagline */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="space-y-1.5 sm:space-y-1 text-[clamp(10px,2.85vw,12px)] lg:text-[11px] uppercase tracking-[0.27em] lg:tracking-[0.42em] text-white/90 sm:text-white/85 [text-shadow:0_1px_14px_rgba(0,0,0,0.55)] sm:[text-shadow:none]"
        >
          {tagline.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </motion.div>

        {/* Full logo — LCP element */}
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.1 }}
          className="mt-5 lg:mt-8"
        >
          <Image
            src="/logo-full.png"
            alt="Lila Catering"
            width={937}
            height={1016}
            priority
            sizes="(max-width: 1023px) clamp(128px, 23svh, 220px), 300px"
            className="w-[clamp(128px,23svh,220px)] lg:w-[300px] h-auto drop-shadow-[0_10px_34px_rgba(0,0,0,0.5)]"
          />
        </motion.div>
      </div>

        {/* Reservation bar — pinned to the bottom of the first viewport */}
        <div className="px-5 sm:px-6 lg:px-10 pb-6 lg:pb-8">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.25 }}
          className="relative max-w-5xl mx-auto"
        >
          {/* Mobile: a single clean CTA (the full builder collects the details) */}
          <a
            href="#menu-builder"
            className="lg:hidden group/cta relative flex items-center justify-center gap-2.5 w-full min-h-[60px] rounded-[4px] bg-gradient-to-r from-[#cda769] via-[#C19A5B] to-[#b8905a] text-[#1f1f1f] px-4 text-center text-[clamp(11px,3.3vw,14px)] uppercase tracking-[0.14em] font-medium shadow-[0_18px_44px_-16px_rgba(193,154,91,0.85)] active:scale-[0.98] transition-transform"
          >
            <span className="pointer-events-none absolute inset-[5px] rounded-[3px] border border-white/30" />
            <span className="relative">{L.cta[lang]}</span>
            <svg className="relative w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </a>

          {/* Desktop: full reservation bar */}
          <div className="hidden lg:flex bg-white rounded-[4px] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.55)] md:flex-row md:items-stretch overflow-hidden">
            {/* Field: Date */}
            <label className="flex-1 flex flex-col justify-center px-6 py-4 border-b md:border-b-0 md:border-r border-[#e7ddcb] cursor-pointer">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#a8824a] mb-1.5">{L.date[lang]}</span>
              <input
                type="date"
                className="w-full bg-transparent text-sm font-serif text-[#1f1f1f] outline-none cursor-pointer"
              />
            </label>

            {/* Field: Guests */}
            <label className="flex-1 flex flex-col justify-center px-6 py-4 border-b md:border-b-0 md:border-r border-[#e7ddcb] cursor-pointer">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#a8824a] mb-1.5">{L.guests[lang]}</span>
              <select className="w-full bg-transparent text-sm font-serif text-[#1f1f1f] outline-none cursor-pointer appearance-none">
                {['40', '60', '100', '150', '250+'].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>

            {/* Field: Event type */}
            <label className="flex-1 flex flex-col justify-center px-6 py-4 border-b md:border-b-0 md:border-r border-[#e7ddcb] cursor-pointer">
              <span className="text-[10px] uppercase tracking-[0.25em] text-[#a8824a] mb-1.5">{L.eventType[lang]}</span>
              <select className="w-full bg-transparent text-sm font-serif text-[#1f1f1f] outline-none cursor-pointer appearance-none">
                {eventOptions.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </label>

            {/* Reserve button */}
            <a
              href="#menu-builder"
              className="group/res flex items-center justify-center gap-2 px-10 md:px-12 py-5 md:py-0 bg-gradient-to-r from-[#cda769] via-[#C19A5B] to-[#b8905a] text-[#1f1f1f] text-xs uppercase tracking-[0.28em] font-medium transition-all duration-300 hover:tracking-[0.32em]"
            >
              {L.reserve[lang]}
              <svg className="w-4 h-4 transition-transform duration-300 group-hover/res:translate-x-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </a>
          </div>
        </motion.div>
        </div>
      </div>
    </section>
  );
}
