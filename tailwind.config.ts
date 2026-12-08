import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        kpixel: {
          bg: '#0A0A0C',
          bgAlt: '#121216',
          surface: '#18181D',
          surfaceLight: '#22222A',
          orange: '#FF6B00',
          orangeHover: '#FF8533',
          orangeDim: 'rgba(255, 107, 0, 0.15)',
          border: 'rgba(255, 255, 255, 0.08)',
        },
      },
      fontFamily: {
        display: ['var(--font-space-grotesk)', 'sans-serif'],
        sans: ['var(--font-outfit)', 'sans-serif'],
      },
      boxShadow: {
        'kpixel-glow': '0 0 24px -4px rgba(255, 107, 0, 0.45)',
        'kpixel-card': '0 12px 32px -8px rgba(0, 0, 0, 0.75)',
      },
    },
  },
  plugins: [],
};

export default config;
