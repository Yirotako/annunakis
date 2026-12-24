/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: { colors: { bg: 'var(--c-bg)', card: 'var(--c-card)', brand: 'var(--c-primary)', ink: 'var(--c-text)' }, fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] } } },
  plugins: [],
};
