/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: 'var(--bg)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        foreground: 'var(--text)',
        muted: 'var(--muted)',
        border: 'var(--border)',

        primary: 'var(--primary)',
        'primary-fg': 'var(--primary-fg)',
        'primary-soft': 'var(--primary-soft)',
        'primary-soft-fg': 'var(--primary-soft-fg)',

        success: 'var(--success)',
        'success-fg': 'var(--success-fg)',
        'success-soft': 'var(--success-soft)',
        'success-soft-fg': 'var(--success-soft-fg)',

        info: 'var(--info)',
        'info-fg': 'var(--info-fg)',
        'info-soft': 'var(--info-soft)',
        'info-soft-fg': 'var(--info-soft-fg)',

        warn: 'var(--warn)',
        'warn-fg': 'var(--warn-fg)',
        'warn-soft': 'var(--warn-soft)',
        'warn-soft-fg': 'var(--warn-soft-fg)',

        pink: 'var(--pink)',
        'pink-fg': 'var(--pink-fg)',
        'pink-soft': 'var(--pink-soft)',
        'pink-soft-fg': 'var(--pink-soft-fg)',

        danger: 'var(--danger)',
        'danger-fg': 'var(--danger-fg)',
        'danger-soft': 'var(--danger-soft)',
        'danger-soft-fg': 'var(--danger-soft-fg)',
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
      },
    },
  },
  plugins: [],
}
