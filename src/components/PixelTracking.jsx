import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  CONSENT_KEY,
  getPixelTracker,
  publicPath,
  trackingAllowed,
} from '../metaPixel.js';
function enabled() {
  try {
    return trackingAllowed(localStorage.getItem(CONSENT_KEY));
  } catch {
    return true;
  }
}
export default function PixelTracking() {
  const { pathname } = useLocation();
  useEffect(() => {
    const tracker = getPixelTracker();
    tracker.navigate(pathname);
    tracker.consent(enabled());
    const sync = () => tracker.consent(enabled());
    window.addEventListener('storage', sync);
    const click = (event) => {
      const link = event.target.closest?.('a[href]');
      if (link && publicPath(pathname)) tracker.contact(link.href);
    };
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('storage', sync);
      document.removeEventListener('click', click, true);
    };
  }, [pathname]);
  return null;
}
