'use client'
import { AnimatedHeading } from '@/components/visual/animated-heading'

import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { Send, ArrowLeft, Paperclip, CheckCheck, Check, FileText, Download, Loader2, AlertCircle, X, Pencil, Mic, Square, Search, ChevronDown, MoreVertical, CornerUpLeft, Trash2 } from 'lucide-react'
import { WebCall } from '@/components/web-call'
import { TypingBubble, SENT_BUBBLE, RECEIVED_BUBBLE } from '@/components/chat/chat-bits'
import { Lightbox } from '@/components/lightbox'
import { BrandLogo } from '@/components/branding'
import { prepareImageFile } from '@/lib/image-prep'
import { createClient } from '@/lib/supabase/client'
import { uploadStorageFile } from '@/lib/client-upload'
import { FILE_LINK_SOURCE, embeddedFileUrl, fileLinkRegex, isFileLink } from '@/lib/storage-link'
import { previewText } from '@/lib/text'
import { hasStaff, usePresence } from '@/lib/presence'
import { logError } from '@/lib/log'

type Reactions = Record<string, string[]>
type Message = {
  id: number | string
  text: string
  sender: 'user' | 'agent'
  bot?: boolean
  createdAt: string
  read?: boolean
  pending?: boolean
  replyTo?: number | null
  editedAt?: string | null
  deletedAt?: string | null
  reactions?: Reactions | null
  senderLabel?: string
}

type DbMessage = {
  id: number
  conversation_id: number
  sender_type: string
  sender_id?: number | null
  content: string
  read: boolean | null
  created_at: string
  reply_to?: number | null
  edited_at?: string | null
  deleted_at?: string | null
  reactions?: Reactions | null
}

type Stored = { name: string; contact?: string; convoId: number | null; named?: boolean }

const STORAGE_KEY = 'inquire_client'
const MAX_FILE_BYTES = 25 * 1024 * 1024
const QUICK_STARTS = ['I need a quote for an assignment', 'I want to check on my brief', 'I have an urgent deadline']
const REACTION_EMOJI = ['👍', '❤️', '😂', '😮', '🙏']

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

