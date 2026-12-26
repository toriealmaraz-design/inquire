"use client"

import { useState, useEffect, useRef } from 'react'
import { ArrowRight, Check, X, Menu, Search, Zap, LockKeyhole, Pencil, BookOpen, FileText, Code2 } from 'lucide-react'

type IntakeStep = 'q1' | 'q2' | 'q3' | 'q4' | 'q5' | 'done'

interface FormData {
  needHelp?: string
  urgency?: string
  dueDate?: string
  brief?: string
  files?: File[]
  firstName?: string
  contact?: string
  refCode?: string
}

const COLORS = {
  bg: '#09090B',
  accent: '#00F5D4',
  purple: '#7B2CBF',
  card: '#0E0E10',
  text: '#F8FAFC',
  muted: '#94A3B8',
}

export function IntakeFlow() {
  const [step, setStep] = useState<'q1' | 'q2' | 'q3' | 'q4' | 'q5' | 'done'>('q1')
  const [data, setData] = useState<FormData>({})
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Persist to localStorage on every change
  useEffect(() => {
    localStorage.setItem('inquireFlowData', JSON.stringify(data))
  }, [data])

  // Load saved state on mount
  useEffect(() => {
    const saved = localStorage.getItem('inquireFlowData')
    if (saved) {
      const parsed: FormData = JSON.parse(saved)
      setData(prev => ({ ...prev, ...parsed }))
    }
  }, [])

  const activeIndex = { q1: 0, q2: 1, q3: 2, q4: 3, q5: 4 }[step] ?? 0
  const completedCount = Math.max(0, activeIndex)

  const goNext = () => {
    switch (step) {
      case 'q1': setStep('q2'); break
      case 'q2': setStep('q3'); break
      case 'q3': setStep('q4'); break
      case 'q4': setStep('q5'); break
      case 'q5': setStep('done'); break
    }
  }

  const goBack = () => {
    if (step === 'q1') return
    setStep(prev => {
      switch (prev) {
        case 'q5': return 'q4'
        case 'q4': return 'q3'
        case 'q3': return 'q2'
        case 'q2': return 'q1'
        default: return 'q1'
      }
    })
  }

  const contactNumber = '233206478727'
  const generateContactText = () => {
    const { needHelp, urgency, dueDate, brief, firstName, refCode } = data
    const typeMap: Record<string, string> = {
      'Assignment / Research': 'assignment',
      'Code / Tech Fix': 'code',
      'Slides / Presentation': 'slides',
      Other: 'other',
    }
    const taskType = typeMap[needHelp] || 'other'
    const refParam = refCode ? `&ref=${refCode}` : ''
    const text = encodeURIComponent(
      `Hi Gemini Nexus, I need help with ${taskType}. ${brief || ''} Due: ${dueDate || 'TBD'}. Please send message to our team.`
    )
    return `https:// message-gateway.example.com/message?contact=${contactNumber}&text=${text}${refParam}`.replace(/ /g, '%20')
  }

  return (
    <div className="min-h-screen bg-[COLORS.bg] text-[COLORS.text] font-medium">
      {/* Progress bar */}
      <div className="fixed top-0 left-0 right-0 h-1 bg-[COLORS.accent] z-50" />

      {/* Stepper */}
      <div className="relative grid grid-cols-5 gap-0 pt-2 pb-3">
        {/* Stepper */}
        <div>
          {[0, 1, 2, 3, 4].map((i) => {
            const s = ['q1', 'q2', 'q3', 'q4', 'q5'][i]
            const isCompleted = i < completedCount
            const isActive = i === activeIndex
            const label = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'][i]
            const textColor = isCompleted
              ? 'text-[COLORS.accent]'
              : isActive ? 'text-[COLORS.purple]' : 'text-[COLORS.muted]'
            const bgColor = isCompleted
              ? 'bg-[COLORS.accent]'
              : isActive ? 'bg-[COLORS.purple] border-[COLORS.card]' : 'border-[rgba(0,0,0,0.3)]'
            return (
              <div
                key={s}
                className={`flex flex-col items-center gap-1 ${textColor}`}
              >
                <div
                  className={`w-8 h-8 rounded-full border-2 ${bgColor} transition-colors duration-200`}
                />
                <span className={`text-xs ${
                  isCompleted ? 'opacity-100' : 'opacity-50'
                }`}>{label}</span>
              </div>
            )
          })}
        </div>
        <div className="col-span-2 text-[COLORS.muted] text-xs opacity-60">&rarr;</div>
      </div>

      {/* Content area - padded from progress bar */}
      <main className="pt-16 pb-8 px-4 md:px-6 lg:px-8">

        {/* Step content */}
        {step === 'q1' && <Step1 setStep={setStep} data={data} setData={data} goNext={goNext} goBack={goBack} />}
        {step === 'q2' && <Step2 setStep={setStep} data={data} setData={data} goNext={goNext} goBack={goBack} />}
        {step === 'q3' && <Step3 setStep={setStep} data={data} setData={data} goNext={goNext} goBack={goBack} fileInputRef={fileInputRef} />}
        {step === 'q4' && <Step4 setStep={setStep} data={data} setData={data} goNext={goNext} goBack={goBack} />}
        {step === 'q5' && <Step5 data={data} generateContactText={generateContactText} contactNumber={contactNumber} />}
        {step === 'done' && <DoneBtn />}

      </main>
    </div>
  )
}

