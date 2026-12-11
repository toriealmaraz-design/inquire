import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Resolve @/... aliases that tsconfig "paths": {"@/*": ["./*"]} defines
// so Node's ESM resolver can find them (check scripts under plain node)
const projectRoot = pathToFileURL(process.cwd() + '/').href // e.g. file:///home/torie/inquire/

registerHooks({
  resolve(spec, ctx, next) {
    if (!spec.startsWith('@/')) return next(spec, ctx)
    // Map @/XYZ -> project-root/XYZ, falling back to cwd if ctx.parentURL is eval
    const parent = ctx?.parentURL?.href || projectRoot
    const base = fileURLToPath(new URL(spec.slice(2), parent))
    // Try the base + each common TS extension
    const candidates = [base, base + '.ts', base + '.tsx', base + '/index.ts', base + '/index.tsx']
    const hit = candidates.find(p => existsSync(p) && !p.endsWith('/'))
    if (hit) {
      return { url: new URL(hit, parent).href, shortCircuit: true }
    }
    return next(spec, ctx)
  },
})
