/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: '#0C0D10',
          raised: '#111318',
        },
        surface: {
          DEFAULT: '#15171C',
          inset: '#1B1E25',
        },
        ivory: {
          DEFAULT: '#F3EFE6',
          soft: '#D6D1C6',
          muted: '#9C978E',
          faint: '#7F7B73',
        },
        line: {
          DEFAULT: '#262932',
          strong: '#353946',
        },
        accent: {
          DEFAULT: '#D95D2B',
          hover: '#E46E3D',
          deep: '#A94118',
          soft: 'rgba(217, 93, 43, 0.14)',
        },
        status: {
          ok: '#58A67D',
          'ok-soft': 'rgba(88, 166, 125, 0.14)',
          warn: '#D49B35',
          'warn-soft': 'rgba(212, 155, 53, 0.14)',
          danger: '#DF6459',
          'danger-soft': 'rgba(223, 100, 89, 0.14)',
        },
      },
      fontFamily: {
        display: ['"Instrument Serif"', '"Iowan Old Style"', '"Palatino Linotype"', 'Palatino', 'Georgia', 'serif'],
        sans: ['Inter', '"Segoe UI Variable Text"', '"Segoe UI"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Mono"', 'Consolas', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        'display-xl': ['clamp(2.75rem, 6vw, 5.1rem)', { lineHeight: '0.98', letterSpacing: '-0.022em' }],
        'display-lg': ['clamp(2.25rem, 4.2vw, 3.4rem)', { lineHeight: '1.04', letterSpacing: '-0.018em' }],
        'display-md': ['clamp(1.75rem, 2.8vw, 2.45rem)', { lineHeight: '1.1', letterSpacing: '-0.012em' }],
        eyebrow: ['0.6875rem', { lineHeight: '1', letterSpacing: '0.16em' }],
      },
      boxShadow: {
        card: '0 1px 2px rgba(0,0,0,0.45), 0 12px 28px -16px rgba(0,0,0,0.65)',
        lift: '0 2px 6px rgba(0,0,0,0.5), 0 24px 48px -20px rgba(0,0,0,0.75)',
        inset: 'inset 0 1px 0 rgba(243,239,230,0.04)',
      },
      borderRadius: {
        xl2: '1.15rem',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        rise: {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        breathe: {
          '0%, 100%': { opacity: '0.45' },
          '50%': { opacity: '0.95' },
        },
      },
      animation: {
        rise: 'rise 0.7s cubic-bezier(0.22,1,0.36,1) both',
        breathe: 'breathe 3.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
