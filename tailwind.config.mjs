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
        // Brand palette (integrated system palette)
        color1: '#0C475A',
        color2: '#157C9E',
        color3: '#34B8E5',
        color4: '#78D0ED',
        color5: '#BBE7F6',
        brand: {
          1: '#0C475A',
          2: '#157C9E',
          3: '#34B8E5',
          4: '#78D0ED',
          5: '#BBE7F6',
          DEFAULT: '#34B8E5',
          deep: '#0C475A',
          mid: '#157C9E',
          base: '#34B8E5',
          light: '#78D0ED',
          pale: '#BBE7F6',
        },

        // Our original Gemini Nexus colors
        obsidian: '#09090B',
        surface: '#111115',
        borderSubtle: 'rgba(255,255,255,0.08)',
        cyanAccent: '#34B8E5',
        violetAccent: '#7B2CBF',
        
        // Template's ops color system
        opsBg: 'var(--ops-bg)',
        opsCard: 'var(--ops-card)',
        opsForeground: 'var(--ops-foreground)',
        opsMuted: 'var(--ops-muted)',
        opsLine: 'var(--ops-line)',
        opsCyan: 'var(--ops-cyan)',
        opsGreen: 'var(--ops-green)',
        opsRed: 'var(--ops-red)',
        
        // Template's landing colors
        landingBg: 'var(--landing-bg)',
        landingSurface: 'var(--landing-surface)',
        landingRaised: 'var(--landing-raised)',
        landingInk: 'var(--landing-ink)',
        landingMuted: 'var(--landing-muted)',
        landingSubtle: 'var(--landing-subtle)',
        landingLine: 'var(--landing-line)',
        landingLineStrong: 'var(--landing-line-strong)',
        landingCyan: 'var(--landing-cyan)',
        landingBlue: 'var(--landing-blue)',
        landingGreen: 'var(--landing-green)',
        landingDanger: 'var(--landing-danger)',
        
        // Sidebar colors (kept from our current config)
        sidebar: 'oklch(0.985 0 0)',
        sidebarForeground: 'oklch(0.145 0 0)',
        sidebarPrimary: 'oklch(0.205 0 0)',
        sidebarPrimaryForeground: 'oklch(0.985 0 0)',
        sidebarAccent: 'oklch(0.97 0 0)',
        sidebarAccentForeground: 'oklch(0.205 0 0)',
        sidebarBorder: 'oklch(1 0 0 / 10%)',
        sidebarRing: 'oklch(0.556 0 0)',
      },
    },
  },
}
