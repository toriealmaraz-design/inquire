/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Space Grotesk"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        // Canonical tokens (Stage 1)
        c1: '#0C475A',
        c2: '#157C9E',
        c3: '#34B8E5',
        c4: '#78D0ED',
        c5: '#BBE7F6',
        ink: '#06222B',
        ice: '#F2FAFD',

        // Brand palette (integrated system palette / aliases)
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

        // Legacy aliases mapped to new palette (do not use for new work)
        obsidian: '#0C475A',
        surface: '#0A3D4E',
        borderSubtle: 'rgba(187,231,246,0.16)',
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
      backgroundImage: {
        'mist': 'linear-gradient(135deg,#0C475A,#BBE7F6)',
        'spectrum': 'linear-gradient(90deg,#0C475A,#157C9E,#34B8E5,#78D0ED,#BBE7F6)',
        'glow': 'radial-gradient(ellipse at 50% 50%,#34B8E5,#157C9E 45%,#0C475A 100%)',
        'sweep': 'linear-gradient(135deg,#0C475A 0%,#34B8E5 55%,#BBE7F6 100%)',
      },
      borderRadius: {
        card: '20px',
        btn: '14px',
        input: '12px',
        chip: '999px',
      },
    },
  },
}
