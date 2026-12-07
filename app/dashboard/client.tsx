'use client'
import { AnimatedHeading } from '@/components/visual/animated-heading'
import { DashboardShell } from '@/components/dashboard/shell'
import { StatCard } from '@/components/dashboard/stat-card'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { PushPrompt } from '@/components/push-prompt'
import { SupportPresence } from '@/components/support-presence'
import { Announcements } from '@/components/announcements'
import { Leaderboard } from '@/components/leaderboard'
import { ChatbotSettings } from '@/components/chatbot-settings'
  import { AssetManager } from '@/components/asset-manager'
import { FeedbackManager } from '@/components/feedback-manager'
import { UsersPanel } from '@/components/users-panel'
import { RoleWatcher } from '@/components/role-watcher'
import { AnalyticsBoard } from '@/components/analytics-board'
import { AgingBadge } from '@/components/admin/aging-badge'
import { downloadBriefPacket } from '@/components/admin/brief-packet'
import { DeliverySummary } from '@/components/admin/delivery-summary'
import { FollowUpNoteButton } from '@/components/admin/follow-up-note'
import { QaChecklist } from '@/components/admin/qa-checklist'
import { FlaggedContacts, type Flag } from '@/components/admin/flagged-contacts'
import { MarginSimulator } from '@/components/admin/margin-simulator'
import { WeeklySnapshot } from '@/components/admin/weekly-snapshot'
import { openCommandBar } from '@/components/command-bar'
import { MomoBatch } from '@/components/admin/momo-batch'
import { TicketsWorkspace } from '@/components/admin/tickets-workspace'
import { ClientsPanel } from '@/components/admin/clients-panel'
import { SpecialistsPanel } from '@/components/admin/specialists-panel'
import { ReportsPanel } from '@/components/admin/reports-panel'
import { InsightsPanels } from '@/components/admin/insights-panels'
import { SpecialistPayoutsPanel } from '@/components/admin/payouts-panel'
import { RatingsPanel } from '@/components/admin/ratings-panel'
import { AgentsPanel } from '@/components/admin/agents-panel'
import { PeoplePanel } from '@/components/admin/people-panel'
import { PromotionsPanel } from '@/components/admin/promotions-panel'
import { RolesPanel } from '@/components/admin/roles-panel'
import { CopilotPanel } from '@/components/admin/copilot-panel'
import { MorningDigestCard } from '@/components/admin/morning-digest-card'
import { ExportsPanel } from '@/components/admin/exports-panel'
import { InboxesPanel } from '@/components/admin/inboxes-panel'
import { AuditPanel } from '@/components/admin/audit-panel'
import { SettingsPanel } from '@/components/admin/settings-panel'
import { AlertsPanel } from '@/components/admin/alerts-panel'
import type { DashboardPermissions } from '@/lib/authz'
import { extractDeadline, formatDeadline } from '@/components/admin/deadline'
import { urgencyLabel } from '@/components/intake/trust-terms'
import { contactKey } from '@/lib/phone'
import { isFileLink } from '@/lib/storage-link'
import { BriefEditor } from '@/components/brief-editor'
import { ComplaintsInbox } from '@/components/complaints'
import { ContactSuperAdmin } from '@/components/contact-super-admin'
import { superDelete } from '@/lib/admin-delete'
import { briefTitle } from '@/lib/fields'
import {
  BarChart3,
  Star,
  Check,
  LogOut,
  MessageCircle,
  Settings2,
  Users,
  Zap,
  Save,
  ShieldCheck,
  FileText,
  BookOpen,
  Download,
  Trash2,
  Pencil,
  ChevronDown,
  Megaphone,
  Trophy,
  MessageSquareWarning,
  Percent,
  AlertTriangle,
  UserCheck,
  Inbox,
  ScrollText,
  Bot,
} from 'lucide-react'

type User = {
  id?: string
  name?: string | null
  email?: string | null
  image?: string | null
  role?: string | null
  status?: string
  field?: string | null
}

type DBUser = {
  id: number
  email: string
  name: string
  avatar: string | null
  role: string | null
  status: string
  field: string | null
  createdAt: string
  onboardedAt?: string | null
  profile?: Record<string, unknown> | null
}

type Convo = {
  id: number
  clientName: string
  lastMessage: string
  unread: number
  time: string
}

type UploadRow = {
  id: number
  conversation_id: number | null
  file_name: string
  file_url: string
  file_type: string | null
  file_size: number | null
  uploaded_by: string
  created_at: string
}

type IntakeRow = {
  id: number
  ticketId: string
  category: string
  serviceType: string
  title: string | null
  scope: string | null
  urgency: string | null
  clientContact: string | null
  briefDetails: string | null
  fileUrls: string | null
  status: string | null
  createdAt: string | null
  referredBy: number | null
  referrerName: string | null
  assignedTo: number | null
  assigneeName: string | null
  priceGhs: string | null
  commissionGhs: string | null
  paidAt: string | null
  revisionCount?: number | null
  refundStatus?: string | null
  refundAmountGhs?: string | null
  clientSignoffAt?: string | null
  commissionStatus?: string | null
  overrideGhs?: string | null
  assignedAt?: string | null
  handoffNote?: string | null
  handoffAt?: string | null
  qaChecklist?: unknown
  qaSignedOffAt?: string | null
  specialistFeeGhs?: string | null
  quoteNetMarginGhs?: string | null
  payoutReference?: string | null
  settlementDate?: string | null
  staleFlag?: string | null
  deadline?: string | null
  dueAt?: string | null
}

type DbMsg = {
  id: number
  conversation_id: number
  sender_type: string
  content: string
  read: boolean | null
  created_at: string
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
}

function fmtSize(bytes: number | null) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const glass = 'border border-white/15 bg-white/[0.075] shadow-2xl shadow-black/20 backdrop-blur-2xl'

