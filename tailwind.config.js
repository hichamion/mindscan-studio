/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Cairo', 'Tajawal', 'system-ui', 'sans-serif'],
        ar: ['Cairo', 'Tajawal', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#effefb', 100: '#c8fff4', 200: '#91feea', 300: '#53f5dc',
          400: '#1fe0c8', 500: '#06c4b0', 600: '#029e90', 700: '#077e74',
          800: '#0b635d', 900: '#0e524d', 950: '#003230',
        },
      },
      boxShadow: {
        glass: '0 8px 32px -8px rgba(15, 23, 42, 0.12)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: { 'fade-in': 'fade-in .2s ease-out' },
    },
  },
  plugins: [],
}
