/**
 * Counts one page view for the owner dashboard (POST /api/hit). First-party, no cookie, nothing stored on the
 * device. Sent once the page has loaded, so it never competes with the page itself. Not sent when the browser
 * asks not to be tracked, or on a device the owner has marked in the dashboard (localStorage pk-notrack).
 */
const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
let skip = nav.doNotTrack === '1' || nav.globalPrivacyControl === true;
try {
  skip ||= localStorage.getItem('pk-notrack') === '1';
} catch {}

if (!skip && location.protocol === 'https:') {
  const send = () =>
    fetch('/api/hit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ p: location.pathname, r: document.referrer }),
      keepalive: true,
      credentials: 'same-origin',
    }).catch(() => {});
  if (document.readyState === 'complete') setTimeout(send, 0);
  else addEventListener('load', () => setTimeout(send, 0), { once: true });
}
