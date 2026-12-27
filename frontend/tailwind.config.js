/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#080D18',
          900: '#111A2B',
          800: '#172238',
          700: '#1E2D49',
        },
        limebuzz: '#B7F34A',
        cyanbuzz: '#00D4FF',
        dangerbuzz: '#FF5252',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        lime: '0 0 28px rgba(183, 243, 74, 0.22)',
        cyan: '0 0 28px rgba(0, 212, 255, 0.2)',
        danger: '0 0 28px rgba(255, 82, 82, 0.25)',
      },
    },
  },
  plugins: [],
};
