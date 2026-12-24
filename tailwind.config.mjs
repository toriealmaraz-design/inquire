/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        obsidian: '#09090B',
        surface: '#111115',
        borderSubtle: 'rgba(255,255,255,0.08)',
        cyanAccent: '#00F5D4',
        violetAccent: '#7B2CBF',
      },
    },
  },
}
