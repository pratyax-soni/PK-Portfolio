/**
 * A thin accent bar across the top while the next page loads, so a tap on a slow connection visibly
 * did something. Pages are ordinary navigations (no client router), so the bar starts on a same-site link
 * click and disappears when the browser shows the new page. Returning via Back (bfcache) hides it again.
 * Transform + opacity only; with reduced motion it simply appears without growing.
 */
const bar = document.createElement('div');
bar.className = 'nav-progress';
bar.setAttribute('aria-hidden', 'true');
document.body.appendChild(bar);

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element | null)?.closest?.('a');
  if (!a || a.target || a.hasAttribute('download')) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return;
  // Same page (only the #hash changes): no load to wait for.
  if (url.pathname === location.pathname && url.search === location.search) return;
  if (/\.(xml|txt|pdf|png|svg|webp|avif)$/i.test(url.pathname)) return;
  bar.classList.add('is-loading');
});

window.addEventListener('pageshow', () => {
  bar.classList.remove('is-loading');
});
