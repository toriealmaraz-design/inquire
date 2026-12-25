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
        // Our original Gemini Nexus colors
        obsidian: '#09090B',
        surface: '#111115',
        borderSubtle: 'rgba(255,255,255,0.08)',
        cyanAccent: '#00F5D4',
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