export function DashboardClient({ user, permissions }: { user: User; permissions: DashboardPermissions }) {
  const [tab, setTab] = useState('Overview')
  const [copilotOpen, setCopilotOpen] = useState(false)
  const [openTicketId, setOpenTicketId] = useState<number | null>(null)
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab')
    if (t) setTab(t)
  }, [])
  const [users, setUsers] = useState<DBUser[]>([])
  const [loading, setLoading] = useState(true)
  const [intakeError, setIntakeError] = useState(false)
  const [intakeUpdatedAt, setIntakeUpdatedAt] = useState<Date | null>(null)
  const [settingsLoading, setSettingsLoading] = useState(false)
  const [settingsSaved, setSettingsSaved] = useState(false)
  const [conversations, setConversations] = useState<Convo[]>([])
  const [uploads, setUploads] = useState<UploadRow[]>([])
  const [intake, setIntake] = useState<IntakeRow[]>([])
  const [commissionPercent, setCommissionPercent] = useState('')
  const [flagged, setFlagged] = useState<Flag[]>([])
  const [handles, setHandles] = useState({ whatsapp: '', telegram: '', instagram: '', snapchat: '', email: '' })
  const [settingsError, setSettingsError] = useState('')
  const [priceDraft, setPriceDraft] = useState<Record<number, string>>({})
  const [specialistDraft, setSpecialistDraft] = useState<Record<number, string>>({})
  const [marginDraft, setMarginDraft] = useState<Record<number, string>>({})
  const [payingId, setPayingId] = useState<number | null>(null)
  const [staff, setStaff] = useState<{ id: number; name: string; role: string | null; field: string | null }[]>([])
  const [agentDraft, setAgentDraft] = useState<Record<number, string>>({})
  const [subSearch, setSubSearch] = useState('')
  const [openProfile, setOpenProfile] = useState<number | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [subFilter, setSubFilter] = useState<'all' | 'open' | 'assigned' | 'paid'>('all')
  const [deadlineSort, setDeadlineSort] = useState(false)
  const [typeFilter, setTypeFilter] = useState<'all' | 'academic' | 'media' | 'systems'>('all')
  const [payError, setPayError] = useState<Record<number, string>>({})
  const [unread, setUnread] = useState(0)
  const [supabase] = useState(() => createClient())
  const router = useRouter()

  // Load live chat + upload data from Supabase
  const loadChatData = useCallback(async () => {
    const { data: convos } = await supabase
      .from('conversations')
      .select('id, client_name, status, updated_at')
      .order('updated_at', { ascending: false })
    const { data: msgs } = await supabase
      .from('messages')
      .select('id, conversation_id, sender_type, content, read, created_at')
      .order('created_at', { ascending: false })
      .limit(1000)
    const byConvo = new Map<number, DbMsg[]>()
    ;(msgs as DbMsg[] | null)?.forEach((m) => {
      const arr = byConvo.get(m.conversation_id) || []
      arr.push(m)
      byConvo.set(m.conversation_id, arr)
    })
    let totalUnread = 0
    const list: Convo[] = (convos || []).map((c: any) => {
      const cm = byConvo.get(c.id) || []
      const last = cm[0]
      const u = cm.filter((m) => m.sender_type === 'client' && !m.read).length
      totalUnread += u
      return {
        id: c.id,
        clientName: c.client_name,
        lastMessage: last ? last.content : 'No messages yet',
        unread: u,
        time: last ? fmtTime(last.created_at) : fmtTime(c.updated_at),
      }
    })
    setConversations(list)
    setUnread(totalUnread)
    const { data: ups } = await supabase
      .from('uploads')
      .select('*')
      .order('created_at', { ascending: false })
    setUploads((ups as UploadRow[]) || [])
  }, [supabase])


  useEffect(() => {
    loadChatData()
    // Batch bursts of realtime events into one refetch.
    let timer: ReturnType<typeof setTimeout> | undefined
    const scheduleReload = () => {
      clearTimeout(timer)
      timer = setTimeout(loadChatData, 300)
    }
    const channel = supabase
      .channel('dashboard-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, scheduleReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'uploads' }, scheduleReload)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        scheduleReload()
      })
      .subscribe()
    return () => {
      clearTimeout(timer)
      supabase.removeChannel(channel)
    }
  }, [supabase, loadChatData])

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  const principal = permissions.principal
  const capabilities = permissions.capabilities
  const hasCap = (capability: (typeof capabilities)[number]) => capabilities.includes(capability)
  const isSuperAdmin = principal === 'owner'
  const isSubAdmin = principal === 'admin'
  const isSpecialist = principal === 'specialist'

  // Navigation is capability-driven: specialists only ever see their own tickets.
  const nav = isSpecialist
    ? ['Overview', 'My tickets']
    : [
        'Overview',
        'Tickets',
        'Clients',
        'Specialists',
        'Reports',
        'Exports',
        'Inboxes',
        'Audit log',
        'People',
        ...(isSuperAdmin ? ['User Management'] : []),
        'Submissions',
        'Chats',
        'Complaints',
        'Feedback',
        'Leaderboard',
        'Announcements',
        ...(isSuperAdmin ? ['Settings'] : []),
        'Pricing & alerts',
        'Agents',
      ]

  const navKey = nav.join('|')

  useEffect(() => {
    const onOpen = () => setCopilotOpen(true)
    window.addEventListener('nexus:copilot', onOpen)
    return () => window.removeEventListener('nexus:copilot', onOpen)
  }, [])

  useEffect(() => {
    const onTicket = (e: Event) => {
      const id = (e as CustomEvent<{ id?: number | null }>).detail?.id
      setOpenTicketId(typeof id === 'number' ? id : null)
    }
    window.addEventListener('nexus:ticket-open', onTicket)
    return () => window.removeEventListener('nexus:ticket-open', onTicket)
  }, [])

  // Keyboard shortcuts: single letters jump between sections (when not typing), ? opens the palette.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return
      if (event.key === '?') { openCommandBar(); return }
      const map: Record<string, string> = { o: 'Overview', t: 'Tickets', c: 'Clients', r: 'Reports', e: 'Exports', i: 'Inboxes', a: 'Audit log' }
      const label = map[event.key.toLowerCase()]
      if (label && navKey.split('|').includes(label)) setTab(label)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navKey])

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Load everything in parallel instead of one request after another
        const [usersData, settingsData, intakeData, flaggedData] = await Promise.all([
          isSuperAdmin ? fetch('/api/admin/users').then((r) => r.json()).catch(() => []) : Promise.resolve([]),
          isSuperAdmin ? fetch('/api/settings?scope=admin').then((r) => r.json()).catch(() => ({})) : Promise.resolve({}),
          fetch('/api/submissions').then((r) => { if (!r.ok) throw new Error('Briefs request failed'); return r.json() }).catch(() => { setIntakeError(true); return [] }),
          isSuperAdmin ? fetch('/api/admin/flagged').then((r) => (r.ok ? r.json() : { flags: [] })).catch(() => ({ flags: [] })) : Promise.resolve({ flags: [] }),
        ])
        setUsers(Array.isArray(usersData) ? usersData : [])
        setIntakeError(false)
        setIntake(Array.isArray(intakeData) ? intakeData : [])
        setFlagged(Array.isArray(flaggedData?.flags) ? flaggedData.flags : [])
        if (settingsData.commissionPercent !== undefined) setCommissionPercent(String(settingsData.commissionPercent))
        if (isSuperAdmin) setHandles({ whatsapp: settingsData.whatsapp || '', telegram: settingsData.telegram || '', instagram: settingsData.instagram || '', snapchat: settingsData.snapchat || '', email: settingsData.email || '' })
      } catch (error) {
        console.error('Error fetching data:', error)
        setIntakeError(true)
      } finally {
        setLoading(false)
        setIntakeUpdatedAt(new Date())
      }
    }
    fetchData()
  }, [isSuperAdmin])

  const updateUser = async (id: number, updates: Partial<DBUser>) => {
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...updates }),
    })
    if (res.ok) {
      const updated = await res.json()
      setUsers(prev => prev.map(u => u.id === id ? { ...u, ...updated } : u))
    }
  }

  useEffect(() => {
    fetch('/api/staff').then((r) => (r.ok ? r.json() : [])).then((rows) => setStaff(Array.isArray(rows) ? rows : [])).catch(() => {})
  }, [])

  const updateBrief = async (id: number, payload: Record<string, unknown>) => {
    setPayingId(id)
    setPayError((e) => ({ ...e, [id]: '' }))
    try {
      const res = await fetch('/api/submissions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...payload }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not update the brief.')
      setIntake((rows) => rows.map((r) => (r.id === id ? { ...r, ...data, assigneeName: data.assigneeName ?? r.assigneeName } : r)))
    } catch (caught) {
      setPayError((e) => ({ ...e, [id]: caught instanceof Error ? caught.message : 'Could not update the brief.' }))
    } finally {
      setPayingId(null)
    }
  }

  const saveSettings = async () => {
    setSettingsLoading(true)
    setSettingsSaved(false)
    try {
      setSettingsError('')
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...handles, commissionPercent: commissionPercent === '' ? undefined : Number(commissionPercent) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSettingsError(data.error || 'Could not save settings.')
        return
      }
      setSettingsSaved(true)
      setTimeout(() => setSettingsSaved(false), 3000)
    } catch (error) {
      console.error('Error saving settings:', error)
    } finally {
      setSettingsLoading(false)
    }
  }

  const confirmStatus = (u: DBUser, status: string, question: string) => {
    if (window.confirm(question)) updateUser(u.id, { status })
  }

  // ---- Client folders: every brief + chat file for one client, together ----
  // Contacts are normalised so "024 000 0000", "+233 24 000 0000" and "@Handle" match their variants.
  const clientKey = (raw: string | null | undefined) => {
    const v = (raw || '').trim().toLowerCase()
    if (!v) return ''
    const digits = v.replace(/\D/g, '')
    return digits.length >= 9 && digits.length >= v.replace(/[\s+()-]/g, '').length - 1 ? `tel:${digits.slice(-9)}` : v.replace(/^@/, '')
  }
  const flaggedKeys = new Set(flagged.map((flag) => contactKey(flag.phoneKey || flag.phone)))
  type ClientFolder = { key: string; name: string; contact: string; briefs: IntakeRow[]; files: UploadRow[]; last: number }
  const folders = (() => {
    const map = new Map<string, ClientFolder>()
    const get = (key: string, name: string, contact: string) => {
      let f = map.get(key)
      if (!f) map.set(key, (f = { key, name, contact, briefs: [], files: [], last: 0 }))
      if (!f.name && name) f.name = name
      return f
    }
    for (const s of intake) {
      const key = clientKey(s.clientContact) || `ticket-${s.id}`
      const f = get(key, '', s.clientContact?.trim() || '')
      f.briefs.push(s)
      f.last = Math.max(f.last, s.createdAt ? Date.parse(s.createdAt) : 0)
    }
    for (const u of uploads) {
      const convo = conversations.find((c) => c.id === u.conversation_id)
      const label = convo?.clientName || `Chat #${u.conversation_id ?? '—'}`
      const m = label.match(/^(.*?)\s*\(([^)]+)\)\s*$/) // "Name (contact)" from the chat page
      const name = (m ? m[1] : label).trim()
      const contact = m ? m[2].trim() : ''
      const key = clientKey(contact) || `chat-${u.conversation_id ?? 'none'}`
      const f = get(key, name, contact)
      f.files.push(u)
      f.last = Math.max(f.last, Date.parse(u.created_at))
    }
    return [...map.values()].sort((a, b) => b.last - a.last)
  })()
  const visibleFolders = (() => {
    const list = folders
      .map((f) => ({
        ...f,
        briefs: f.briefs.filter((s) =>
          (subFilter === 'open' ? !s.assignedTo && !s.paidAt : subFilter === 'assigned' ? !!s.assignedTo && !s.paidAt : subFilter === 'paid' ? !!s.paidAt : true)
          && (typeFilter === 'all' || s.category === typeFilter)
        ),
      }))
      .filter((f) => (subFilter === 'all' && typeFilter === 'all') || f.briefs.length > 0)
      .filter((f) => {
        const q = subSearch.trim().toLowerCase()
        if (!q) return true
        return [f.name, f.contact, ...f.briefs.map((s) => `${s.ticketId} ${briefTitle(s)} ${s.serviceType} ${s.briefDetails || ''}`), ...f.files.map((x) => x.file_name)]
          .join(' ')
          .toLowerCase()
          .includes(q)
      })
    if (!deadlineSort) return list
    // Client-only sort from the shared deadline helper: soonest open job first.
    // No timer or polling — it recalculates on the next ordinary render.
    const now = Date.now()
    const hoursLeft = (s: IntakeRow) => {
      const ts = extractDeadline(s)
      return ts === null ? null : (ts - now) / 3_600_000
    }
    const nearest = (f: ClientFolder) => {
      const hours = f.briefs.filter((s) => !s.paidAt).map(hoursLeft).filter((h): h is number => h !== null)
      return hours.length ? Math.min(...hours) : null
    }
    return list
      .map((f) => ({ ...f, briefs: [...f.briefs].sort((a, b) => (hoursLeft(a) ?? Infinity) - (hoursLeft(b) ?? Infinity)) }))
      .sort((a, b) => (nearest(a) ?? Infinity) - (nearest(b) ?? Infinity))
  })()

  const pendingCount = users.filter(u => u.status === 'pending').length
  const activeCount = users.filter(u => u.status === 'active').length
  const openBriefs = intake.filter((s) => !/delivered|complete|paid/i.test(s.status || '')).length
  const deliveredBriefs = intake.length - openBriefs
  const unpaidBriefs = intake.filter((s) => !s.paidAt).length

  const firstName = user.name?.trim().split(/\s+/)[0]
  const pageSubtitles: Record<string, string> = {
    Overview: 'A live view of briefs, assignments, payouts, and the health of the delivery desk.',
    'User Management': 'Approve, promote, and manage staff accounts and campus agents.',
    Submissions: 'Review incoming briefs, price them, assign specialists, and track delivery.',
    Chats: 'Reply to client conversations and keep every brief moving.',
    Complaints: 'Review escalations and resolve client or agent issues.',
    Feedback: 'Moderate testimonials before they appear on the public site.',
    Leaderboard: 'See which agents and specialists are driving completed work.',
    Announcements: 'Publish updates to agents, specialists, and administrators.',
    Settings: 'Control commission, contact handles, storage, and the chat assistant.',
    Tickets: 'Search, filter, assign, quote, and record payments on every ticket.',
    Clients: 'Anonymised client records with logged contact reveals and ticket history.',
    Specialists: 'Workload, output, and on-time delivery for each specialist.',
    Reports: 'Weekly revenue, conversion, and turnaround with CSV export.',
    Exports: 'Server-generated CSV, JSON, and full ZIP archives with no secrets.',
    Inboxes: 'Unread chats, testimonials, and complaints that need a reply.',
    'Audit log': 'Who did what, when, and from which IP.',
    'Pricing & alerts': 'Edit lane rates, deadline multipliers, and notification options.',
    'Agents': 'AI agents: API key, kill switch, spend cap, runs and approvals.',
    'People': 'Applications and participation modes: approve, suspend, rates.',
    'My tickets': 'Tickets assigned to you. Update status and share handoff notes.',
  }
  const navIcons: Record<string, typeof BarChart3> = {
    Overview: BarChart3,
    Tickets: FileText,
    'My tickets': FileText,
    Clients: Users,
    Specialists: UserCheck,
    Reports: BarChart3,
    Exports: Download,
    Inboxes: Inbox,
    'Audit log': ScrollText,
    'User Management': Users,
    Submissions: FileText,
    Chats: MessageCircle,
    Settings: Settings2,
    Announcements: Megaphone,
    Leaderboard: Trophy,
    Complaints: MessageSquareWarning,
    Feedback: Star,
    'Pricing & alerts': Settings2,
    'Agents': Bot,
    'People': Users,
  }
  const navItems = nav.map((label) => ({
    label,
    icon: navIcons[label] ?? Star,
    badge: label === 'User Management' ? pendingCount : undefined,
  }))

  return (
    <DashboardShell
      product={isSpecialist ? 'Specialist console' : isSuperAdmin ? 'Admin console' : 'Staff console'}
      roleLabel={permissions.roleLabel}
      title={tab === 'Overview' && firstName ? `Welcome back, ${firstName}` : tab}
      subtitle={pageSubtitles[tab] || 'Manage your workspace.'}
      nav={navItems}
      active={tab}
      onSelect={setTab}
      user={user}
      onSignOut={handleSignOut}
      topbarExtra={(
        <button type="button" onClick={() => setCopilotOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#1B2A40] bg-white/[.03] px-3 text-xs font-semibold text-[#F8FAFC] transition hover:border-[#00F0FF]/40 hover:text-[#00F0FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00F0FF]">
          <Bot className="size-4" /> Copilot
        </button>
      )}
      actions={
        <>
          <a href="/intake" className="portal-focus inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#00F0FF] px-4 text-xs font-bold text-[#060B14] transition hover:bg-[#F8FAFC]">
            New brief
          </a>
          <a href="/dashboard/help" className="portal-focus inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#1B2A40] bg-white/[.03] px-4 text-xs font-semibold text-[#F8FAFC] transition hover:border-[#00F0FF]/40 hover:text-[#00F0FF]">
            <BookOpen className="size-3.5" /> Help
          </a>
        </>
      }
    >
          <CopilotPanel open={copilotOpen} onClose={() => setCopilotOpen(false)} page={tab} ticketId={openTicketId} />
          <div className="mt-6"><PushPrompt showTest /></div>
        <RoleWatcher role={user.role} status={user.status} field={user.field} />
        {(isSuperAdmin || isSubAdmin) && <SupportPresence userId={String(user.id ?? user.email)} />}

          {/* Overview Tab: command center (staff roles) */}
          {tab === 'Overview' && !isSpecialist && (
            <>
              <MorningDigestCard canRun={hasCap('manage_settings')} />
              <AlertsPanel onOpenTicket={() => setTab('Tickets')} />
              <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Open briefs" value={openBriefs} hint="Awaiting quote, assignment, or delivery" icon={FileText} tone="cyan" pill="queue" />
                <StatCard label="Delivered" value={deliveredBriefs} hint="Signed off and cleared" icon={Check} tone="emerald" pill="done" />
                <StatCard label="Client chats" value={conversations.length} hint="Conversations in the live console" icon={MessageCircle} tone="violet" pill="inbox" />
                {isSuperAdmin ? (
                  <StatCard label="Pending approvals" value={pendingCount} hint={`${activeCount} active staff accounts`} icon={Users} tone="amber" pill="review" />
                ) : (
                  <StatCard label="Unpaid briefs" value={unpaidBriefs} hint="Quotes not yet marked paid" icon={AlertTriangle} tone="amber" pill="billing" />
                )}
              </div>
              {(isSuperAdmin || isSubAdmin) && (
                <div className="mt-5 grid gap-5 xl:grid-cols-2">
                  <WeeklySnapshot briefs={intake} commissionPercent={commissionPercent} loading={loading} error={intakeError} lastUpdated={intakeUpdatedAt} onRetry={() => window.location.reload()} />
                  <MarginSimulator commissionPercent={commissionPercent} />
                </div>
              )}
              {(isSuperAdmin || isSubAdmin) && <div className="mt-5"><MomoBatch /></div>}
              {(isSuperAdmin || isSubAdmin) && (
                <section className={`${glass} mt-5 rounded-3xl p-5 sm:p-6`} aria-label="Operations standards">
                  <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#00F0FF]">Standards</p>
                  <AnimatedHeading as="h2" className="mt-1 text-base font-bold">Operations standards</AnimatedHeading>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                      <p className="text-xs font-bold text-[#F8FAFC]">Revision limit</p>
                      <p className="mt-1 text-xs leading-5 text-[#94A3B8]">Two revision rounds are included per ticket. Further changes are handled in WhatsApp after the client signs off.</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                      <p className="text-xs font-bold text-[#F8FAFC]">Internal quality assurance buffer</p>
                      <p className="mt-1 text-xs leading-5 text-[#94A3B8]">Two hours are reserved before delivery for checks, formatting and a final link review. Delivery is blocked until the checklist is signed off.</p>
                    </div>
                  </div>
                </section>
              )}
              <AnalyticsBoard onNavigate={(t) => nav.includes(t) && setTab(t)} />
            </>
          )}

          {/* Specialist overview: only their own assigned work. */}
          {tab === 'Overview' && isSpecialist && (
            <>
              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                <StatCard label="Assigned tickets" value={intake.length} hint="Only tickets assigned to you" icon={FileText} tone="cyan" pill="mine" />
                <StatCard label="Open" value={openBriefs} hint="Not yet delivered or paid" icon={AlertTriangle} tone="amber" pill="queue" />
                <StatCard label="Delivered" value={deliveredBriefs} hint="Completed tickets" icon={Check} tone="emerald" pill="done" />
              </div>
              <AlertsPanel onOpenTicket={() => setTab('My tickets')} />
              <div className="mt-5">
                <TicketsWorkspace capabilities={capabilities} userId={Number(user.id)} />
              </div>
            </>
          )}

          {/* New admin workspaces (capability-gated by navigation and server APIs). */}
          {tab === 'Tickets' && !isSpecialist && <TicketsWorkspace capabilities={capabilities} userId={Number(user.id)} />}
          {tab === 'My tickets' && isSpecialist && <TicketsWorkspace capabilities={capabilities} userId={Number(user.id)} />}
          {tab === 'Clients' && hasCap('view_clients') && <ClientsPanel canReveal={hasCap('reveal_contacts')} canDelete={hasCap('manage_tickets')} />}
          {tab === 'Specialists' && hasCap('view_specialists') && <SpecialistsPanel />}
          {tab === 'Reports' && hasCap('view_reports') && <><ReportsPanel /><InsightsPanels /><SpecialistPayoutsPanel /><RatingsPanel /></>}
          {tab === 'Exports' && hasCap('view_exports') && <ExportsPanel />}
          {tab === 'Inboxes' && hasCap('view_clients') && <InboxesPanel onNavigate={(next) => nav.includes(next) && setTab(next)} />}
          {tab === 'Audit log' && hasCap('view_audit') && <AuditPanel />}
          {tab === 'Pricing & alerts' && hasCap('manage_settings') && <><SettingsPanel />{permissions.principal === 'owner' && <RolesPanel />}</>}
          {tab === 'Agents' && hasCap('manage_settings') && <AgentsPanel canEdit={permissions.principal === 'owner'} />}
          {tab === 'People' && hasCap('manage_users') && <><PeoplePanel /><PromotionsPanel canEditRules={permissions.principal === 'owner'} /></>}

          {/* User Management Tab (Super Admin only) */}
          {tab === 'User Management' && isSuperAdmin && (
            <UsersPanel
              users={users}
              loading={loading}
              activeCount={activeCount}
              pendingCount={pendingCount}
              openProfile={openProfile}
              setOpenProfile={setOpenProfile}
              onUpdate={(id, updates) => updateUser(id, updates as any)}
              onConfirmStatus={(u, status, question) => confirmStatus(u as any, status, question)}
              onDelete={async (u) => { if (await superDelete('user', [u.id], `Permanently delete ${u.name} (${u.email})? Their briefs stay but are unassigned. If they sign in again they will start as a new pending account.`)) setUsers((rows) => rows.filter((r) => r.id !== u.id)) }}
            />
          )}

          {/* Submissions Tab */}
          {tab === 'Submissions' && !isSpecialist && (
            <div className="mt-8 flex flex-col gap-4">
              <div className={`${glass} rounded-3xl p-5 sm:p-6`}>
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <AnimatedHeading as="h2" className="font-bold">Clients &amp; assignments</AnimatedHeading>
                    <p className="mt-1 text-xs text-slate-500">
                      One folder per client with all their briefs and files. Files are deleted automatically after 7 days, so download them before then.
                    </p>
                  </div>
                  <div className="flex gap-2 text-center text-[11px] text-slate-400">
                    {[
                      ['Clients', folders.length],
                      ['Open', intake.filter((s) => !s.assignedTo && !s.paidAt).length],
                      ['Assigned', intake.filter((s) => s.assignedTo && !s.paidAt).length],
                      ['Paid', intake.filter((s) => s.paidAt).length],
                    ].map(([label, n]) => (
                      <span key={label as string} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2"><strong className="block text-base text-white">{n}</strong>{label}</span>
                    ))}
                  </div>
                </div>
                <div className="mt-5 flex flex-col gap-3">
                  <input
                    value={subSearch}
                    onChange={(e) => setSubSearch(e.target.value)}
                    placeholder="Search client, contact, ticket, file…"
                    aria-label="Search clients"
                    className="h-10 w-full rounded-xl border border-white/10 bg-white/5 px-4 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-500/50"
                  />
                  <div className="flex flex-wrap gap-2">
                    <div className="flex flex-wrap rounded-xl bg-white/5 p-1 text-xs">
                      {(['all', 'open', 'assigned', 'paid'] as const).map((f) => (
                        <button key={f} onClick={() => setSubFilter(f)} className={`rounded-lg px-3 py-1.5 capitalize ${subFilter === f ? 'bg-cyan-500 text-white' : 'text-slate-400 hover:text-white'}`}>
                          {f}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap rounded-xl bg-white/5 p-1 text-xs">
                      {([['all', 'All types'], ['academic', 'Academic'], ['media', 'Visuals'], ['systems', 'Systems']] as const).map(([v, label]) => (
                        <button key={v} onClick={() => setTypeFilter(v)} className={`rounded-lg px-3 py-1.5 ${typeFilter === v ? 'bg-violet-500 text-white' : 'text-slate-400 hover:text-white'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => setDeadlineSort((v) => !v)}
                      aria-pressed={deadlineSort}
                      title="Sort open folders and briefs by remaining hours"
                      className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${deadlineSort ? 'bg-cyan-500 text-white' : 'bg-white/5 text-slate-400 hover:text-white'}`}
                    >
                      {deadlineSort && <Check className="size-3" />} Deadline sort
                    </button>
                  </div>
                </div>
                {isSuperAdmin && <FlaggedContacts flags={flagged} onUpdate={setFlagged} />}
              </div>

              {visibleFolders.length === 0 ? (
                <div className={`${glass} rounded-3xl p-10 text-center text-sm text-slate-500`}>
                  <FileText className="mx-auto mb-3 size-10 opacity-50" />
                  {folders.length === 0 ? 'No clients yet. Briefs and chat files appear here automatically.' : 'Nothing matches this filter.'}
                </div>
              ) : (
                visibleFolders.map((g) => {
                  const openJobs = g.briefs.filter((s) => !s.paidAt).length
                  const value = g.briefs.reduce((t, s) => t + Number(s.priceGhs || 0), 0)
                  const title = g.name || g.contact || 'Unnamed client'
                  return (
                    <details key={g.key} open={openJobs > 0 || !!subSearch} className={`${glass} group rounded-3xl`}>
                      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-4 sm:p-5">
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400/30 to-indigo-500/30 text-sm font-bold text-cyan-100">
                          {title.replace(/^[^a-z0-9]+/i, '').charAt(0).toUpperCase() || '?'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-white" title={title}>{title}</p>
                          <p className="truncate text-xs text-slate-400">{g.contact && g.contact !== title ? g.contact : g.name ? '' : 'No contact given'}</p>
                          {flaggedKeys.has(g.key) && <span title="This contact is flagged as high risk" className="mt-1 inline-flex w-fit items-center gap-1 rounded-full border border-rose-300/30 bg-rose-400/10 px-2 py-0.5 text-[10px] font-bold text-rose-200"><AlertTriangle className="size-3" /> High-risk flag</span>}
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <span className="rounded-full bg-cyan-300/10 px-2 py-0.5 text-cyan-200">{g.briefs.length} brief{g.briefs.length === 1 ? '' : 's'}</span>
                          <span className="rounded-full bg-violet-300/10 px-2 py-0.5 text-violet-200">{g.files.length} file{g.files.length === 1 ? '' : 's'}</span>
                          {openJobs > 0 && <span className="rounded-full bg-amber-300/10 px-2 py-0.5 text-amber-200">{openJobs} active</span>}
                          {value > 0 && <span className="rounded-full bg-emerald-300/10 px-2 py-0.5 text-emerald-200">GHS {value.toFixed(0)}</span>}
                        </div>
                        {isSuperAdmin && (
                          <button
                            onClick={async (e) => {
                              e.preventDefault()
                              const label = g.name || g.contact || 'this client'
                              const ok = await superDelete('brief', g.briefs.map((b) => b.id), `Delete ALL ${g.briefs.length} brief(s) and ${g.files.length} file(s) for ${label}?`)
                              if (!ok) return
                              if (g.files.length) {
                                const res = await fetch('/api/admin/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'upload', ids: g.files.map((x) => x.id) }) })
                                const d = await res.json().catch(() => ({}))
                                if (d.files?.length) await createClient().storage.from('uploads').remove(d.files)
                              }
                              setIntake((rows) => rows.filter((r) => !g.briefs.some((b) => b.id === r.id)))
                              setUploads((rows) => rows.filter((r) => !g.files.some((x) => x.id === r.id)))
                            }}
                            title="Delete all of this client's briefs and files" aria-label="Delete client data"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"
                          ><Trash2 className="size-4" /></button>
                        )}
                        <ChevronDown className="size-4 text-slate-500 transition group-open:rotate-180" />
                      </summary>

                      <div className="flex flex-col gap-4 border-t border-white/10 p-4 sm:p-5">
                        {g.briefs.length > 0 && (
                          <div>
                            <p className="mb-2 text-[11px] font-bold uppercase tracking-[.16em] text-slate-500">Briefs</p>
                            <div className="flex flex-col gap-3">
                              {g.briefs.map((s) => (
                    <div key={s.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
                            <span className="truncate" title={briefTitle(s)}>{briefTitle(s)}</span>
                            <button
                              onClick={() => {
                                const t = window.prompt('Brief title', s.title || briefTitle(s))
                                if (t && t.trim()) updateBrief(s.id, { action: 'rename', title: t })
                              }}
                              aria-label={`Rename ${s.ticketId}`}
                              title="Rename"
                              className="shrink-0 rounded p-0.5 text-slate-500 hover:text-cyan-300"
                            >
                              <Pencil className="size-3" />
                            </button>
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span className="font-mono text-cyan-300/80">{s.ticketId}</span> · {s.serviceType}
                            <AgingBadge brief={s} />
                            <FollowUpNoteButton ticketId={s.ticketId} staleFlag={s.staleFlag} title={briefTitle(s)} />
                            {deadlineSort && !s.paidAt && (() => {
                              const ts = extractDeadline(s)
                              if (ts === null) return null
                              const hours = Math.ceil((ts - Date.now()) / 3_600_000)
                              const tone = hours < 3 ? 'bg-rose-400/15 text-rose-200' : hours < 12 ? 'bg-amber-300/15 text-amber-200' : 'bg-emerald-300/15 text-emerald-200'
                              const amount = Math.max(1, Math.abs(hours))
                              const phrase = hours < 0
                                ? `Overdue by ${amount} ${amount === 1 ? 'hour' : 'hours'}`
                                : `${amount} ${amount === 1 ? 'hour' : 'hours'} left`
                              return <span title={formatDeadline(ts)} className={`rounded-full px-2 py-0.5 text-[10px] ${tone}`}>{phrase}</span>
                            })()}
                          </p>
                        </div>
                        <span className="flex items-center gap-2">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] ${s.paidAt ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>{s.status || 'Pending Quote'}</span>
                          {(!!s.paidAt || /delivered|complete|paid/i.test(s.status || '')) && s.qaSignedOffAt && (
                            <span title={fmtTime(s.qaSignedOffAt)} className="rounded-full bg-emerald-300/10 px-2 py-0.5 text-[10px] text-emerald-200">
                              Quality assurance signed off {fmtTime(s.qaSignedOffAt)}
                            </span>
                          )}
                          <button onClick={() => downloadBriefPacket(s)} title="Download sanitized specialist packet" aria-label={`Packet for ${s.ticketId}`} className="rounded-lg border border-cyan-300/25 bg-cyan-300/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-200 hover:border-cyan-300/60 hover:text-cyan-100">Packet</button>
                          {isSuperAdmin && (
                            <>
                              <button onClick={() => setEditing(editing === s.id ? null : s.id)} title="Edit everything" aria-label={`Edit ${s.ticketId}`} className="rounded-lg border border-white/10 px-2 py-0.5 text-[11px] text-slate-300 hover:border-cyan-300/50 hover:text-cyan-200">Edit</button>
                              <button
                                onClick={async () => { if (await superDelete('brief', [s.id], `Delete brief ${s.ticketId} "${briefTitle(s)}" and its attachment?`)) setIntake((rows) => rows.filter((r) => r.id !== s.id)) }}
                                title="Delete brief" aria-label={`Delete ${s.ticketId}`} className="shrink-0 rounded p-0.5 text-slate-500 hover:text-rose-300"
                              ><Trash2 className="size-3.5" /></button>
                            </>
                          )}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {[s.scope, s.urgency ? urgencyLabel(s.urgency) : null, s.createdAt ? fmtTime(s.createdAt) : null].filter(Boolean).join(' · ')}
                      </p>
                      {editing === s.id && (
                        <BriefEditor brief={s} onClose={() => setEditing(null)} onSaved={(d) => setIntake((rows) => rows.map((r) => (r.id === s.id ? { ...r, ...(d as Partial<IntakeRow>) } : r)))} />
                      )}
                      {s.briefDetails && <details className="mt-2 text-sm text-slate-300"><summary className="cursor-pointer select-none text-xs text-cyan-300 hover:text-cyan-200">Read brief</summary><p className="mt-2 whitespace-pre-wrap leading-6">{s.briefDetails}</p></details>}
                      {s.fileUrls && isFileLink(s.fileUrls) && (
                        <a href={s.fileUrls} target="_blank" rel="noopener noreferrer" download className="mt-3 inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-3 py-2 text-xs font-bold text-white hover:from-cyan-400 hover:to-blue-500">
                          <Download className="size-4" /> Download attachment
                        </a>
                      )}
                      <details className="mt-3">
                        <summary className="cursor-pointer select-none text-xs text-cyan-300 hover:text-cyan-200">Handoff summary</summary>
                        <div className="mt-2"><DeliverySummary brief={s} /></div>
                      </details>
                      {!!s.assignedTo && !s.paidAt && (
                        <QaChecklist
                          briefId={s.id}
                          checklist={s.qaChecklist}
                          signedOffAt={s.qaSignedOffAt}
                          handoffNote={s.handoffNote}
                          onSaved={(data) => setIntake((rows) => rows.map((r) => (r.id === s.id ? { ...r, ...(data as Partial<IntakeRow>) } : r)))}
                        />
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-xs">
                        <span className="text-slate-400">
                          {s.referrerName ? <>Referred by <strong className="text-cyan-200">{s.referrerName}</strong></> : 'No referral'}
                        </span>
                        {s.paidAt ? (
                          <span className="ml-auto flex flex-wrap items-center gap-2">
                            <span className="text-emerald-300">
                              Paid · {s.assigneeName || 'Agent'} · GHS {Number(s.priceGhs).toFixed(2)} · commission GHS {Number(s.commissionGhs || 0).toFixed(2)}
                              {Number(s.overrideGhs || 0) > 0 && <> · override GHS {Number(s.overrideGhs).toFixed(2)}</>}
                            </span>
                            {s.commissionStatus === 'AVAILABLE' ? (
                              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">Available for MoMo</span>
                            ) : (
                              <button
                                onClick={() => window.confirm(`Confirm the client signed off on ${s.ticketId}? This releases commission for payout.`) && updateBrief(s.id, { action: 'clientSignoff' })}
                                disabled={payingId === s.id}
                                className="h-8 rounded-lg border border-emerald-300/30 px-2 text-[11px] font-bold text-emerald-200 hover:bg-emerald-400/10 disabled:opacity-50"
                              >Client signed off</button>
                            )}
                            <button
                              onClick={() => updateBrief(s.id, { action: 'revision' })}
                              disabled={payingId === s.id || (s.revisionCount ?? 0) >= 2 || !!s.clientSignoffAt}
                              title="Increment the client revision count; the limit is two rounds"
                              className="h-8 rounded-lg border border-white/10 px-2 text-[11px] text-slate-300 hover:border-cyan-300/40 disabled:opacity-50"
                            >Revision {s.revisionCount ?? 0} of 2</button>
                          </span>
                        ) : (
                          <span className="ml-auto flex flex-wrap items-center gap-2">
                            {s.assigneeName && (
                              <span className="text-cyan-200">Assigned: <strong>{s.assigneeName}</strong> · GHS {Number(s.priceGhs).toFixed(2)}</span>
                            )}
                            <select
                              value={agentDraft[s.id] ?? (s.assignedTo ? String(s.assignedTo) : '')}
                              onChange={(e) => setAgentDraft((d) => ({ ...d, [s.id]: e.target.value }))}
                              aria-label={`Assign ${s.ticketId} to`}
                              className="h-9 rounded-lg border border-white/10 bg-white/10 px-2 text-white"
                            >
                              <option value="" className="bg-slate-900">Assign to…</option>
                              {staff.map((a) => (
                                <option key={a.id} value={a.id} className="bg-slate-900">{a.name}{a.field ? ` · ${a.field}` : ''}</option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              inputMode="decimal"
                              placeholder="Price GHS"
                              value={priceDraft[s.id] ?? (s.priceGhs ? String(Number(s.priceGhs)) : '')}
                              onChange={(e) => setPriceDraft((d) => ({ ...d, [s.id]: e.target.value }))}
                              aria-label={`Job price for ${s.ticketId}`}
                              className="h-9 w-28 rounded-lg border border-white/10 bg-white/10 px-2 text-white outline-none focus:border-cyan-500/50"
                            />
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              inputMode="decimal"
                              placeholder="Specialist fee GHS"
                              value={specialistDraft[s.id] ?? (s.specialistFeeGhs ? String(Number(s.specialistFeeGhs)) : '')}
                              onChange={(e) => setSpecialistDraft((d) => ({ ...d, [s.id]: e.target.value }))}
                              aria-label={`Specialist fee for ${s.ticketId}`}
                              className="h-9 w-32 rounded-lg border border-white/10 bg-white/10 px-2 text-white outline-none focus:border-cyan-500/50"
                            />
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              inputMode="decimal"
                              placeholder="Net margin GHS"
                              value={marginDraft[s.id] ?? (s.quoteNetMarginGhs ? String(Number(s.quoteNetMarginGhs)) : '')}
                              onChange={(e) => setMarginDraft((d) => ({ ...d, [s.id]: e.target.value }))}
                              aria-label={`Quote net margin for ${s.ticketId}`}
                              className="h-9 w-32 rounded-lg border border-white/10 bg-white/10 px-2 text-white outline-none focus:border-cyan-500/50"
                            />
                            <button
                              onClick={() => updateBrief(s.id, {
                                action: 'assign',
                                assignedTo: Number(agentDraft[s.id] ?? s.assignedTo),
                                priceGhs: Number(priceDraft[s.id] ?? s.priceGhs),
                                ...(specialistDraft[s.id] ? { specialistFeeGhs: Number(specialistDraft[s.id]) } : {}),
                                ...(marginDraft[s.id] ? { quoteNetMarginGhs: Number(marginDraft[s.id]) } : {}),
                              })}
                              disabled={payingId === s.id || !(agentDraft[s.id] ?? s.assignedTo) || !(priceDraft[s.id] ?? s.priceGhs)}
                              className="h-9 rounded-lg bg-cyan-500/20 px-3 font-bold text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-50"
                            >
                              {s.assignedTo ? 'Update' : 'Assign'}
                            </button>
                            {!!s.assignedTo && !/delivered|complete/i.test(s.status || '') && (
                              <button
                                onClick={() => updateBrief(s.id, { action: 'deliver' })}
                                disabled={payingId === s.id}
                                title="Requires all four quality-assurance checks and sign-off"
                                className="h-9 rounded-lg border border-[#00F0FF]/30 px-3 font-bold text-[#00F0FF] hover:bg-[#00F0FF]/10 disabled:opacity-50"
                              >
                                Mark delivered
                              </button>
                            )}
                            {s.assignedTo && (isSuperAdmin || isSubAdmin) && (
                              <button
                                onClick={() => window.confirm(`Mark ${s.ticketId} as paid? Commission becomes earned and the job is locked.`) && updateBrief(s.id, { action: 'paid' })}
                                disabled={payingId === s.id}
                                className="h-9 rounded-lg bg-emerald-500/20 px-3 font-bold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50"
                              >
                                Mark paid
                              </button>
                            )}
                          </span>
                        )}
                      </div>
                      {payError[s.id] && <p role="alert" className="mt-2 text-xs text-rose-300">{payError[s.id]}</p>}
                    </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {g.files.length > 0 && (
                          <div>
                            <p className="mb-2 text-[11px] font-bold uppercase tracking-[.16em] text-slate-500">Chat files</p>
                            <div className="flex flex-col gap-2">
                              {g.files.map((f) => (
                    <div key={f.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                        <FileText className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white" title={f.file_name}>{f.file_name}</p>
                        <p className="text-[11px] text-slate-500">
                          {f.uploaded_by === 'client' ? 'From client' : 'From staff'} · {fmtSize(f.file_size)} · {fmtTime(f.created_at)}
                        </p>
                      </div>
                      <a
                        href={f.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                        className="flex shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-3 py-2 text-xs font-bold text-white hover:from-cyan-400 hover:to-blue-500"
                      >
                        <Download className="size-4" /> Download
                      </a>
                      {isSuperAdmin && (
                        <button
                          onClick={async () => { if (await superDelete('upload', [f.id], `Delete the file "${f.file_name}"?`)) setUploads((rows) => rows.filter((r) => r.id !== f.id)) }}
                          title="Delete file" aria-label={`Delete ${f.file_name}`} className="shrink-0 rounded p-0.5 text-slate-500 hover:text-rose-300"
                        ><Trash2 className="size-4" /></button>
                      )}
                    </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </details>
                  )
                })
              )}
            </div>
          )}

          {/* Chats Tab */}
          {tab === 'Chats' && !isSpecialist && (
            <div className={`${glass} mt-8 rounded-3xl p-5 sm:p-6`}>
              <div className="flex items-center justify-between">
                <div>
                  <AnimatedHeading as="h2" className="font-bold">Live Chats</AnimatedHeading>
                  <p className="mt-1 text-xs text-slate-500">{conversations.length} conversation{conversations.length === 1 ? '' : 's'} · {unread} unread</p>
                </div>
                <a
                  href="/agent/chat"
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-bold text-white hover:from-cyan-400 hover:to-blue-500"
                >
                  <MessageCircle className="size-4" /> Open Chat Console
                </a>
              </div>
              {conversations.length === 0 ? (
                <div className="mt-6 text-center py-12 text-slate-500">
                  <MessageCircle className="size-12 mx-auto mb-4 opacity-50" />
                  <p>No conversations yet</p>
                </div>
              ) : (
                <div className="mt-6 flex flex-col gap-2">
                  {conversations.map((c) => (
                    <a
                      key={c.id}
                      href="/agent/chat"
                      className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 hover:bg-white/10"
                    >
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-600 text-sm font-bold text-white">C</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-white">{c.clientName}</span>
                          <span className="text-[10px] text-slate-500">{c.time}</span>
                        </div>
                        <p className="truncate text-xs text-slate-400" title={c.lastMessage}>{c.lastMessage}</p>
                      </div>
                      {c.unread > 0 && (
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-cyan-500 text-[10px] font-bold text-white">
                          {c.unread}
                        </span>
                      )}
                      {isSuperAdmin && (
                        <button
                          onClick={async (e) => {
                            e.preventDefault()
                            if (await superDelete('conversation', [c.id], `Delete the whole conversation with ${c.clientName}, including all messages and files?`)) {
                              setConversations((rows) => rows.filter((r) => r.id !== c.id))
                              setUploads((rows) => rows.filter((r) => r.conversation_id !== c.id))
                            }
                          }}
                          title="Delete conversation"
                          aria-label={`Delete conversation with ${c.clientName}`}
                          className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'Leaderboard' && !isSpecialist && <div className="mt-8"><Leaderboard /></div>}

          {tab === 'Feedback' && (isSuperAdmin || isSubAdmin) && (
            <div className="mt-8"><FeedbackManager /></div>
          )}

          {tab === 'Complaints' && !isSpecialist && (
            <div className="mt-8 flex flex-col gap-5">
              {!isSuperAdmin && <ContactSuperAdmin />}
              <ComplaintsInbox isSuperAdmin={isSuperAdmin} />
              <a href="/complaints" className="text-xs text-cyan-300 hover:underline">Need to raise a complaint yourself? Open the complaint form →</a>
            </div>
          )}

          {/* Announcements Tab */}
          {tab === 'Announcements' && !isSpecialist && (
            <div className="mt-8"><Announcements role={user.role} field={user.field} /></div>
          )}

          {/* Settings Tab (Super Admin only) */}
          {tab === 'Settings' && isSuperAdmin && (
            <div className="mt-8 grid gap-6 xl:grid-cols-[1fr_300px]">
              {/* Connectors */}
              <div className={`${glass} rounded-3xl p-5 sm:p-6`}>
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <AnimatedHeading as="h2" className="font-bold">Commission</AnimatedHeading>
                    <p className="mt-1 text-xs text-slate-500">Applies to every job price set when assigning.</p>
                  </div>
                  {settingsError && <span role="alert" className="text-xs text-rose-300">{settingsError}</span>}
                  {settingsSaved && (
                    <span className="flex items-center gap-1 text-xs text-emerald-400">
                      <Check className="size-4" /> Saved
                    </span>
                  )}
                </div>

                <div className="max-w-xs">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-400 mb-2">
                    <Percent className="size-4" /> Agent commission (% of job price)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={commissionPercent}
                    onChange={e => setCommissionPercent(e.target.value)}
                    placeholder="10"
                    className="w-full h-11 rounded-xl border border-white/10 bg-white/5 px-4 text-sm text-white placeholder:text-slate-600 outline-none focus:border-cyan-500/50"
                  />
                  <p className="mt-2 text-[11px] text-slate-500">Agents earn this % of the job price when a brief from their link is marked paid.</p>
                </div>

                <div className="mt-8 border-t border-white/10 pt-6">
                  <AnimatedHeading as="h3" className="font-semibold">Your contact handles</AnimatedHeading>
                  <p className="mt-1 text-xs text-slate-500">Shown to admins (never to clients or agents) so they can reach you directly.</p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {([
                      ['whatsapp', 'WhatsApp number', '233206478727'],
                      ['telegram', 'Telegram username', 'GeminiNexusAdmin'],
                      ['instagram', 'Instagram username', 'yourhandle'],
                      ['snapchat', 'Snapchat username', 'yourhandle'],
                      ['email', 'Email', 'you@gmail.com'],
                    ] as const).map(([k, label, ph]) => (
                      <label key={k} className="text-xs text-slate-400">
                        {label}
                        <input
                          value={handles[k]}
                          onChange={(e) => setHandles((h) => ({ ...h, [k]: e.target.value }))}
                          placeholder={ph}
                          className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-white/5 px-4 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-500/50"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <AssetManager />

                <button
                  onClick={saveSettings}
                  disabled={settingsLoading}
                  className="mt-6 flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-3 text-sm font-bold text-white hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50"
                >
                  {settingsLoading ? (
                    <div className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <Save className="size-4" />
                  )}
                  Save Changes
                </button>
              </div>

              <div className="xl:col-start-1"><ChatbotSettings /></div>

              {/* Info Card */}
              <div className={`${glass} rounded-3xl p-5 h-fit xl:row-span-2`}>
                <ShieldCheck className="size-6 text-emerald-400" />
                <AnimatedHeading as="h3" className="mt-4 font-bold">Security</AnimatedHeading>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  Only the super admin can change commission and chatbot settings. Clients reach you through Live Chat and the homepage assistant.
                </p>
                <div className="mt-4 pt-4 border-t border-white/10">
                  <p className="text-xs text-slate-500">Last updated</p>
                  <p className="text-sm text-white mt-1">Just now</p>
                </div>
              </div>
            </div>
          )}
    </DashboardShell>
  )
}
