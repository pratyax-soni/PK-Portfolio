/**
 * Small notifications, top-left under the header, that close themselves after a countdown.
 * - The countdown pauses while the pointer is over a toast or focus is inside it (WCAG 2.2.1: timing adjustable),
 *   and every toast has a close button.
 * - Errors are announced at once (role="alert"); others politely (role="status").
 * - Created on first use, so pages that never show one pay nothing. Styles live in global.css (.toast*).
 */
export type ToastKind = 'error' | 'success' | 'info';

const ICONS: Record<ToastKind, string> = {
  error: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.2v.3"/>',
  success: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16 9.6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.3"/>',
};

let stack: HTMLElement | null = null;
function getStack(): HTMLElement {
  if (stack && document.body.contains(stack)) return stack;
  stack = document.createElement('div');
  stack.className = 'toast-stack';
  document.body.appendChild(stack);
  return stack;
}

export function showToast(text: string, { kind = 'info', seconds = kind === 'error' ? 8 : 5 }: { kind?: ToastKind; seconds?: number } = {}) {
  const root = getStack();
  // One message at a time per kind: a repeat replaces the old one rather than piling up.
  root.querySelectorAll<HTMLElement>(`.toast[data-kind="${kind}"]`).forEach((t) => t.remove());

  const el = document.createElement('div');
  el.className = 'toast zone-dark';
  el.dataset.kind = kind;
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  el.innerHTML = `
    <svg class="toast-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">${ICONS[kind]}</svg>
    <p class="toast-text"></p>
    <button type="button" class="toast-close" aria-label="Close notification">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>
    <div class="toast-timer" aria-hidden="true"><span class="toast-bar"></span><span class="toast-secs"></span></div>`;
  el.querySelector('.toast-text')!.textContent = text; // never innerHTML: messages can contain visitor input
  root.appendChild(el);

  const bar = el.querySelector<HTMLElement>('.toast-bar')!;
  const secs = el.querySelector<HTMLElement>('.toast-secs')!;
  const total = seconds * 1000;
  let left = total;
  let last = performance.now();
  let paused = false;
  let raf = 0;

  const close = () => {
    cancelAnimationFrame(raf);
    el.classList.add('is-leaving');
    const done = () => el.remove();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) done();
    else setTimeout(done, 200);
  };
  const tick = (now: number) => {
    if (!paused) left -= now - last;
    last = now;
    if (left <= 0) return close();
    bar.style.transform = `scaleX(${left / total})`;
    secs.textContent = `${Math.ceil(left / 1000)}s`;
    raf = requestAnimationFrame(tick);
  };

  const pause = () => (paused = true);
  const resume = () => {
    if (!el.matches(':hover') && !el.contains(document.activeElement)) paused = false;
  };
  el.addEventListener('pointerenter', pause);
  el.addEventListener('pointerleave', resume);
  el.addEventListener('focusin', pause);
  el.addEventListener('focusout', () => setTimeout(resume));
  el.querySelector('.toast-close')!.addEventListener('click', close);
  el.addEventListener('keydown', (e) => e.key === 'Escape' && close());

  raf = requestAnimationFrame(tick);
  return close;
}