// ── Step 1: What do you need help with ──
function Step1({ setStep, data, setData, goNext, goBack }) {
  const options = [
    { label: 'Assignment / Research', value: 'Assignment / Research' },
    { label: 'Code / Tech Fix', value: 'Code / Tech Fix' },
    { label: 'Slides / Presentation', value: 'Slides / Presentation' },
    { label: 'Other', value: 'Other' },
  ]

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-xl font-bold tracking-tight text-[COLORS.text] mb-2">What do you need help with?</h2>
        <p className="text-[COLORS.muted] text-sm">Tap a card to continue</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {options.map((opt, i) => (
          <React.Fragment key={i}>
            <button
              onClick={() => { setData({ ...data, needHelp: opt.value }); goNext() }}
              className="rounded-xl border border-[rgba(0,0,0,0.3)] bg-[COLORS-card] p-5 text-left transition-colors hover:bg-[COLORS.purple]"
            >
              <span className="text-2xl {data.needHelp === opt.value ? 'accent' : 'muted'}">{opt.label.split('/')[0]}</span>
              <p className="mt-1 text-sm {data.needHelp === opt.value ? 'font-bold' : ''}>{opt.label.split('/')[1] || ''}</p>
            </button>
          </React.Fragment>
        ))}
      </div>

      <button onClick={goBack} className="mt-6 rounded-xl border border-[rgba(0,0,0,0.3)] bg-[COLORS-card] px-4 py-2 text-sm text-[COLORS.muted] hover:text-[COLORS.accent] transition-colors">
        <ArrowLeft className="size-4 mr-2" /> Back
      </button>
    </div>
  )
}

