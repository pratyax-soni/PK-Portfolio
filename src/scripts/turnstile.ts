/**
 * Loads Cloudflare Turnstile's script once per page, on demand (never on page load), for the contact form and the
 * chat. Both call this, so a page that has both never loads it twice.
 */
export type Turnstile = {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id?: string): void;
  remove(id?: string): void;
};

const w = window as unknown as { turnstile?: Turnstile };
let loading: Promise<Turnstile> | undefined;

export function loadTurnstileApi(): Promise<Turnstile> {
  if (w.turnstile) return Promise.resolve(w.turnstile);
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => (w.turnstile ? resolve(w.turnstile) : reject(new Error('turnstile')));
    s.onerror = () => {
      loading = undefined; // allow a later retry
      reject(new Error('turnstile'));
    };
    document.head.appendChild(s);
  });
  return loading;
}
