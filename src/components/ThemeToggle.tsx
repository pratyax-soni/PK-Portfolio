import { useEffect, useState } from 'react';

type Pref = 'light' | 'dark' | 'system';

const options: { value: Pref; label: string; icon: React.ReactNode }[] = [
  {
    value: 'light',
    label: 'Light theme',
    icon: (
      <svg
        viewBox="0 0 20 20"
        width="16"
        height="16"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      >
        <circle cx="10" cy="10" r="3.5" />
        <path d="M10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1.1 1.1M14.6 14.6l1.1 1.1M4.3 15.7l1.1-1.1M14.6 5.4l1.1-1.1" />
      </svg>
    ),
  },
  {
    value: 'dark',
    label: 'Dark theme',
    icon: (
      <svg
        viewBox="0 0 20 20"
        width="16"
        height="16"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      >
        <path d="M16 12.5A6.5 6.5 0 0 1 7.5 4a6.5 6.5 0 1 0 8.5 8.5Z" />
      </svg>
    ),
  },
  {
    value: 'system',
    label: 'Match device theme',
    icon: (
      <svg
        viewBox="0 0 20 20"
        width="16"
        height="16"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="14" height="9.5" rx="1.5" />
        <path d="M7.5 16.5h5M10 13.5v3" strokeLinecap="round" />
      </svg>
    ),
  },
];

function readPref(): Pref {
  const p = document.documentElement.dataset.themePref;
  return p === 'light' || p === 'dark' ? p : 'system';
}

function applyPref(pref: Pref) {
  const root = document.documentElement;
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.themePref = pref;
  try {
    localStorage.setItem('theme', pref);
  } catch {
    /* storage blocked: the choice lasts for this page only */
  }
}

/**
 * Light / dark / system switch. The inline script in BaseLayout sets the theme before paint;
 * this island only changes it. The pressed style comes from html[data-theme-pref] in CSS,
 * so the right button looks selected even before hydration.
 */
export default function ThemeToggle() {
  const [pref, setPref] = useState<Pref | null>(null);

  useEffect(() => {
    setPref(readPref());
  }, []);

  return (
    <div role="group" aria-label="Colour theme" className="theme-toggle">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          data-value={o.value}
          aria-label={o.label}
          aria-pressed={pref === null ? undefined : pref === o.value}
          title={o.label}
          onClick={() => {
            applyPref(o.value);
            setPref(o.value);
          }}
        >
          {o.icon}
        </button>
      ))}
    </div>
  );
}
