/**
 * Local load test for the public flows (Group 4).
 *
 * LOCALHOST ONLY. The setup guard refuses any non-local BASE_URL unless
 * ALLOW_NONLOCAL_LOAD=1 is set explicitly (never point this at production).
 *
 *   k6 run scripts/load/public-flows.js
 *   BASE_URL=http://localhost:3100 k6 run scripts/load/public-flows.js
 *
 * Stages ramp 100 → 1,000 → 5,000 virtual users over the public surface:
 * home page, ticket tracking lookup, chatbot config, and the growth
 * beacon. The Node fallback harness is scripts/load/local-node-load.mjs.
 */
import http from 'k6/http'
import { check, sleep } from 'k6'
import { URL } from 'https://jslib.k6.io/url/2.1.0/index.js'

export const options = {
  stages: [
    { duration: '30s', target: 100 },
    { duration: '30s', target: 100 },
    { duration: '30s', target: 1000 },
    { duration: '30s', target: 1000 },
    { duration: '30s', target: 5000 },
    { duration: '30s', target: 5000 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.5'],
    http_req_duration: ['p(95)<3000'],
  },
}

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3100'

export function setup() {
  const host = new URL(BASE_URL).hostname
  const local = ['localhost', '127.0.0.1', '::1'].includes(host)
  if (!local && __ENV.ALLOW_NONLOCAL_LOAD !== '1') {
    throw new Error(`Refusing to load-test non-local host ${host}. Point BASE_URL at a local server.`)
  }
  return { base: BASE_URL }
}

export default function (data) {
  const base = data.base
  const flow = __VU % 4
  let res
  if (flow === 0) {
    res = http.get(`${base}/`)
  } else if (flow === 1) {
    res = http.get(`${base}/track?id=AC-2610-001`)
  } else if (flow === 2) {
    res = http.get(`${base}/api/chatbot`)
  } else {
    res = http.post(
      `${base}/api/growth/event`,
      JSON.stringify({ event: 'page_view', path: '/', source: 'load-test' }),
      { headers: { 'Content-Type': 'application/json' } },
    )
  }
  check(res, { 'status is 200': (r) => r.status === 200 })
  sleep(0.2)
}
