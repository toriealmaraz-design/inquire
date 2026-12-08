#!/usr/bin/env node
/**
 * Node fallback load harness (Group 4) — same public flows and stages as
 * the k6 script, for machines without k6. LOCALHOST ONLY (guard below).
 *
 *   npm run start -- -p 3100        (in another terminal)
 *   node scripts/load/local-node-load.mjs
 */
const BASE_URL = process.env.BASE_URL || 'http://localhost:3100'
const STAGES = [
  { vus: 100, seconds: 15 },
  { vus: 1000, seconds: 15 },
  { vus: 5000, seconds: 15 },
]

const host = new URL(BASE_URL).hostname
if (!['localhost', '127.0.0.1', '::1'].includes(host) && process.env.ALLOW_NONLOCAL_LOAD !== '1') {
  console.error(`Refusing to load-test non-local host ${host}. Point BASE_URL at a local server.`)
  process.exit(1)
}

const flows = [
  () => fetch(`${BASE_URL}/`),
  () => fetch(`${BASE_URL}/track?id=AC-2610-001`),
  () => fetch(`${BASE_URL}/api/chatbot`),
  () => fetch(`${BASE_URL}/api/growth/event`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: 'page_view', path: '/', source: 'load-test' }),
  }),
]

async function runStage(vus, seconds) {
  const deadline = Date.now() + seconds * 1000
  const latencies = []
  let ok = 0
  let failed = 0
  let errors = 0
  const worker = async (id) => {
    let turn = id
    while (Date.now() < deadline) {
      const started = performance.now()
      try {
        const res = await flows[turn % flows.length]()
        await res.arrayBuffer().catch(() => null)
        latencies.push(performance.now() - started)
        if (res.status === 200) ok++
        else failed++
      } catch {
        errors++
        latencies.push(performance.now() - started)
      }
      turn++
      await new Promise((r) => setTimeout(r, 200))
    }
  }
  await Promise.all(Array.from({ length: vus }, (_, i) => worker(i)))
  latencies.sort((a, b) => a - b)
  const p = (q) => latencies[Math.min(latencies.length - 1, Math.floor(q * latencies.length))] || 0
  const total = ok + failed + errors
  console.log(
    `stage vus=${vus} requests=${total} ok=${ok} failed=${failed} errors=${errors} ` +
    `p50=${p(0.5).toFixed(0)}ms p95=${p(0.95).toFixed(0)}ms p99=${p(0.99).toFixed(0)}ms`,
  )
  return { vus, ok, failed, errors }
}

console.log(`Load testing ${BASE_URL} (local only)`)
const results = []
for (const stage of STAGES) results.push(await runStage(stage.vus, stage.seconds))
const firstBad = results.find((r) => r.errors + r.failed > Math.max(10, r.ok * 0.05))
console.log(firstBad ? `First break: stage at ${firstBad.vus} VUs (see counts above).` : 'No break point hit in the tested stages.')
