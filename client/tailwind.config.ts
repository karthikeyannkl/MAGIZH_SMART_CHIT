import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          emerald: 'var(--color-emerald)',
          'emerald-dark': 'var(--color-emerald-dark)',
          'emerald-soft': 'var(--color-emerald-soft)',
          forest: 'var(--color-forest)',
          'forest-light': 'var(--color-forest-light)',
          cta: 'var(--color-cta)',
          'cta-dark': 'var(--color-cta-dark)',
          cream: 'var(--color-cream)',
          surface: 'var(--color-surface)',
          border: 'var(--color-border)',
          ink: 'var(--color-ink)',
          muted: 'var(--color-muted)',
          gold: 'var(--color-gold)',
          'gold-soft': 'var(--color-gold-soft)',
        },
        semantic: {
          success: 'var(--color-success)',
          'success-soft': 'var(--color-success-soft)',
          warning: 'var(--color-warning)',
          'warning-soft': 'var(--color-warning-soft)',
          danger: 'var(--color-danger)',
          'danger-soft': 'var(--color-danger-soft)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'DM Sans', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 61, 50, 0.05), 0 4px 12px rgba(16, 61, 50, 0.03)',
        modal: '0 12px 32px rgba(16, 61, 50, 0.16)',
      },
      borderRadius: {
        control: '10px',
        card: '16px',
        modal: '20px',
      },
    },
  },
  plugins: [],
};

export default config;
