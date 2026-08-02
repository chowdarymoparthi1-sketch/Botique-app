/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        gold: {
          DEFAULT: '#F0A500',
          50:  '#FFF8E6',
          100: '#FFEDB3',
          200: '#FFD966',
          300: '#F5C230',
          400: '#F0A500',
          500: '#D4900A',
          600: '#B87A00',
        },
        dark: {
          bg:     '#191919',
          card:   '#242424',
          card2:  '#2E2E2E',
          border: '#333333',
          muted:  '#888888',
        },
      },
    },
  },
  plugins: [],
};
