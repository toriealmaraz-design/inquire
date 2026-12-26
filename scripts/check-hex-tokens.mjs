#!/usr/bin/env node
/**
 * Fails when hex color literals appear outside approved token source files.
 * Usage: node scripts/check-hex-tokens.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const ALLOW = new Set([
  'tailwind.config.mjs',
  'app/globals.css',
  'app/design/page.tsx',
  'scripts/check-hex-tokens.mjs',
  'scripts/check-design-contrast.mjs',
])
const IGNORE_DIRS = new Set(['node_modules', '.next', '.git', 'reference', 'public'])
const EXT = new Set(['.ts', '.tsx', '.js', '.mjs', '.css'])
const HEX = /#[0-9a-fA-F]{3,8}\b/g

function walk(dir, out=[]) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(ent.name)) continue
    const p = path.join(dir, ent.name)
    if (ent.isDirectory()) walk(p, out)
    else if (EXT.has(path.extname(ent.name))) out.push(p)
  }
  return out
}

const files = walk(ROOT)
let total = 0
const hits = []
for (const f of files) {
  const rel = path.relative(ROOT, f).replaceAll('\\\\','/')
  if (ALLOW.has(rel)) continue
  const text = fs.readFileSync(f, 'utf8')
  const matches = text.match(HEX)
  if (matches) {
    total += matches.length
    hits.push({ file: rel, count: matches.length })
  }
}
hits.sort((a,b)=>b.count-a.count)
console.log(`Hex literals outside token files: ${total}`)
for (const h of hits.slice(0,30)) console.log(`  ${String(h.count).padStart(4)}  ${h.file}`)
if (hits.length > 30) console.log(`  ... and ${hits.length-30} more files`)
if (total > 0) {
  console.error('FAIL: hex values found outside token files.')
  process.exit(1)
}
console.log('PASS')
