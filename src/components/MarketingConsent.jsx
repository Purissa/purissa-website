import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CONSENT_KEY, getPixelTracker, publicPath } from '../metaPixel.js';
function storedChoice() {
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return ['accepted', 'rejected'].includes(value) ? value : null;
  } catch {
    return null;
  }
}
export function openCookieSettings() {
  window.dispatchEvent(new Event('purissa:cookie-settings'));
}
export default function MarketingConsent() {
  const { pathname } = useLocation();
  const [choice, setChoice] = useState(storedChoice),
    [open, setOpen] = useState(false);
  const visible = Boolean(publicPath(pathname));
  useEffect(() => {
    const tracker = getPixelTracker();
    tracker.navigate(pathname);
    tracker.consent(choice === 'accepted');
  }, [pathname, choice]);
  useEffect(() => {
    const show = () => setOpen(true);
    const sync = (event) => {
      if (event.key === CONSENT_KEY) {
        setChoice(storedChoice());
        setOpen(false);
      }
    };
    window.addEventListener('purissa:cookie-settings', show);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('purissa:cookie-settings', show);
      window.removeEventListener('storage', sync);
    };
  }, []);
  useEffect(() => {
    if (!visible) return;
    const click = (event) => {
      const link = event.target.closest?.('a[href]');
      if (link) getPixelTracker().contact(link.href);
    };
    document.addEventListener('click', click, true);
    return () => document.removeEventListener('click', click, true);
  }, [visible]);
  function choose(value) {
    getPixelTracker().consent(value === 'accepted');
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch {}
    setChoice(value);
    setOpen(false);
  }
  if (!visible || (!open && choice)) return null;
  return (
    <section
      className="marketing-consent"
      aria-label="Pilihan cookie pemasaran"
    >
      <div>
        <h2>Cookie pemasaran</h2>
        <p>
          Dengan izin Anda, Meta Pixel mengukur kunjungan halaman dan klik
          WhatsApp, Instagram, dan TikTok untuk membantu kami memahami kinerja
          iklan. Anda tetap dapat menggunakan website tanpa mengizinkannya.
        </p>
        <p className="consent-note">
          Pilihan dapat diubah melalui Pengaturan cookie di footer.
        </p>
      </div>
      <div className="consent-actions">
        <button onClick={() => choose('rejected')}>Tolak</button>
        <button onClick={() => choose('accepted')}>Izinkan</button>
        {open && choice && (
          <button onClick={() => setOpen(false)}>Tutup</button>
        )}
      </div>
    </section>
  );
}
