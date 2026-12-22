/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Fixed warm-paper ramp for the public pages. Text roles: ink, ink-2, ink-3.
        paper: {
          DEFAULT: '#f7f4ee',
          card: '#fdfbf7',
          raised: '#efe9df',
        },
        ink: {
          DEFAULT: 'rgb(31 27 22 / <alpha-value>)',
          2: '#5e554a',
          3: '#736a5e',
        },
        // The one accent: field green. White text on it is 6.5:1.
        field: {
          DEFAULT: '#2d6a2f',
          hover: '#255a27',
          soft: '#e7eddf',
        },
        // Red earth, only inside the hero's booking card.
        earth: '#a4502c',

        'brand-dark': 'var(--brand-dark)',
        primary: {
          DEFAULT: 'var(--brand)',
          container: 'var(--primary-container)',
          fixed: 'var(--primary-fixed)',
          'fixed-dim': 'var(--primary-fixed-dim)',
        },
        secondary: {
          DEFAULT: 'var(--brand-accent)',
          container: 'var(--secondary-container)',
          fixed: 'var(--secondary-fixed)',
        },
        tertiary: {
          DEFAULT: 'var(--tertiary)',
          container: 'var(--tertiary-container)',
        },
        surface: {
          DEFAULT: 'var(--background)',
          container: 'var(--surface-container)',
          'container-low': 'var(--surface-container-low)',
          'container-high': 'var(--surface-container-high)',
          'container-highest': 'var(--surface-container-highest)',
          bright: 'var(--background)',
          dim: 'var(--surface-dim)',
          variant: 'var(--surface-variant)',
        },
        'on-surface': 'var(--foreground)',
        'on-surface-variant': 'var(--on-surface-variant)',
        'on-primary': 'var(--on-primary)',
        'on-primary-container': 'var(--brand-light)',
        outline: 'var(--outline)',
        'outline-variant': 'var(--outline-variant)',
        'inverse-surface': 'var(--inverse-surface)',
      },
      fontFamily: {
        // System fonts after the web font so Devanagari, Telugu, Tamil and the rest render.
        sans: ['var(--font-sans)', 'system-ui', '-apple-system', 'Segoe UI', 'Noto Sans', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
}
