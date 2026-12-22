/**
 * Theme colours are CSS variables holding hex values, which Tailwind cannot
 * fade on its own — so `bg-surface/80` used to produce no colour at all. Mixing
 * with transparent by `<alpha-value>` makes opacity modifiers work, and is the
 * plain colour when there is no modifier.
 */
const withAlpha = (name) => `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: withAlpha('--bg'),
        surface: withAlpha('--surface'),
        'surface-2': withAlpha('--surface-2'),
        foreground: withAlpha('--text'),
        muted: withAlpha('--muted'),
        border: withAlpha('--border'),

        primary: withAlpha('--primary'),
        'primary-fg': withAlpha('--primary-fg'),
        'primary-soft': withAlpha('--primary-soft'),
        'primary-soft-fg': withAlpha('--primary-soft-fg'),

        success: withAlpha('--success'),
        'success-fg': withAlpha('--success-fg'),
        'success-soft': withAlpha('--success-soft'),
        'success-soft-fg': withAlpha('--success-soft-fg'),

        info: withAlpha('--info'),
        'info-fg': withAlpha('--info-fg'),
        'info-soft': withAlpha('--info-soft'),
        'info-soft-fg': withAlpha('--info-soft-fg'),

        warn: withAlpha('--warn'),
        'warn-fg': withAlpha('--warn-fg'),
        'warn-soft': withAlpha('--warn-soft'),
        'warn-soft-fg': withAlpha('--warn-soft-fg'),

        pink: withAlpha('--pink'),
        'pink-fg': withAlpha('--pink-fg'),
        'pink-soft': withAlpha('--pink-soft'),
        'pink-soft-fg': withAlpha('--pink-soft-fg'),

        danger: withAlpha('--danger'),
        'danger-fg': withAlpha('--danger-fg'),
        'danger-soft': withAlpha('--danger-soft'),
        'danger-soft-fg': withAlpha('--danger-soft-fg'),
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: {
        card: '14px',
        panel: '16px',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        lift: 'var(--shadow-lift)',
      },
      keyframes: {
        rise: {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        sheen: { to: { backgroundPosition: '250% 0' } },
        drift1: { to: { transform: 'translate(-50px, 40px) scale(1.15)' } },
        drift2: { to: { transform: 'translate(60px, -30px) scale(1.1)' } },
        drift3: { to: { transform: 'translate(-40px, -45px) scale(1.2)' } },
        floatUp: {
          from: { opacity: '1', transform: 'translateY(0)' },
          to: { opacity: '0', transform: 'translateY(-22px)' },
        },
        softPulse: { '0%,100%': { opacity: '1' }, '50%': { opacity: '.35' } },
        // Slow up-and-down drift for the landing's floating app pieces; keeps
        // each piece's own tilt (--tilt) while it moves.
        bob: {
          '0%,100%': { transform: 'translateY(0) rotate(var(--tilt, 0deg))' },
          '50%': { transform: 'translateY(-10px) rotate(var(--tilt, 0deg))' },
        },
        pop: {
          '0%': { transform: 'scale(.8)' },
          '60%': { transform: 'scale(1.08)' },
          '100%': { transform: 'scale(1)' },
        },
      },
      animation: {
        rise: 'rise .55s cubic-bezier(.2,.7,.3,1) backwards',
        sheen: 'sheen 7s linear infinite',
        drift1: 'drift1 14s ease-in-out infinite alternate',
        drift2: 'drift2 17s ease-in-out infinite alternate',
        drift3: 'drift3 20s ease-in-out infinite alternate',
        floatUp: 'floatUp .9s ease-out forwards',
        softPulse: 'softPulse 1.6s ease-in-out infinite',
        pop: 'pop .25s ease-out',
        bob: 'bob 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
