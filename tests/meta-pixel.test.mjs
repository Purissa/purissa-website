import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPixelTracker,
  PIXEL_ID,
  publicPath,
  isWhatsAppLink,
} from '../src/metaPixel.js';
function setup() {
  const calls = [],
    scripts = [];
  const win = { fbq: (...args) => calls.push(args) };
  const doc = {
    createElement: () => ({}),
    head: { appendChild: (script) => scripts.push(script) },
  };
  return { tracker: createPixelTracker(win, doc), calls, scripts };
}
test('Pixel waits for consent, initializes once, deduplicates route aliases and hash changes', () => {
  const { tracker, calls, scripts } = setup();
  tracker.navigate('/');
  assert.equal(calls.length, 0);
  tracker.consent(false);
  assert.equal(scripts.length, 0);
  tracker.consent(true);
  assert.equal(scripts.length, 1);
  assert.equal(
    scripts[0].src,
    'https://connect.facebook.net/en_US/fbevents.js',
  );
  assert.deepEqual(
    calls.find((call) => call[0] === 'set'),
    ['set', 'autoConfig', false, PIXEL_ID],
  );
  tracker.navigate('/index.html');
  tracker.navigate('/');
  assert.equal(calls.filter((call) => call[2] === 'PageView').length, 1);
  tracker.navigate('/gallery');
  tracker.navigate('/gallery');
  assert.equal(calls.filter((call) => call[2] === 'PageView').length, 2);
  tracker.navigate('/');
  assert.equal(calls.filter((call) => call[2] === 'PageView').length, 3);
  assert.equal(calls.filter((call) => call[0] === 'init').length, 1);
});
test('Private routes do not load the Pixel or send contact events, even with saved consent', () => {
  const { tracker, calls, scripts } = setup();
  tracker.navigate('/admin-room');
  tracker.consent(true);
  tracker.contact('whatsapp://send?phone=123');
  assert.equal(scripts.length, 0);
  assert.equal(calls.length, 0);
  tracker.navigate('/api/admin/events');
  tracker.navigate('/not-found');
  assert.equal(calls.length, 0);
  tracker.navigate('/events');
  assert.equal(scripts.length, 1);
  tracker.navigate('/admin-room');
  assert.equal(tracker.contact('https://wa.me/123'), false);
  assert.equal(calls.filter((call) => call[2] === 'PageView').length, 1);
});
test('WhatsApp clicks are generic custom events, never leads, and revocation stops subsequent events', () => {
  const { tracker, calls } = setup();
  tracker.navigate('/socials');
  tracker.consent(true);
  assert.equal(tracker.contact('whatsapp://send?phone=123&text=Private'), true);
  assert.equal(tracker.contact('https://www.instagram.com/test'), false);
  assert.deepEqual(calls.at(-1), [
    'trackSingleCustom',
    PIXEL_ID,
    'WhatsAppClick',
    { channel: 'whatsapp' },
  ]);
  tracker.consent(false);
  const count = calls.length;
  tracker.navigate('/faq');
  tracker.contact('https://wa.me/123');
  assert.equal(calls.length, count);
  tracker.consent(true);
  assert.equal(calls.filter((call) => call[0] === 'init').length, 1);
  assert.equal(
    calls.some((call) => ['Lead', 'Purchase', 'Schedule'].includes(call[2])),
    false,
  );
  assert.equal(JSON.stringify(calls).includes('Private'), false);
});
test('Only public routes and exact WhatsApp destinations are eligible', () => {
  assert.equal(publicPath('/gallery.html'), '/gallery');
  assert.equal(publicPath('/admin-room/'), null);
  assert.equal(isWhatsAppLink('https://wa.me.evil.test/123'), false);
  assert.equal(isWhatsAppLink('javascript:alert(1)'), false);
  assert.equal(isWhatsAppLink('https://api.whatsapp.com/send?phone=123'), true);
});

test('Official Instagram and TikTok links send distinct click events without profile URLs or message contents', () => {
  const { tracker, calls } = setup();
  tracker.navigate('/socials');
  const instagram = 'https://www.instagram.com/purissasakyant_jakarta/',
    tiktok = 'https://www.tiktok.com/@purissa.sakyant.jakarta';
  assert.equal(tracker.contact(instagram), false);
  tracker.consent(true);
  assert.equal(tracker.contact(instagram), true);
  assert.deepEqual(calls.at(-1), [
    'trackSingleCustom',
    PIXEL_ID,
    'InstagramClick',
    { channel: 'instagram' },
  ]);
  assert.equal(tracker.contact(tiktok), true);
  assert.deepEqual(calls.at(-1), [
    'trackSingleCustom',
    PIXEL_ID,
    'TikTokClick',
    { channel: 'tiktok' },
  ]);
  assert.equal(
    tracker.contact(
      'https://www.instagram.com.evil.test/purissasakyant_jakarta/',
    ),
    false,
  );
  assert.equal(tracker.contact('https://www.tiktok.com/@someoneelse'), false);
  assert.equal(
    tracker.contact('http://www.instagram.com/purissasakyant_jakarta/'),
    false,
  );
  assert.equal(JSON.stringify(calls).includes('purissasakyant_jakarta'), false);
  assert.equal(
    calls.some((call) =>
      ['InstagramFollow', 'InstagramMessage', 'Lead'].includes(call[2]),
    ),
    false,
  );
  tracker.navigate('/admin-room');
  assert.equal(tracker.contact(instagram), false);
  tracker.navigate('/');
  tracker.consent(false);
  assert.equal(tracker.contact(tiktok), false);
});

test('banner-free tracking preserves an earlier explicit rejection', async () => {
  const { trackingAllowed } = await import('../src/metaPixel.js');
  assert.equal(trackingAllowed(null), true);
  assert.equal(trackingAllowed('accepted'), true);
  assert.equal(trackingAllowed('rejected'), false);
});

test('PageViews include stable readable names and paths without duplicate alias events', () => {
  const { tracker, calls } = setup();
  tracker.consent(true);
  const pages = [
    ['/', 'Beranda'],
    ['/sak-yant', 'Sak Yant & Blessing'],
    ['/gallery', 'Galeri'],
    ['/events', 'Event'],
    ['/faq', 'FAQ'],
    ['/socials', 'Socials & Kontak'],
  ];
  for (const [path, name] of pages) {
    tracker.navigate(path);
    assert.deepEqual(calls.at(-1), [
      'trackSingle',
      PIXEL_ID,
      'PageView',
      { page_name: name, page_path: path },
    ]);
    tracker.navigate(path === '/' ? '/index.html' : path + '.html');
  }
  assert.equal(
    calls.filter((call) => call[2] === 'PageView').length,
    pages.length,
  );
  tracker.navigate('/admin-room');
  assert.equal(
    calls.filter((call) => call[2] === 'PageView').length,
    pages.length,
  );
});