function dayLabel(iso: string) {
  const d = new Date(iso)
  if (d.toDateString() === new Date().toDateString()) return 'Today'
  if (d.toDateString() === new Date(Date.now() - 86_400_000).toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

const rowToMessage = (r: DbMessage): Message => ({
  id: r.id,
  text: r.content,
  sender: r.sender_type === 'client' ? 'user' : 'agent',
  bot: r.sender_type === 'bot',
  senderLabel: r.sender_type === 'bot' ? 'Nexa' : r.sender_type === 'owner' ? 'Owner' : r.sender_type === 'specialist' ? 'Nexus specialist' : r.sender_type === 'client' ? undefined : 'Nexus support',
  createdAt: r.created_at,
  read: r.read ?? false,
  replyTo: r.reply_to ?? null,
  editedAt: r.edited_at ?? null,
  deletedAt: r.deleted_at ?? null,
  reactions: r.reactions ?? null,
})

// "📎 name\nurl" -> file card (absolute Supabase URL or same-origin R2 link)
function parseFile(text: string) {
  const m = text.match(new RegExp(`^📎 (.+)\\n(${FILE_LINK_SOURCE})$`))
  return m ? { name: m[1], url: m[2], isImage: /\.(png|jpe?g|gif|webp|avif)$/i.test(m[1]), isAudio: false } : null
}

function parseAudio(text: string) {
  const url = embeddedFileUrl(text, '🎙️ Voice message')
  return url ? { url } : null
}

function Linkified({ text }: { text: string }) {
  return (
    <>
      {text.split(fileLinkRegex('g')).map((part, i) =>
        isFileLink(part) ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all underline text-cyan-300 hover:text-cyan-200">
            {part}
          </a>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  )
}

const displayName = (p: Stored | null) => (!p ? 'Client' : p.contact ? `${p.name} (${p.contact})` : p.name)

export default function ChatPage() {
  const supabase = useMemo(
    () => (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? createClient() : null),
    []
  )
  const { state: presenceState, synced: presenceSynced } = usePresence('visitor')
  const online: boolean | null = presenceSynced ? hasStaff(presenceState) : null
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [convoId, setConvoId] = useState<number | null>(null)
  const [profile, setProfile] = useState<Stored | null>(null)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [contactDraft, setContactDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [uploadName, setUploadName] = useState('')
  const [error, setError] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const [recording, setRecording] = useState(false)
  const [lightbox, setLightbox] = useState<{ url: string; name?: string } | null>(null)
  const [peerTyping, setPeerTyping] = useState(false)
  const [atBottom, setAtBottom] = useState(true)
  const [unseen, setUnseen] = useState(0)
  const [showSearch, setShowSearch] = useState(false)
  const [search, setSearch] = useState('')
  const [menuFor, setMenuFor] = useState<number | null>(null)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [editing, setEditing] = useState<Message | null>(null)
  const chRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(null)
  const atBottomRef = useRef(true)
  const typingSentRef = useRef(0)

  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    atBottomRef.current = near
    setAtBottom(near)
    if (near) setUnseen(0)
  }
  const jumpToBottom = () => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
    setUnseen(0)
  }
  const emitTyping = () => {
    const now = Date.now()
    if (now - typingSentRef.current > 1500) {
      typingSentRef.current = now
      chRef.current?.send({ type: 'broadcast', event: 'typing', payload: { sender: 'client' } })
    }
  }

  // Message actions (client can act on its own messages; react to any)
  const react = async (m: Message, emoji: string) => {
    if (!supabase || typeof m.id !== 'number') return
    setMenuFor(null)
    const current: Reactions = { ...(m.reactions || {}) }
    const who = 'client'
    const has = current[emoji]?.includes(who)
    const next: Reactions = {}
    for (const [e, arr] of Object.entries(current)) {
      const filtered = arr.filter((x) => x !== who)
      if (filtered.length) next[e] = filtered
    }
    if (!has) next[emoji] = [...(next[emoji] || []), who]
    setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, reactions: next } : x)))
    await supabase.from('messages').update({ reactions: next }).eq('id', m.id)
  }
  const unsend = async (m: Message) => {
    if (!supabase || typeof m.id !== 'number') return
    setMenuFor(null)
    if (!window.confirm('Delete this message for everyone?')) return
    setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, deletedAt: new Date().toISOString() } : x)))
    await supabase.from('messages').update({ deleted_at: new Date().toISOString() }).eq('id', m.id)
  }
  const startEdit = (m: Message) => {
    setMenuFor(null)
    setReplyTo(null)
    setEditing(m)
    setInput(m.text)
    textRef.current?.focus()
  }
  const startReply = (m: Message) => {
    setMenuFor(null)
    setEditing(null)
    setReplyTo(m)
    textRef.current?.focus()
  }


  const save = (next: Stored) => {
    setProfile(next)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  }

  // Persistent client identity
  useEffect(() => {
    let stored: Stored | null = null
    try {
      stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    } catch {}
    if (!stored?.name) stored = { name: `Client #${Math.floor(1000 + Math.random() * 9000)}`, convoId: null }
    save(stored)
    if (stored.convoId) setConvoId(stored.convoId)
    setNameDraft(stored.named ? stored.name : '')
    setContactDraft(stored.contact || '')
    // Pre-fill from the chatbot handoff (?message=) or the brief success screen (?ticket=)
    const params = new URLSearchParams(window.location.search)
    const tp = params.get('ticket')
    if (tp) setTicketRef(tp.toUpperCase())
    const preset = params.get('message') || (params.get('ticket') ? `Hi, I just submitted brief ${params.get('ticket')}.` : '')
    if (preset) {
      setInput(preset.slice(0, 1000))
      window.history.replaceState(null, '', '/chat')
    }
  }, [])

  // Greeting + away message from the admin's chatbot settings
  const [botCfg, setBotCfg] = useState<{ greeting: string; away: string; autoReplyEnabled: boolean }>({ greeting: '', away: '', autoReplyEnabled: false })
  const [ticketRef, setTicketRef] = useState<string | null>(null)
  const [awayInfo, setAwayInfo] = useState<{ away: boolean; awayMessage: string; queuePosition: number } | null>(null)
  const [ticketBusy, setTicketBusy] = useState(false)
  useEffect(() => {
    fetch('/api/chatbot')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setBotCfg({ greeting: d.greeting || '', away: d.awayMessage || '', autoReplyEnabled: d.autoReplyEnabled !== false }))
      .catch(() => {})
    // Tell admins a possible client is here (once per browser session)
    if (!sessionStorage.getItem('nexus_visit_alerted')) {
      sessionStorage.setItem('nexus_visit_alerted', '1')
      const returning = !!JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')?.convoId
      fetch('/api/chat/visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returning }) }).catch(() => {})
    }
  }, [])

  // Restore a ticket-bound browser session (cookie) when present.
  useEffect(() => {
    fetch('/api/chat/session')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.conversationId) {
          setConvoId(d.conversationId)
          if (d.away !== undefined) setAwayInfo({ away: d.away, queuePosition: d.queuePosition, awayMessage: d.awayMessage })
        }
      })
      .catch(() => {})
  }, [])

  // While the client's latest message has no human reply, keep nudging all admins.
  // The server throttles these reminders to one every 3 minutes.
  const lastSender = messages.filter((m) => !m.bot).at(-1)?.sender
  useEffect(() => {
    if (!convoId || lastSender !== 'user') return
    const ping = () => {
      // Never nudge admins from a background tab.
      if (document.visibilityState !== 'visible') return
      fetch('/api/chat/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ conversationId: convoId }) }).catch(() => {})
    }
    const t = setInterval(ping, 60_000)
    return () => clearInterval(t)
  }, [convoId, lastSender])

  // History + realtime (new messages and read receipts)
  useEffect(() => {
    if (!supabase || !convoId) return
    let active = true
    // When a conversation is opened and visible, mark its messages + the user's
    // notifications for it as read in one server transaction.
    if (convoId) {
      fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: convoId })
      }).then(() => {}).catch(() => {})
    }
    supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', convoId)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (active && data) setMessages((data as DbMessage[]).map(rowToMessage))
      })

    const filter = `conversation_id=eq.${convoId}`
    let typingTimer: ReturnType<typeof setTimeout>
    const channel = supabase
      .channel(`chat-client-${convoId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter }, (payload) => {
        const r = payload.new as DbMessage
        setMessages((prev) => (prev.some((m) => m.id === r.id) ? prev : [...prev, rowToMessage(r)]))
        if (!atBottomRef.current && r.sender_type !== 'client') setUnseen((n) => n + 1)
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter }, (payload) => {
        const r = payload.new as DbMessage
        setMessages((prev) => prev.map((m) => (m.id === r.id ? { ...m, ...rowToMessage(r), pending: false } : m)))
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload?.sender === 'agent') {
          setPeerTyping(true)
          clearTimeout(typingTimer)
          typingTimer = setTimeout(() => setPeerTyping(false), 2500)
        }
      })
      .subscribe()
    chRef.current = channel

    return () => {
      active = false
      clearTimeout(typingTimer)
      chRef.current = null
      supabase.removeChannel(channel)
    }
  }, [convoId, supabase])

  useEffect(() => {
    if (atBottomRef.current) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, uploadName])

  // Auto-grow the composer
  useEffect(() => {
    const el = textRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [input])

  const ensureConversation = useCallback(async (fresh = false): Promise<number | null> => {
    if (!supabase || !profile) return null
    if (convoId && !fresh) return convoId
    try {
      const res = await fetch('/api/chat/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start', ticketId: ticketRef || undefined, contact: contactDraft || profile.contact || undefined }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.conversationId) return null
      const id = data.conversationId as number
      setConvoId(id)
      save({ ...profile, convoId: id })
      if (data.away !== undefined) setAwayInfo({ away: data.away, queuePosition: data.queuePosition, awayMessage: data.awayMessage })
      return id
    } catch {
      return null
    }
  }, [convoId, profile, supabase, ticketRef, contactDraft])

  // Returns the conversation id on success, or null. The server applies the
  // contact guard (client text is masked when it contains contact details).
  const postMessage = async (content: string, tmpId?: string, replyToId?: number | null, cidOverride?: number | null): Promise<number | null> => {
    try {
      const activeCid = cidOverride ?? convoId
      const res = await fetch('/api/chat/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: activeCid ?? undefined,
          ticketId: activeCid ? undefined : (ticketRef || undefined),
          contact: activeCid ? undefined : (contactDraft || profile?.contact || undefined),
          content,
          replyToId: replyToId ?? null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'send failed')
      const r = data.message
      if (data.conversationId && data.conversationId !== convoId && data.conversationId !== cidOverride) {
        setConvoId(data.conversationId)
        if (profile) save({ ...profile, convoId: data.conversationId })
      }
      if (data.away !== undefined) setAwayInfo({ away: data.away, queuePosition: data.queuePosition, awayMessage: data.awayMessage })
      const mapped = rowToMessage({
        id: r.id, conversation_id: r.conversationId, sender_type: r.senderType, sender_id: r.senderId,
        content: r.content, read: r.read, reply_to: r.replyTo, edited_at: r.editedAt,
        deleted_at: null, reactions: null, created_at: r.createdAt,
      })
      setMessages((prev) => {
        const rest = prev.filter((m) => m.id !== tmpId)
        return rest.some((m) => m.id === mapped.id) ? rest : [...rest, mapped]
      })
      fetch('/api/chat/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ conversationId: data.conversationId }), keepalive: true }).catch(() => {})
      return data.conversationId as number
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Your message didn't send. Check your connection and try again.")
      return null
    }
  }

  const send = async (preset?: string) => {
    const text = (preset ?? input).trim()
    if (!text || sending) return
    if (!supabase) return setError('Chat is not available right now. Please submit a brief through the intake portal instead.')

    // Editing an existing message (server re-runs the contact guard)
    if (editing && typeof editing.id === 'number') {
      setSending(true)
      try {
        const res = await fetch('/api/chat/message', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messageId: editing.id, content: text }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Could not edit that message.')
        const r = data.message
        setMessages((prev) => prev.map((m) => (m.id === r.id ? { ...m, text: r.content, editedAt: r.editedAt } : m)))
        setInput('')
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not edit that message.')
      }
      setEditing(null)
      setSending(false)
      textRef.current?.focus()
      return
    }

    setSending(true)
    setError('')
    if (!preset) setInput('')
    const replyId = replyTo && typeof replyTo.id === 'number' ? replyTo.id : null
    setReplyTo(null)
    const tmpId = `tmp-${Date.now()}`
    setMessages((prev) => [...prev, { id: tmpId, text, sender: 'user', createdAt: new Date().toISOString(), pending: true, replyTo: replyId }])
    const conversationId = await postMessage(text, tmpId, replyId)
    if (conversationId && online === false && botCfg.autoReplyEnabled && supabase) {
      try {
        const { data: latestClientMessage } = await supabase
          .from('messages')
          .select('id, sender_type')
          .eq('conversation_id', conversationId)
          .order('id', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (latestClientMessage?.sender_type === 'client') {
          const response = await fetch('/api/chatbot/answer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question: text }),
          })
          const data = response.ok ? await response.json() : null
          const answer = typeof data?.answer === 'string' && data.answer.trim()
            ? data.answer.trim()
            : botCfg.away || 'Nexa here. I have alerted our admins and will help with what I can. If I cannot answer, someone will follow up.'
          const { data: latestMessage } = await supabase
            .from('messages')
            .select('id, sender_type')
            .eq('conversation_id', conversationId)
            .order('id', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (online === false && latestMessage && latestMessage.id === latestClientMessage.id && latestMessage.sender_type === 'client') {
            await supabase.from('messages').insert({ conversation_id: conversationId, sender_type: 'bot', content: answer, read: true })
          }
        }
      } catch (error) {
        logError('Nexa away reply failed:')
      }
    }
    if (!conversationId) {
      setMessages((prev) => prev.filter((m) => m.id !== tmpId))
      setInput(text)
      setError((prev) => prev || "Your message didn't send. Check your connection and try again.")
    }
    setSending(false)
    textRef.current?.focus()
  }

  const toggleRecording = async () => {
    if (recording) {
      recorderRef.current?.stop()
      setRecording(false)
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || !('MediaRecorder' in window)) {
      setError('Audio recording is not supported on this device. Please type a message instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      audioChunksRef.current = []
      recorder.ondataavailable = (event) => event.data.size && audioChunksRef.current.push(event.data)
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop())
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        if (blob.size > MAX_FILE_BYTES) return setError('That voice message is over 25 MB. Please record a shorter message.')
        setUploadName('voice message')
        try {
          const id = await ensureConversation()
          if (!id) throw new Error()
          const url = await uploadStorageFile(supabase!, blob, 'uploads', 'voice-message.webm')
          await supabase!.from('uploads').insert({ conversation_id: id, file_name: 'Voice message.webm', file_url: url, file_type: blob.type, file_size: blob.size, uploaded_by: 'client' })
          await postMessage(`🎙️ Voice message\n${url}`, undefined, null, id)
        } catch {
          setError('We could not send your voice message. Please try again.')
        } finally {
          setUploadName('')
        }
      }
      recorderRef.current = recorder
      recorder.start()
      setRecording(true)
    } catch {
      setError('Please allow microphone access to record a voice message.')
    }
  }

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !supabase || uploadName) return
    setError('')
    setUploadName(file.name)
    let preparedFile: File
    try {
      const prepared = await prepareImageFile(file)
      preparedFile = prepared instanceof File ? prepared : new File([prepared], file.name, { type: prepared.type || file.type, lastModified: file.lastModified })
    } catch (caught) {
      setUploadName('')
      return setError(caught instanceof Error ? caught.message : 'We could not read that file.')
    }
    try {
      const id = await ensureConversation()
      if (!id) throw new Error()
      const url = await uploadStorageFile(supabase, preparedFile)
      await supabase.from('uploads').insert({
        conversation_id: id,
        file_name: preparedFile.name,
        file_url: url,
        file_type: preparedFile.type || null,
        file_size: preparedFile.size,
        uploaded_by: 'client',
      })
      if (!(await postMessage(`📎 ${file.name}\n${url}`, undefined, null, id))) throw new Error()
    } catch {
      setError(`We couldn't upload ${file.name}. Please try again.`)
    } finally {
      setUploadName('')
    }
  }

  const saveName = async () => {
    if (!profile) return
    const next = {
      ...profile,
      name: nameDraft.trim().slice(0, 60) || profile.name,
      contact: contactDraft.trim().slice(0, 40),
      named: !!nameDraft.trim() || profile.named,
    }
    save(next)
    setEditingName(false)
    if (convoId && supabase) await supabase.from('conversations').update({ client_name: displayName(next) }).eq('id', convoId)
  }

  // Group messages under day headers (filtered by in-chat search)
  const groups = useMemo(() => {
    const term = search.trim().toLowerCase()
    const list = term ? messages.filter((m) => m.text.toLowerCase().includes(term)) : messages
    const out: { day: string; items: Message[] }[] = []
    for (const m of list) {
      const day = dayLabel(m.createdAt)
      if (out.at(-1)?.day !== day) out.push({ day, items: [] })
      out.at(-1)!.items.push(m)
    }
    return out
  }, [messages, search])

  const statusText = peerTyping
    ? 'typing…'
    : online === null ? 'Connecting…' : online ? 'Online now · usually replies in minutes' : "Away · leave a message, we'll reply here"

  return (
    <main className="flex h-[100dvh] flex-col bg-[var(--c1)] text-white">
      {/* Header */}
      <header className="shrink-0 border-b border-white/10 bg-[#0a1929]/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <a href="/" aria-label="Back to homepage" className="rounded-full p-1 text-slate-400 hover:bg-white/5 hover:text-white">
            <ArrowLeft className="size-5" />
          </a>
          <div className="relative">
            <BrandLogo width={40} height={40} className="size-10 rounded-full object-cover ring-2 ring-cyan-300/30" />
            <span className={`absolute bottom-0 right-0 size-3 rounded-full border-2 border-[#0a1929] ${online ? 'bg-emerald-400' : 'bg-slate-500'}`} />
          </div>
          <div className="min-w-0 flex-1">
            <AnimatedHeading as="h1" className="truncate text-sm font-semibold">Gemini Nexus Support</AnimatedHeading>
            <p className={`truncate text-xs ${peerTyping ? 'text-cyan-300' : online ? 'text-emerald-400' : 'text-slate-400'}`} aria-live="polite">{statusText}</p>
          </div>
          <button onClick={() => { setShowSearch((v) => !v); setSearch('') }} aria-label="Search messages" className="flex size-11 items-center justify-center rounded-full text-slate-400 hover:bg-white/5 hover:text-cyan-300"><Search className="size-4" /></button>
          <WebCall conversationId={convoId} role="client" peerLabel="Gemini Nexus Support" />
          <button
            onClick={() => setEditingName((v) => !v)}
            aria-expanded={editingName}
            className="flex min-h-11 max-w-[40%] items-center gap-1 truncate rounded-full border border-white/10 px-3 text-xs text-slate-300 hover:bg-white/5"
          >
            <Pencil className="size-3 shrink-0" /> <span className="truncate">{profile?.named ? profile.name : 'Add your name'}</span>
          </button>
        </div>

        {editingName && (
          <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 pb-3 sm:flex-row">
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Your name"
              aria-label="Your name"
              autoFocus
              className="h-10 flex-1 rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-cyan-500/50"
            />
            <input
              value={contactDraft}
              onChange={(e) => setContactDraft(e.target.value)}
              placeholder="Phone or email (optional)"
              aria-label="Phone number or email"
                            className="h-10 flex-1 rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-cyan-500/50"
            />
            <button onClick={saveName} className="h-10 rounded-xl bg-cyan-500 px-4 text-sm font-bold text-slate-950 hover:bg-cyan-400">
              Save
            </button>
          </div>
        )}
        {showSearch && (
          <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 pb-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} autoFocus placeholder="Search in this chat…" aria-label="Search messages" className="h-9 w-full rounded-xl border border-white/10 bg-white/5 pl-9 pr-3 text-sm outline-none focus:border-cyan-500/50" />
            </div>
            <button onClick={() => { setShowSearch(false); setSearch('') }} aria-label="Close search" className="rounded-full p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"><X className="size-4" /></button>
          </div>
        )}
      </header>

      {ticketRef && !convoId && (
        <div className="shrink-0 border-b border-white/10 bg-[#0a1929] px-4 py-3">
          <form
            className="mx-auto flex max-w-3xl flex-col gap-2 sm:flex-row"
            onSubmit={async (e) => {
              e.preventDefault()
              setTicketBusy(true)
              setError('')
              try {
                const res = await fetch('/api/chat/session', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ ticketId: ticketRef, contact: contactDraft }),
                })
                const data = await res.json().catch(() => ({}))
                if (!res.ok) throw new Error(data.error || 'Could not open that ticket chat.')
                setConvoId(data.conversationId)
                if (profile) save({ ...profile, convoId: data.conversationId, contact: contactDraft })
                if (data.away !== undefined) setAwayInfo({ away: data.away, queuePosition: data.queuePosition, awayMessage: data.awayMessage })
              } catch (caught) {
                setError(caught instanceof Error ? caught.message : 'Could not open that ticket chat.')
              } finally {
                setTicketBusy(false)
              }
            }}
          >
            <input value={contactDraft} onChange={(e) => setContactDraft(e.target.value)} placeholder="Phone or email from your brief" aria-label="Phone or email from your brief" className="h-11 flex-1 rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-cyan-500/50" />
            <button type="submit" disabled={ticketBusy || !contactDraft.trim()} className="min-h-11 rounded-xl bg-cyan-500 px-4 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50">
              {ticketBusy ? 'Opening…' : `Continue chat for ${ticketRef}`}
            </button>
          </form>
        </div>
      )}
      {awayInfo?.away && (
        <div role="status" className="shrink-0 border-b border-white/10 bg-[#0a1929] px-4 py-2 text-center text-xs text-slate-300">
          {awayInfo.awayMessage} You are number {awayInfo.queuePosition} in the queue.
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} onScroll={onScroll} className="relative flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto flex max-w-3xl flex-col gap-2">
          {messages.length === 0 && (
            <div className="flex justify-start">
              <div className={`max-w-[85%] rounded-2xl rounded-bl-md px-3.5 py-2.5 sm:max-w-[70%] ${RECEIVED_BUBBLE}`}>
                <p className="mb-0.5 text-[11px] font-semibold text-cyan-300">Nexus Assistant</p>
                <p className="text-sm leading-relaxed">
                  {(() => {
                    const h = new Date().getHours()
                    return h < 12 ? 'Good morning! ' : h < 17 ? 'Good afternoon! ' : 'Good evening! '
                  })()}
                  {botCfg.greeting || 'Welcome to Gemini Nexus. Tell us what you need and an admin will reply right here.'}
                  {online === false && ' Our team is away right now, but leave a message and we will reply here.'}
                </p>
              </div>
            </div>
          )}
          {messages.length === 0 && (
            <div className="mx-auto mt-6 max-w-md text-center">
              <div className="mx-auto flex size-14 items-center justify-center overflow-hidden rounded-2xl"><BrandLogo width={56} height={56} className="size-14 rounded-2xl object-cover" /></div>
              <AnimatedHeading as="h2" className="mt-4 text-lg font-semibold">Chat with our team</AnimatedHeading>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Tell us what you need. Attach your brief, slides or files with the clip. Replies appear here, so you can come back to this page any time on this device.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {QUICK_STARTS.map((q) => (
                  <button
                    key={q}
                    onClick={() => send(q)}
                    disabled={sending}
                    className="inline-flex min-h-11 items-center rounded-full border border-cyan-300/30 bg-cyan-300/10 px-4 text-xs font-medium text-cyan-100 hover:bg-cyan-300/20 disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {groups.map((g) => (
            <div key={g.day} className="flex flex-col gap-2">
              <div className="my-2 flex justify-center">
                <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-[11px] text-slate-300">{g.day}</span>
              </div>
              {g.items.map((m, idx, arr) => {
                const mine = m.sender === 'user'
                const deleted = !!m.deletedAt
                const file = deleted ? null : parseFile(m.text)
                const audio = deleted ? null : parseAudio(m.text)
                const replied = m.replyTo ? messages.find((x) => x.id === m.replyTo) : null
                const reactions = m.reactions ? Object.entries(m.reactions).filter(([, arr]) => arr.length) : []
                const canEdit = mine && !deleted && !file && !audio
                const prevMsg = arr[idx - 1]
                const nextMsg = arr[idx + 1]
                const groupedWithPrev = !!prevMsg && prevMsg.sender === m.sender && !deleted
                const groupedWithNext = !!nextMsg && nextMsg.sender === m.sender
                return (
                  <div key={m.id} className={`group flex ${mine ? 'justify-end' : 'justify-start'} ${groupedWithPrev ? '-mt-1' : ''}`}>
                    <div
                      className={`relative max-w-[85%] px-3.5 py-2.5 sm:max-w-[70%] ${
                        mine ? SENT_BUBBLE : RECEIVED_BUBBLE
                      } ${
                        mine
                          ? groupedWithNext ? 'rounded-2xl' : 'rounded-2xl rounded-br-md'
                          : groupedWithNext ? 'rounded-2xl' : 'rounded-2xl rounded-bl-md'
                      } ${m.pending ? 'opacity-70' : ''}`}
                    >
                      {!mine && !deleted && !groupedWithPrev && <p className="mb-0.5 text-[11px] font-semibold text-cyan-300">{m.bot ? 'Nexa · auto-reply' : (m.senderLabel || 'Gemini Nexus')}</p>}
                      {replied && (
                        <div className="mb-1 rounded border-l-2 border-cyan-300/60 bg-black/20 px-2 py-1 text-[11px] text-slate-300">
                          <span className="block font-semibold text-cyan-200">{replied.sender === 'user' ? 'You' : 'Gemini Nexus'}</span>
                          <span className="block truncate" title={replied.deletedAt ? 'deleted message' : replied.text}>{replied.deletedAt ? 'deleted message' : previewText(replied.text.replace(/^📎 |^🎙️ /, '').split('\n')[0], 80)}</span>
                        </div>
                      )}
                      {deleted ? (
                        <p className="text-sm italic text-slate-400">🚫 This message was deleted</p>
                      ) : audio ? (
                        <div className="min-w-56">
                          <p className="mb-1 text-xs text-cyan-100">Voice message</p>
                          <audio controls preload="metadata" src={audio.url} className="max-w-full" />
                        </div>
                      ) : file ? (
                        file.isImage ? (
                          <div>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={file.url} alt={file.name} loading="lazy" onClick={() => setLightbox({ url: file.url, name: file.name })} className="mb-1 max-h-64 w-full cursor-zoom-in rounded-xl object-cover" />
                            <span className="flex items-center gap-2 text-xs text-slate-300"><FileText className="size-3.5 shrink-0 text-cyan-300" /><span className="min-w-0 flex-1 truncate">{file.name}</span><a href={file.url} target="_blank" rel="noopener noreferrer" aria-label="Download"><Download className="size-3.5 shrink-0" /></a></span>
                          </div>
                        ) : (
                          <a href={file.url} target="_blank" rel="noopener noreferrer" className="block">
                            <span className="flex items-center gap-3 rounded-xl bg-black/20 p-2.5">
                              <FileText className="size-5 shrink-0 text-cyan-300" />
                              <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
                              <Download className="size-4 shrink-0 text-slate-300" />
                            </span>
                          </a>
                        )
                      ) : (
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                          <Linkified text={m.text} />
                        </p>
                      )}
                      {reactions.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {reactions.map(([e, arr]) => (
                            <button key={e} onClick={() => react(m, e)} className="rounded-full bg-black/30 px-1.5 py-0.5 text-[11px] hover:bg-black/40">{e} {arr.length}</button>
                          ))}
                        </div>
                      )}
                      <div className={`mt-1 flex items-center gap-1 ${mine ? 'justify-end' : ''}`}>
                        {m.editedAt && !deleted && <span className="text-[10px] text-slate-500">edited</span>}
                        <span className="text-[10px] text-slate-400">{fmtTime(m.createdAt)}</span>
                        {mine &&
                          (m.pending ? (
                            <Loader2 className="size-3 animate-spin text-slate-400" aria-label="Sending" />
                          ) : m.read ? (
                            <CheckCheck className="size-4 text-cyan-400" aria-label="Read" />
                          ) : (
                            <Check className="size-4 text-slate-400" aria-label="Sent" />
                          ))}
                      </div>

                      {!deleted && typeof m.id === 'number' && !m.pending && (
                        <button
                          onClick={() => setMenuFor(menuFor === m.id ? null : (m.id as number))}
                          aria-label="Message actions"
                          className={`absolute top-1 opacity-0 transition group-hover:opacity-100 ${mine ? '-left-7' : '-right-7'} rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white ${menuFor === m.id ? 'opacity-100' : ''}`}
                        >
                          <MoreVertical className="size-4" />
                        </button>
                      )}
                      {menuFor === m.id && (
                        <div className={`absolute top-7 z-30 w-40 rounded-xl border border-white/10 bg-[#0b1a28] p-1 shadow-2xl ${mine ? 'right-0' : 'left-0'}`}>
                          <div className="flex justify-between px-1 pb-1">
                            {REACTION_EMOJI.map((e) => (
                              <button key={e} onClick={() => react(m, e)} className="rounded-full p-1 text-lg hover:bg-white/10" aria-label={`React ${e}`}>{e}</button>
                            ))}
                          </div>
                          <button onClick={() => startReply(m)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-slate-200 hover:bg-white/10"><CornerUpLeft className="size-3.5" /> Reply</button>
                          {canEdit && <button onClick={() => startEdit(m)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-slate-200 hover:bg-white/10"><Pencil className="size-3.5" /> Edit</button>}
                          {mine && <button onClick={() => unsend(m)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-rose-300 hover:bg-rose-500/10"><Trash2 className="size-3.5" /> Delete</button>}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}

          {peerTyping && <TypingBubble label="Gemini Nexus is typing" />}

          {uploadName && (
            <div className="flex justify-end">
              <div className={`flex max-w-[85%] items-center gap-2 rounded-2xl rounded-br-md px-3.5 py-2.5 text-sm ${SENT_BUBBLE} opacity-80`}>
                <Loader2 className="size-4 shrink-0 animate-spin" /> <span className="truncate">Uploading {uploadName}…</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-white/10 bg-[#0a1929] px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
        {error && (
          <div role="alert" className="mx-auto mb-2 flex max-w-3xl items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError('')} aria-label="Dismiss">
              <X className="size-4" />
            </button>
          </div>
        )}
        {(replyTo || editing) && (
          <div className="mx-auto mb-2 flex max-w-3xl items-center gap-2 rounded-xl border-l-2 border-cyan-300/60 bg-white/5 px-3 py-2 text-xs">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-cyan-200">{editing ? 'Editing message' : `Replying to ${replyTo?.sender === 'user' ? 'yourself' : 'Gemini Nexus'}`}</p>
              <p className="truncate text-slate-400" title={(editing || replyTo)?.text}>{previewText((editing || replyTo)?.text.replace(/^📎 |^🎙️ /, '').split('\n')[0] ?? '', 90)}</p>
            </div>
            <button onClick={() => { setReplyTo(null); setEditing(null); setInput('') }} aria-label="Cancel" className="rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"><X className="size-4" /></button>
          </div>
        )}
        <div className="mx-auto flex max-w-3xl items-end gap-1.5 rounded-[28px] border border-white/10 bg-[#0F2847] px-2 py-1.5 transition focus-within:border-cyan-400/40">
          <input ref={fileInputRef} type="file" className="hidden" onChange={handleFile} />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={!!uploadName}
            aria-label="Attach a file"
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-white/5 hover:text-cyan-300 disabled:opacity-50"
          >
            <Paperclip className="size-5" />
          </button>
          <textarea
            ref={textRef}
            value={input}
            onChange={(e) => { setInput(e.target.value); emitTyping() }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            placeholder="Type a message"
            aria-label="Message"
            rows={1}
            maxLength={4000}
            className="min-h-11 flex-1 resize-none bg-transparent px-2 py-3 text-sm text-white outline-none placeholder:text-slate-500"
          />
          <button
            onClick={toggleRecording}
            disabled={sending || !!uploadName}
            aria-label={recording ? 'Stop recording' : 'Record voice message'}
            className={`flex size-11 shrink-0 items-center justify-center rounded-full ${recording ? 'bg-rose-500 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-cyan-300'} disabled:opacity-50`}
          >
            {recording ? <Square className="size-4" /> : <Mic className="size-5" />}
          </button>
          <button
            onClick={() => send()}
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-300 to-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/25 transition hover:brightness-110 disabled:opacity-50"
          >
            {sending ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
          </button>
        </div>
        <p className="mx-auto mt-1.5 max-w-3xl text-center text-[10px] text-slate-500">Files up to 25 MB · kept for 7 days · only our admins can see them</p>
      </div>

      {/* Jump to latest */}
      {!atBottom && (
        <button onClick={jumpToBottom} aria-label="Scroll to latest" className="fixed bottom-24 right-5 z-40 flex items-center gap-1 rounded-full bg-[#0f2847] px-3 py-2 text-xs text-white shadow-lg ring-1 ring-white/10 hover:bg-[#143055]">
          <ChevronDown className="size-4" />
          {unseen > 0 && <span className="flex size-4 items-center justify-center rounded-full bg-cyan-500 text-[10px] font-bold">{unseen}</span>}
        </button>
      )}

      {menuFor !== null && <button className="fixed inset-0 z-40 cursor-default" aria-label="Close menu" onClick={() => setMenuFor(null)} />}
      <Lightbox url={lightbox?.url ?? null} name={lightbox?.name} onClose={() => setLightbox(null)} />
    </main>
  )
}