// ── Step 2: When is it due? ──
function Step2({ setStep, data, setData, goNext, goBack }) {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-xl font-bold tracking-tight text-[COLORS.text] mb-2">When is it due?</h2>
        <p className="text-[COLORS.muted] text-sm">Set urgency & deadline</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        const urgencyOptions = [
          { label: 'Urgent (< 12 hrs)', value: 'urgent', badge: 'Rush slot available' },
          { label: 'Soon (1–2 days)', value: 'soon', badge: 'Standard rate' },
          { label: 'Flexible (3+ days)', value: 'flexible', badge: 'No rush' },
        ]

        {urgencyOptions.map((opt, i) => (
          <React.Fragment key={i}>
            <button
              onClick={() => { setData({ ...data, urgency: opt.value }); goNext() }}
              className="urgency-pill rounded-full border border-[rgba(0,0,0,0.3)] bg-[COLORS-card] p-4 text-left transition-colors hover:bg-[COLORS.purple]"
            >
              <span className="text-xs font-bold {data.urgency === opt.value ? 'accent' : 'muted'}">
                {opt.label}
              </span>
              <span className="mt-1 text-[COLORS.muted] text-xs block">{opt.badge}</span>
            </button>
          </React.Fragment>
        ))}
      </div>

      <div>
        <label className="block text-sm text-[COLORS.muted] mb-1.5">Or select a date</label>
        <input
          type="date"
          onChange={(e) => setData({ ...data, dueDate: e.target.value })}
          className="w-full rounded-xl border border-[rgba(0,0,0,0.3)] bg-[COLORS-card] p-2 text-sm text-[COLORS.text] focus:outline-none focus:border-[COLORS.accent]"
          placeholder="YYYY-MM-DD"
        />
      </div>

      <button onClick={goBack} className="mt-6 rounded-xl border border-[rgba(0,0,0,0.3)] bg-[COLORS-card] px-4 py-2 text-sm text-[COLORS.muted] hover:text-[COLORS.accent] transition-colors">
        <ArrowLeft className="size-4 mr-2" /> Back
      </button>
    </div>
  )
}

// ── Step 3: Brief + files ──
function Step3({ setStep, data, setData, goNext, goBack, fileInputRef }) {
  return (
    <div className="space-y-6">
      <div>
        <label className="block text-sm text-[COLORS.muted] mb-1.5">Tell us briefly</label>
        <textarea
          rows={3}
          onChange={(e) => setData({ ...data, brief: e.target.value })}
          className="w-full rounded-xl border border-[rgba(0,0,0,0.3)] bg-[COLORS-card] p-3 text-sm text-[COLORS.text] focus:outline-none focus:border-[COLORS.accent] resize-none"
          placeholder="Course, topic, or what's broken? (2–3 lines is enough)"
          value={data.brief || ''}
        ></textarea>
      </div>

      <div>
        <label className="block text-sm text-[COLORS.muted] mb-1.5">Attach files (optional)</label>
        <div
          className="rounded-xl border border-[rgba(0,0,0,0.3)] bg-[COLORS-card] p-6 text-center cursor-pointer hover:border-[COLORS.accent] transition-colors"
          onClick={fileInputRef.current?.click()}
        >
          <div className="text-2xl mb-2">+</div>
          <p className="text-[COLORS.muted] text-xs">PDF, DOCX, ZIP, images</p>
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: 'none' }}
            accept=".pdf,.docx,.zip,.png,.jpg,.jpeg"
            onChange={(e) => { const files = Array.from(e.target.files ?? []); setData({ ...data, files }) }}
          />
        </div>
      </div>

      <div className="flex justify-between items-center">
        <button onClick={goBack} className="rounded-xl border border-[rgba(0,0,0,0.3)] bg-[COLORS-card] px-4 py-2 text-sm text-[COLORS.muted] hover:text-[COLORS.accent] transition-colors">
          <ArrowLeft className="size-4 mr-2" /> Back
        </button>
        <button onClick={goNext} className="rounded-xl bg-[COLORS.purple] px-4 py-2 text-sm font-bold text-[COLORS.card] hover:bg-[COLORS.purple]/90 transition-colors">
          Next →
        </button>
      </div>
    </div>
  )
}

