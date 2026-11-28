// Shared between the server layout (inline boot script) and IntroLoader.
export const INTRO_SESSION_KEY = 'lila-intro-seen';

// Runs before the intro overlay paints. Marks <html data-intro="skip"> once the
// intro has been seen this browser session (CSS then hides it), else "play".
export const INTRO_BOOT_SCRIPT = `(function(){var d=document.documentElement;try{if(sessionStorage.getItem('${INTRO_SESSION_KEY}')){d.setAttribute('data-intro','skip');return}sessionStorage.setItem('${INTRO_SESSION_KEY}','1')}catch(e){}d.setAttribute('data-intro','play')})();`;
