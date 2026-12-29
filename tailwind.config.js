/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        studio: {
          bar: '#0f1217',
          panel: '#141820',
          card: '#1c222d',
          hover: '#242c3a',
          border: '#28303e',
          muted: '#8c99ad',
          text: '#e6edf5',
        },
        blueprint: {
          500: '#0ea5e9',
          400: '#38bdf8',
          600: '#0284c7',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
    },
  },
  plugins: [],
};
