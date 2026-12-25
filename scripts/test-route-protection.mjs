#!/usr/bin/env node --experimental-strip-types
/**
 * Route Protection Test
 * Tests that private routes require authentication and fail closed.
 */

import { createClient } from '@/lib/supabase/client'
import { NextResponse } from 'next/server'

// Track results
const results = {
  passed: 0,
  failed: 0,
  details: []
}

// Helper to make a route request as anon
async function anonRequest(url, method = 'GET') {
  try {
    const res = await fetch(url, {
      method,
      headers: {
        'Authorization': '',
        'Content-Type': 'application/json',
      },
    })
    return { status: res.status, body: await res.text().slice(0, 200) }
  } catch (e) {
    return { status: 0, error: e.message }
  }
}

// Helper to make a route request with dummy user role
async function roleRequest(url, role) {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': 'Bearer dummy-token',
        'x-user-role': role,
        'Content-Type': 'application/json',
      },
    })
    return { status: res.status, body: await res.text().slice(0, 200) }
  } catch (e) {
    return { status: 0, error: e.message }
  }
}

// Test specific routes
const testRoutes = [
  '/api/admin/alerts',
  '/api/admin/inboxes',
  '/api/admin/morning-digest',
  '/api/agent/tickets',
  '/api/submissions',
  '/api/payments/paystack/webhook',
  '/api/account/delete',
  '/api/account/export',
  '/api/agent/earnings',
  '/api/agent/modes',
]

async function runTests() {
  console.log("=== Route Protection Tests ===\n")
  
  for (const route of testRoutes) {
    console.log(`Testing: ${route}`)
    
    // Test 1: Unauthenticated access
    const anonResult = await anonRequest(route)
    const anonStatus = anonResult.status
    
    // Test 2: With dummy role
    const roleResult = await roleRequest(route, 'agent')
    const roleStatus = roleResult.status
    
    const passed = anonStatus !== 200 && roleStatus !== 200
    if (passed) {
      results.passed++
      results.details.push({ route, status: 'pass', anonStatus, roleStatus })
      console.log(`  PASS - anon: ${anonStatus}, role: ${roleStatus}`)
    } else {
      results.failed++
      results.details.push({ route, status: 'fail', anonStatus, roleStatus })
      console.log(`  FAIL - anon: ${anonStatus}, role: ${roleStatus}`)
      console.log(`    Body (anon): ${anonResult.body}`)
      console.log(`    Body (role): ${roleResult.body}`)
    }
  }
  
  console.log(`\n=== Results: ${results.passed} passed, ${results.failed} failed ===`)
  
  if (results.failed > 0) {
    process.exit(1)
  }
}

runTests().catch(err => {
  console.error("Test error:", err)
  process.exit(1)
})
