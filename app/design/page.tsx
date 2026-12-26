import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Design Tokens — Gemini Nexus',
  robots: { index: false, follow: false },
}

type Token = { name: string; hex: string; note: string }
const TOKENS: Token[] = [
  { name: 'c1', hex: '#0C475A', note: 'Page background' },
  { name: 'c2', hex: '#157C9E', note: 'Sidebar, raised surfaces' },
  { name: 'c3', hex: '#34B8E5', note: 'Main button fill' },
  { name: 'c4', hex: '#78D0ED', note: 'Light cards' },
  { name: 'c5', hex: '#BBE7F6', note: 'Lightest cards' },
  { name: 'ink', hex: '#06222B', note: 'Text on c3, c4, c5' },
  { name: 'ice', hex: '#F2FAFD', note: 'Text on c1' },
  { name: 'white', hex: '#FFFFFF', note: 'Text on c2' },
]

type Pair = { fg: string; bg: string; kind: 'text' | 'ui'; label: string }
const PAIRS: Pair[] = [
  { fg: 'ice', bg: 'c1', kind: 'text', label: 'Body text on page' },
  { fg: 'c5', bg: 'c1', kind: 'text', label: 'Secondary text on page' },
  { fg: 'c4', bg: 'c1', kind: 'text', label: 'Small text / links on page' },
  { fg: 'c3', bg: 'c1', kind: 'ui', label: 'Large text / icons / borders on c1 (UI only)' },
  { fg: 'white', bg: 'c2', kind: 'text', label: 'Text on sidebar/raised' },
  { fg: 'ink', bg: 'c3', kind: 'text', label: 'Text on main button' },
  { fg: 'ink', bg: 'c4', kind: 'text', label: 'Text on light card' },
  { fg: 'c1', bg: 'c4', kind: 'text', label: 'Alt text on light card' },
  { fg: 'ink', bg: 'c5', kind: 'text', label: 'Text on lightest card' },
  { fg: 'c1', bg: 'c5', kind: 'text', label: 'Alt text on lightest card' },
  { fg: 'c3', bg: 'c1', kind: 'ui', label: 'Chart marks / non-text on c1' },
  { fg: 'c4', bg: 'c1', kind: 'ui', label: 'Chart marks / non-text on c1 (alt)' },
  { fg: 'c1', bg: 'c4', kind: 'ui', label: 'Chart marks on light card' },
  { fg: 'ink', bg: 'c4', kind: 'ui', label: 'Chart marks on light card (alt)' },
  { fg: 'c1', bg: 'c5', kind: 'ui', label: 'Chart marks on lightest card' },
]

