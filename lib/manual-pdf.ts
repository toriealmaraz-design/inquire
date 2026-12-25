import type { ManualPage } from '@/lib/manual-md'

/**
 * Multi-page plain-text PDF for manual downloads (dependency-free,
 * same minimal writer style as lib/pdf.ts). Headings are bold/larger;
 * body text wraps at ~88 chars; footer carries page numbers.
 */

type Line = { text: string; size: number; bold: boolean }

function esc(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, (ch) => (ch === '–' || ch === '—' ? '-' : ch === '→' ? '->' : ch === '’' ? "'" : '?'))
}

function wrap(text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    if ((current + ' ' + word).trim().length > width) {
      if (current) lines.push(current)
      current = word
    } else {
      current = current ? `${current} ${word}` : word
    }
  }
  if (current) lines.push(current)
  return lines.length ? lines : ['']
}

function pageLines(pages: ManualPage[]): Line[][] {
  const logical: Line[] = []
  for (const page of pages) {
    logical.push({ text: page.title, size: 18, bold: true })
    logical.push({ text: `Last reviewed ${page.lastReviewed}`, size: 9, bold: false })
    logical.push({ text: '', size: 11, bold: false })
    let firstHeadingSeen = false
    for (const raw of page.body.split('\n')) {
      const line = raw.trim()
      if (!line) { logical.push({ text: '', size: 11, bold: false }); continue }
      const h1 = line.match(/^#\s+(.+)$/)
      const h2 = line.match(/^##\s+(.+)$/)
      const h3 = line.match(/^###\s+(.+)$/)
      if (h1) {
        if (!firstHeadingSeen) { firstHeadingSeen = true; continue }
        logical.push({ text: '', size: 11, bold: false }); logical.push({ text: h1[1], size: 16, bold: true }); continue
      }
      if (h2) { logical.push({ text: '', size: 11, bold: false }); logical.push({ text: h2[1], size: 13, bold: true }); continue }
      if (h3) { logical.push({ text: '', size: 11, bold: false }); logical.push({ text: h3[1], size: 11, bold: true }); continue }
      const bullet = line.replace(/^[-*]\s+/, '- ').replace(/^\d+\.\s+/, (m) => m)
      const clean = bullet.replace(/\*\*/g, '').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      for (const wrapped of wrap(clean, 88)) logical.push({ text: wrapped, size: 11, bold: false })
    }
    logical.push({ text: '', size: 11, bold: false })
    logical.push({ text: '', size: 11, bold: false })
  }
  const perPage = 44
  const out: Line[][] = []
  for (let i = 0; i < logical.length; i += perPage) out.push(logical.slice(i, i + perPage))
  if (!out.length) out.push([])
  return out
}

export function buildManualPdf(title: string, pages: ManualPage[]): Uint8Array {
  const chunks = pageLines(pages)
  const fontRegular = 3 + chunks.length * 2
  const fontBold = fontRegular + 1

  const objects: string[] = []
  objects.push('<< /Type /Catalog /Pages 2 0 R >>')
  const kids = chunks.map((_, i) => `${3 + i * 2} 0 R`).join(' ')
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${chunks.length} >>`)

  chunks.forEach((lines, pageIndex) => {
    const contentId = 4 + pageIndex * 2
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> >>`)
    const ops: string[] = []
    let y = 740
    ops.push(`BT /F2 20 Tf 0.02 0.07 0.12 rg 48 ${y + 12} Td (${esc(title)}) Tj ET`)
    y -= 8
    for (const line of lines) {
      y -= line.size === 16 ? 24 : line.size === 13 ? 20 : line.text ? 16 : 10
      if (y < 64) break
      if (line.text) ops.push(`BT /${line.bold ? 'F2' : 'F1'} ${line.size} Tf 0.10 0.14 0.20 rg 48 ${y} Td (${esc(line.text)}) Tj ET`)
    }
    ops.push(`BT /F1 9 Tf 0.45 0.50 0.58 rg 48 36 Td (Page ${pageIndex + 1} of ${chunks.length}) Tj ET`)
    const content = ops.join('\n')
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
  })

  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'))
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`
  })
  const xrefAt = Buffer.byteLength(pdf, 'latin1')
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`
  return new Uint8Array(Buffer.from(pdf, 'latin1'))
}
