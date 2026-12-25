import { NextResponse } from 'next/server'
import { alias } from 'drizzle-orm/pg-core'
import { desc, eq, isNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { capabilities, permissionGrants, policyVersions, roleCapabilities, roles, userRoleAssignments, users } from '@/lib/db/schema'
import { audit } from '@/lib/audit'
import { actorTopRank, canAssignRole, recordPolicyVersion, requireAal2, requireRoleEditor } from '@/lib/roles-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const creator = alias(users, 'policy_creator')

/** Editor catalog: roles, capabilities, grants, live assignments, temp grants, policy versions. */
export async function GET() {
  const allowed = await requireRoleEditor()
  if (!allowed.ok) return allowed.response
  const [roleRows, capRows, grantRows, assignmentRows, tempGrants, versionRows, assignableUsers] = await Promise.all([
    db.select().from(roles).orderBy(desc(roles.rank), roles.key),
    db.select().from(capabilities).orderBy(capabilities.key),
    db.select().from(roleCapabilities),
    db.select({
      id: userRoleAssignments.id, userId: userRoleAssignments.userId, userName: users.name, userEmail: users.email,
      roleKey: userRoleAssignments.roleKey, roleLabel: roles.label, rank: roles.rank,
      source: userRoleAssignments.source, status: userRoleAssignments.status,
      startsAt: userRoleAssignments.startsAt, endsAt: userRoleAssignments.endsAt,
    }).from(userRoleAssignments)
      .innerJoin(users, eq(users.id, userRoleAssignments.userId))
      .innerJoin(roles, eq(roles.key, userRoleAssignments.roleKey))
      .orderBy(users.name),
    db.select({
      id: permissionGrants.id, userId: permissionGrants.userId,
      capabilityKey: permissionGrants.capabilityKey, scope: permissionGrants.scope,
      reason: permissionGrants.reason, expiresAt: permissionGrants.expiresAt, startsAt: permissionGrants.startsAt,
    }).from(permissionGrants).where(isNull(permissionGrants.revokedAt)).orderBy(desc(permissionGrants.expiresAt)),
    db.select({
      id: policyVersions.id, reason: policyVersions.reason, createdAt: policyVersions.createdAt,
      createdBy: policyVersions.createdBy, creatorName: creator.name,
    }).from(policyVersions).leftJoin(creator, eq(creator.id, policyVersions.createdBy)).orderBy(desc(policyVersions.id)).limit(20),
    db.select({ id: users.id, name: users.name, email: users.email, role: users.role, status: users.status })
      .from(users).where(eq(users.status, 'active')).orderBy(users.name),
  ])
  const now = new Date()
  return NextResponse.json({
    roles: roleRows,
    capabilities: capRows,
    grants: grantRows,
    assignments: assignmentRows.filter((a) => a.status === 'active' || a.status === 'probation'),
    temporaryGrants: tempGrants.filter((g) => new Date(g.expiresAt).getTime() > now.getTime() && new Date(g.startsAt).getTime() <= now.getTime()),
    versions: versionRows,
    users: assignableUsers,
  })
}

const TRACKS = ['staff', 'work', 'community']

/** Create a role (starts inactive unless explicitly activated with AAL2). */
export async function POST(request: Request) {
  const allowed = await requireRoleEditor()
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const key = typeof body?.key === 'string' ? body.key.trim().toLowerCase() : ''
  const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 120) : ''
  const track = TRACKS.includes(body?.track) ? body.track : 'staff'
  const rank = Number(body?.rank)
  const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 500) : ''
  const defaultLanding = typeof body?.defaultLanding === 'string' && body.defaultLanding.trim() ? body.defaultLanding.trim().slice(0, 60) : 'Overview'
  const homeCards = Array.isArray(body?.homeCards) ? body.homeCards.filter((c: unknown) => typeof c === 'string').slice(0, 10) : []
  const activeFlag = body?.activeFlag === true

  if (!/^[a-z][a-z0-9_]{1,59}$/.test(key)) return NextResponse.json({ error: 'Role key must be 2–60 lowercase letters, digits or underscores, starting with a letter.' }, { status: 400 })
  if (!label) return NextResponse.json({ error: 'Give the role a label.' }, { status: 400 })
  if (!Number.isInteger(rank) || rank < 0 || rank > 100) return NextResponse.json({ error: 'Rank must be a whole number between 0 and 100.' }, { status: 400 })
  if (activeFlag) {
    const aal = await requireAal2({ factorRequired: true })
    if (!aal.ok) return aal.response
    const actorRank = await actorTopRank(allowed.user.id, allowed.user.role)
    if (!canAssignRole(actorRank, rank)) return NextResponse.json({ error: 'You cannot create an active role at or above your own rank.' }, { status: 403 })
  }

  const [existing] = await db.select({ key: roles.key }).from(roles).where(eq(roles.key, key)).limit(1)
  if (existing) return NextResponse.json({ error: 'That role key already exists.' }, { status: 409 })

  const [row] = await db.insert(roles).values({
    key, label, track, rank, systemFlag: false, description: description || null,
    activeFlag, defaultLanding, homeCards,
  }).returning()
  await recordPolicyVersion(`Created role ${key}`, allowed.user.id)
  await audit({ actor: allowed.user, action: 'role.create', entity: 'role', entityId: key, detail: { label, track, rank, activeFlag }, request })
  return NextResponse.json({ role: row }, { status: 201 })
}