function hexToRgb(hex: string) {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map(x => x + x).join('') : h
  const n = parseInt(full, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}
function lin(c: number) {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}
function lum(hex: string) {
  const { r, g, b } = hexToRgb(hex)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}
function contrast(a: string, b: string) {
  const L1 = lum(a), L2 = lum(b)
  const lighter = Math.max(L1, L2), darker = Math.min(L1, L2)
  return (lighter + 0.05) / (darker + 0.05)
}
function tokenHex(name: string) {
  const t = TOKENS.find(t => t.name === name)
  if (!t) throw new Error(`Unknown token ${name}`)
  return t.hex
}

export default function DesignPage() {
  const rows = PAIRS.map(p => {
    const fg = tokenHex(p.fg)
    const bg = tokenHex(p.bg)
    const ratio = contrast(fg, bg)
    const min = p.kind === 'text' ? 4.5 : 3
    const pass = ratio >= min
    return { ...p, fgHex: fg, bgHex: bg, ratio, min, pass }
  })
  const failures = rows.filter(r => !r.pass)
  if (failures.length > 0) {
    throw new Error(`Contrast failures: ${failures.map(f => `${f.label} ${f.ratio.toFixed(2)}:1 < ${f.min}`).join('; ')}`)
  }

  const swatchText = (hex: string) => (contrast(hex, '#06222B') >= contrast(hex, '#F2FAFD') ? '#06222B' : '#F2FAFD')

  return (
    <main style={{ background: '#0C475A', color: '#F2FAFD', minHeight: '100vh', fontFamily: '"IBM Plex Sans", system-ui, sans-serif' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '32px 20px 64px' }}>
        <p style={{ fontFamily: '"IBM Plex Mono", ui-monospace, monospace', fontSize: 12, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#78D0ED' }}>Gemini Nexus / Design System</p>
        <h1 style={{ fontFamily: '"Space Grotesk", system-ui, sans-serif', fontSize: 40, lineHeight: 1.1, margin: '12px 0 8px', letterSpacing: '-0.02em' }}>Palette &amp; tokens</h1>
        <p style={{ color: '#BBE7F6', maxWidth: '60ch', lineHeight: 1.7 }}>Canonical tokens, contrast checks, button states, gradients, and card variants. Noindex.</p>

        <section style={{ marginTop: 40 }}>
          <h2 style={h2}>Swatches</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
            {TOKENS.map(t => (
              <div key={t.name} style={{ borderRadius: 20, overflow: 'hidden', border: '1px solid rgba(187,231,246,0.22)', background: '#0A3D4E' }}>
                <div style={{ height: 96, background: t.hex }} />
                <div style={{ padding: 12 }}>
                  <div style={{ fontFamily: '"IBM Plex Mono", ui-monospace, monospace', fontSize: 13, color: '#F2FAFD' }}>{t.name}</div>
                  <div style={{ fontFamily: '"IBM Plex Mono", ui-monospace, monospace', fontSize: 12, color: '#BBE7F6', marginTop: 4 }}>{t.hex}</div>
                  <div style={{ fontSize: 12, color: '#C9DFE8', marginTop: 6, lineHeight: 1.5 }}>{t.note}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section style={{ marginTop: 40 }}>
          <h2 style={h2}>Contrast table (used pairs)</h2>
          <p style={{ color: '#D6EAF2', marginBottom: 12, lineHeight: 1.7 }}>Build fails if any text pair is under 4.5:1 or any UI pair is under 3:1.</p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, minWidth: 720, fontSize: 14 }}>
              <thead>
                <tr>
                  {['Pair', 'FG', 'BG', 'Kind', 'Ratio', 'Min', 'Result'].map(h => (
                    <th key={h} style={th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td style={td}>{r.label}</td>
                    <td style={td}><Swatch hex={r.fgHex} name={r.fg} /></td>
                    <td style={td}><Swatch hex={r.bgHex} name={r.bg} /></td>
                    <td style={td}>{r.kind}</td>
                    <td style={{ ...td, fontFamily: '"IBM Plex Mono", ui-monospace, monospace' }}>{r.ratio.toFixed(2)}:1</td>
                    <td style={td}>{r.min}:1</td>
                    <td style={{ ...td, color: r.pass ? '#8FE3B0' : '#FFB4AB', fontWeight: 600 }}>{r.pass ? 'PASS' : 'FAIL'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section style={{ marginTop: 40 }}>
          <h2 style={h2}>Buttons (5 tones)</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
            <div style={demoDark}>
              <p style={demoLabel}>On c1 (dark)</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                <button style={btnPrimary}>Primary action</button>
                <button style={btnOutline}>Outline action</button>
                <button style={btnHover}>Hover state</button>
                <button style={{ ...btnPrimary, outline: '2px solid #78D0ED', outlineOffset: 2 }}>Focus state</button>
                <button style={{ ...btnPrimary, opacity: 0.4, cursor: 'not-allowed' }} disabled>Disabled</button>
              </div>
            </div>
            <div style={demoLight}>
              <p style={{ ...demoLabel, color: '#0C475A' }}>On c5 (light)</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                <button style={btnPrimary}>Primary action</button>
                <button style={{ ...btnOutline, color: '#06222B', borderColor: '#0C475A' }}>Outline action</button>
                <button style={btnHover}>Hover state</button>
                <button style={{ ...btnPrimary, outline: '2px solid #06222B', outlineOffset: 2 }}>Focus state</button>
                <button style={{ ...btnPrimary, opacity: 0.4, cursor: 'not-allowed' }} disabled>Disabled</button>
              </div>
            </div>
          </div>
        </section>

        <section style={{ marginTop: 40 }}>
          <h2 style={h2}>Gradients (exact 4)</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
            {[
              { name: 'mist', css: 'linear-gradient(135deg,#0C475A,#BBE7F6)' },
              { name: 'spectrum', css: 'linear-gradient(90deg,#0C475A,#157C9E,#34B8E5,#78D0ED,#BBE7F6)' },
              { name: 'glow', css: 'radial-gradient(ellipse at 50% 50%,#34B8E5,#157C9E 45%,#0C475A 100%)' },
              { name: 'sweep', css: 'linear-gradient(135deg,#0C475A 0%,#34B8E5 55%,#BBE7F6 100%)' },
            ].map(g => (
              <div key={g.name} style={{ borderRadius: 20, overflow: 'hidden', border: '1px solid rgba(187,231,246,0.22)', background: '#0A3D4E' }}>
                <div style={{ height: 140, backgroundImage: g.css }} />
                <div style={{ padding: 12 }}>
                  <div style={{ fontFamily: '"IBM Plex Mono", ui-monospace, monospace', color: '#F2FAFD' }}>{g.name}</div>
                  <div style={{ fontSize: 12, color: '#C9DFE8', marginTop: 6, lineHeight: 1.6, wordBreak: 'break-word' }}>{g.css}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section style={{ marginTop: 40 }}>
          <h2 style={h2}>Card variants</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
            <div style={{ background: '#157C9E', color: '#FFFFFF', borderRadius: 20, padding: 20, minHeight: 140 }}>
              <p style={eyebrowLight}>Raised / c2</p>
              <h3 style={cardTitle}>Sidebar &amp; raised surface</h3>
              <p style={{ marginTop: 8, lineHeight: 1.7, fontSize: 14 }}>White text only on c2. Actions use white outlines or c5 accents.</p>
            </div>
            <div style={{ background: '#78D0ED', color: '#06222B', borderRadius: 20, padding: 20, minHeight: 140 }}>
              <p style={eyebrowDark}>Light card / c4</p>
              <h3 style={{ ...cardTitle, color: '#06222B' }}>Light card</h3>
              <p style={{ marginTop: 8, lineHeight: 1.7, fontSize: 14, color: '#0C475A' }}>Use ink or c1 for text. Never c2/c3 text.</p>
            </div>
            <div style={{ background: '#BBE7F6', color: '#06222B', borderRadius: 20, padding: 20, minHeight: 140 }}>
              <p style={eyebrowDark}>Lightest card / c5</p>
              <h3 style={{ ...cardTitle, color: '#06222B' }}>Lightest card</h3>
              <p style={{ marginTop: 8, lineHeight: 1.7, fontSize: 14, color: '#0C475A' }}>Pale surface for highlights and soft emphasis.</p>
            </div>
            <div style={{ background: '#0A3D4E', color: '#F2FAFD', borderRadius: 20, padding: 20, minHeight: 140, border: '1px solid rgba(187,231,246,0.22)' }}>
              <p style={eyebrowLight}>Dark raised / c1+</p>
              <h3 style={cardTitle}>Dark raised card</h3>
              <p style={{ marginTop: 8, lineHeight: 1.7, fontSize: 14, color: '#D6EAF2' }}>Use ice/c5/c4 for text. c3 for icons/borders only.</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}

function Swatch({ hex, name }: { hex: string; name: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span style={{ width: 16, height: 16, borderRadius: 4, background: hex, border: '1px solid rgba(255,255,255,0.2)', display: 'inline-block' }} />
      <span style={{ fontFamily: '"IBM Plex Mono", ui-monospace, monospace', fontSize: 12 }}>{name} {hex}</span>
    </span>
  )
}

const h2: React.CSSProperties = { fontFamily: '"Space Grotesk", system-ui, sans-serif', fontSize: 24, margin: '0 0 14px', letterSpacing: '-0.01em' }
const th: React.CSSProperties = { textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid rgba(187,231,246,0.22)', color: '#BBE7F6', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }
const td: React.CSSProperties = { padding: '10px 12px', borderBottom: '1px solid rgba(187,231,246,0.12)', verticalAlign: 'middle' }
const demoDark: React.CSSProperties = { background: '#0C475A', border: '1px solid rgba(187,231,246,0.22)', borderRadius: 20, padding: 20, flex: '1 1 320px' }
const demoLight: React.CSSProperties = { background: '#BBE7F6', border: '1px solid rgba(12,71,90,0.12)', borderRadius: 20, padding: 20, flex: '1 1 320px' }
const demoLabel: React.CSSProperties = { fontFamily: '"IBM Plex Mono", ui-monospace, monospace', fontSize: 12, color: '#BBE7F6', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.12em' }
const btnBase: React.CSSProperties = { minHeight: 44, padding: '0 18px', borderRadius: 14, fontSize: 14, fontWeight: 600, border: '1px solid transparent', cursor: 'pointer', fontFamily: '"IBM Plex Sans", system-ui, sans-serif' }
const btnPrimary: React.CSSProperties = { ...btnBase, background: '#34B8E5', color: '#06222B' }
const btnOutline: React.CSSProperties = { ...btnBase, background: 'transparent', color: '#F2FAFD', borderColor: '#78D0ED' }
const btnHover: React.CSSProperties = { ...btnBase, background: '#5ECBEA', color: '#06222B' }
const eyebrowLight: React.CSSProperties = { fontFamily: '"IBM Plex Mono", ui-monospace, monospace', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.16em', color: '#BBE7F6', margin: 0 }
const eyebrowDark: React.CSSProperties = { fontFamily: '"IBM Plex Mono", ui-monospace, monospace', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.16em', color: '#0C475A', margin: 0 }
const cardTitle: React.CSSProperties = { fontFamily: '"Space Grotesk", system-ui, sans-serif', fontSize: 20, margin: '8px 0 0', letterSpacing: '-0.01em' }
