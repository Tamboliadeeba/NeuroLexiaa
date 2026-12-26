/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        dyslexic: ['"OpenDyslexic"', 'sans-serif'],
        atkinson: ['"Atkinson Hyperlegible"', 'sans-serif'],
        devanagari: ['"Noto Sans Devanagari"', 'sans-serif'],
      },
      colors: {
        // Space palette — mapped to CSS vars in globals.css
        space: {
          bg: 'var(--color-bg)',
          surface: 'var(--color-surface)',
          accent: 'var(--color-accent)',
          highlight: 'var(--color-highlight)',
          text: 'var(--color-text)',
          error: 'var(--color-error)',
          success: 'var(--color-success)',
        },
      },
    },
  },
  plugins: [],
};
