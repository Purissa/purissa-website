import { contact } from './data/site.js';
// Public Pixel ID, not a secret. No Conversions API token belongs in browser code.
export const PIXEL_ID = '4150118291916016';
export const CONSENT_KEY = 'purissa-marketing-consent-v1';
const pageNames = Object.freeze({
  '/': 'Beranda',
  '/sak-yant': 'Sak Yant & Blessing',
  '/gallery': 'Galeri',
  '/events': 'Event',
  '/faq': 'FAQ',
  '/socials': 'Socials & Kontak',
});
const publicPaths = new Set(Object.keys(pageNames));
export function publicPath(pathname) {
  const path =
    pathname === '/index.html'
      ? '/'
      : pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  return publicPaths.has(path) ? path : null;
}
export function isWhatsAppLink(href) {
  try {
    const url = new URL(href);
    return (
      url.protocol === 'whatsapp:' ||
      (url.protocol === 'https:' &&
        ['wa.me', 'api.whatsapp.com', 'web.whatsapp.com'].includes(
          url.hostname,
        ))
    );
  } catch {
    return false;
  }
}
export function outboundEvent(href) {
  if (isWhatsAppLink(href))
    return { name: 'WhatsAppClick', channel: 'whatsapp' };
  try {
    const url = new URL(href);
    if (url.protocol !== 'https:') return null;
    const path = url.pathname.replace(/\/$/, '').toLowerCase();
    for (const profile of contact.socialProfiles) {
      const official = new URL(profile.url);
      if (
        url.hostname === official.hostname &&
        path === official.pathname.replace(/\/$/, '').toLowerCase()
      ) {
        if (profile.name === 'Instagram')
          return { name: 'InstagramClick', channel: 'instagram' };
        if (profile.name === 'TikTok')
          return { name: 'TikTokClick', channel: 'tiktok' };
      }
    }
  } catch {}
  return null;
}
export function createPixelTracker(win, doc) {
  let enabled = false,
    initialized = false,
    currentPath = null,
    lastPath = null;
  function boot() {
    if (initialized) return;
    if (!win.fbq) {
      const fbq = function () {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
        else fbq.queue.push(arguments);
      };
      win.fbq = fbq;
      win._fbq = fbq;
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = '2.0';
      fbq.queue = [];
    }
    win.fbq('consent', 'grant');
    win.fbq('set', 'autoConfig', false, PIXEL_ID);
    win.fbq('init', PIXEL_ID);
    const script = doc.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    script.id = 'purissa-meta-pixel';
    doc.head.appendChild(script);
    initialized = true;
  }
  function page() {
    if (!enabled || !currentPath || currentPath === lastPath) return false;
    boot();
    win.fbq('trackSingle', PIXEL_ID, 'PageView', {
      page_name: pageNames[currentPath],
      page_path: currentPath,
    });
    lastPath = currentPath;
    return true;
  }
  return {
    consent(value) {
      const changed = enabled !== value;
      enabled = value;
      if (!enabled) {
        if (initialized) win.fbq('consent', 'revoke');
        lastPath = null;
      } else {
        if (changed && initialized) win.fbq('consent', 'grant');
        page();
      }
    },
    navigate(pathname) {
      currentPath = publicPath(pathname);
      if (!currentPath) lastPath = null;
      return page();
    },
    contact(href) {
      if (!enabled || !currentPath) return false;
      const event = outboundEvent(href);
      if (!event) return false;
      boot();
      win.fbq('trackSingleCustom', PIXEL_ID, event.name, {
        channel: event.channel,
      });
      return true;
    },
  };
}
let browserTracker;
export function getPixelTracker() {
  return (browserTracker ||= createPixelTracker(window, document));
}

// Preserve a visitor's previous explicit opt-out when the banner is absent.
export function trackingAllowed(savedChoice) {
  return savedChoice !== 'rejected';
}