// ── Step 4: Contact info ──
function Step4({ setStep, data, setData, goNext, goBack }) {
  const storedName = localStorage.getItem('inquireName')
  const storedContact = localStorage.getItem('inquireContact')

  return (
    <div className="space-y-6">
      <div>
        <label className="block text-sm text-[COLORS.muted] mb-1.5">First Name</label>
        <input
          value={data.firstName || storedName || ''}
          onChange={(e) => { const val = e.target.value.trim(); setData({ ...data, firstName: val }); localStorage.setItem('inquireName', val) }}
          className="w-full rounded-xl border border-[rgba(0,0,0,0.3)] bg-[COLORS-card] p-2 text-sm text-[COLORS.text] focus:outline-none focus:border-[COLORS.accent]"
          placeholder="Anna"
        />
      </div>

      <div>
        <label className="block text-sm text-[COLORS.muted] mb-1.5">Contact Number</label>
        <input
          value={data.contact || storedContact || ''}
          onChange={(e) => { const val = e.target.value.replace(/\D/g, '').trim(); setData({ ...data, contact: val }); localStorage.setItem('inquireContact', val) }}
          className="w-full rounded-xl border border-[rgba(0,0,0,0.3)] bg-[COLORS-card] p-2 text-sm text-[COLORS.text] focus:outline-none focus:border-[COLORS.accent]"
          placeholder="+233 206 478 727"
          maxlength="15"
        />
        <p className="mt-2 text-[COLORS.muted] text-xs">We'll confirm your quote here. No spam.</p>
      </div>

      <div className="flex justify-between items-center">
        <button onClick={goBack} className="rounded-xl border border-[rgba(0,0,0,0.3)] bg-[COLORS-card] px-4 py-2 text-sm text-[COLORS.muted] hover:text-[COLORS.accent] transition-colors">
          <ArrowLeft className="size-4 mr-2" /> Back
        </button>
        <button onClick={goNext} className="rounded-xl bg-[COLORS.purple] px-4 py-2 text-sm font-bold text-[COLORS.card] hover:bg-[COLORS.purple]/90 transition-colors">
          Review & Send →
        </button>
      </div>
    </div>
  )
}

// ── Step 5: Instant Ticket Receipt ──
function Step5({ data, generateContactText, contactNumber }) {
  const { needHelp, urgency, dueDate, brief, firstName } = data
  const ticketId = `GN-${Math.floor(1000 + Math.random() * 8999)}`
  const priceRanges = { urgent: 'GHS 150–300', soon: 'GHS 100–200', flexible: 'GHS 80–150' }
  const priceRange = priceRanges[data.urgency || 'flexible']

  return (
    <div className="p-6 md:p-8 bg-[COLORS.card] rounded-2xl border border-[rgba(0,0,0,0.2)]">
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm text-[COLORS.muted]">Ticket Receipt</span>
        <button onClick={() => navigator.clipboard && navigator.clipboard.writeText(ticketId)} className="text-[COLORS.accent] text-xs hover:underline" title="Copy Ticket ID">
          Copy
        </button>
      </div>

      <div className="space-y-3 text-sm">
        <div><span className="font-bold text-[COLORS.accent]">Ticket ID:</span> <span className="ml-1">{ticketId}</span></div>
        <div><span className="font-bold text-[COLORS.accent]">Task:</span> <span>{needHelp || '—'}</span></div>
        <div><span className="font-bold text-[COLORS.accent]">Deadline:</span> <span>{dueDate || '—'}</span></div>
        <div><span className="font-bold text-[COLORS.accent]">Est. Price:</span> <span>{priceRange}</span></div>
        {firstName && <div><span className="font-bold text-[COLORS.accent]">Name:</span> <span>{firstName}</span></div>}
      </div>

      <a
        href={generateContactText()}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full rounded-xl bg-gradient-to-r from-[COLORS.purple] to-[COLORS.accent] px-6 py-3 text-center text-sm font-bold text-[COLORS/card] hover:opacity-90 transition-opacity mt-4"
        style={{ textTransform: 'uppercase' }}
      >
        Send message →
      </a>
    </div>
  )
}

// ── Done state ──
function DoneBtn() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <p className="text-xl font-bold text-[COLORS.accent]">
        Ticket submitted! <Check className="size-5 ml-1" /> We'll message you a quote within 15 minutes.
      </p>
    </div>
  )
}
