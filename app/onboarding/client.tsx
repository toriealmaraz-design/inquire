'use client'
import { AnimatedHeading } from '@/components/visual/animated-heading'

import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Briefcase, Camera, Check, Code2, FileText, Loader2, Palette, Share2, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { uploadStorageFile } from '@/lib/client-upload'
import { isAgentRole } from '@/lib/authz'
import { INTEGRITY_POLICY_TEXT, REFERRAL_RULES } from '@/lib/referral-rules'

type Profile = Record<string, unknown>

const glass = 'border border-white/15 bg-white/[0.075] shadow-2xl shadow-black/20 backdrop-blur-2xl'
const input =
  'h-11 w-full rounded-xl border border-white/10 bg-white/5 px-4 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-500/50'

const FIELD_CARDS = [
  { value: 'academic', title: 'Academic & Research', desc: 'Essays, research, reports, analysis', icon: BookOpen },
  { value: 'media', title: 'Presentations & Visuals', desc: 'Slides, design, infographics, media', icon: Palette },
  { value: 'systems', title: 'Software, IT & Hands-on', desc: 'Code, websites, databases, IT', icon: Code2 },
]

const SKILLS: Record<string, string[]> = {
  academic: ['Essays', 'Research proposals', 'Literature reviews', 'Thesis and dissertation chapters', 'Case studies', 'Laboratory and technical reports', 'Data analysis with SPSS, Stata, and R', 'Qualitative analysis with NVivo', 'Editing and proofreading', 'Referencing and formatting', 'Business plans', 'Curriculum vitae and personal statements'],
  media: ['Presentation slides', 'Infographics', 'Academic posters', 'Logos and branding', 'Social media graphics', 'Flyers and brochures', 'Video editing', 'Photo editing', 'Interface and user experience design', 'Illustration'],
  systems: ['Websites', 'Web applications', 'Mobile applications', 'Python', 'Java', 'C and C++', 'JavaScript and TypeScript', 'PHP', 'SQL and databases', 'Networking with Packet Tracer', 'Debugging and fixes', 'Excel models and dashboards', 'Data science and machine learning', 'Information technology support'],
}
const TOOLS = ['Microsoft Word', 'Excel', 'PowerPoint', 'Google Docs', 'SPSS', 'Stata', 'R', 'NVivo', 'Mendeley and Zotero', 'Canva', 'Photoshop', 'Illustrator', 'Figma', 'Premiere and CapCut', 'Visual Studio Code', 'Git and GitHub', 'MySQL and PostgreSQL', 'WordPress', 'Cisco Packet Tracer']
const LEVELS = ['Senior high school', 'Diploma or Higher National Diploma', 'Undergraduate', "Master's degree", 'Doctorate']
const CITATIONS = ['APA', 'MLA', 'Harvard', 'Chicago', 'IEEE', 'Vancouver', 'OSCOLA']
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const EDUCATION = ['Senior high school', 'Diploma or Higher National Diploma', "Bachelor's degree", "Master's degree", 'Doctorate', 'Other']
const NETWORKS = ['MTN', 'Telecel', 'AirtelTigo']
const SHARE_CHANNELS = ['WhatsApp', 'TikTok', 'Campus', 'Other']

type StepId = 'mode' | 'basics' | 'worker' | 'referrer' | 'review'

function Chips({ options, value, onChange, max }: { options: string[]; value: string[]; onChange: (v: string[]) => void; max?: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o)
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : max && value.length >= max ? value : [...value, o])}
            className={`inline-flex min-h-11 items-center rounded-full border px-3 text-xs transition ${on ? 'border-cyan-300/70 bg-cyan-300/15 text-cyan-100' : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30'}`}
          >
            {on && <Check className="-ml-0.5 mr-1 inline size-3" />}
            {o}
          </button>
        )
      })}
    </div>
  )
}

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <p className="mb-2 text-sm font-semibold text-slate-200">
      {children} {hint && <span className="font-normal text-slate-500">· {hint}</span>}
    </p>
  )
}

export function OnboardingClient({ name, initial, editing, referrerStatus = 'none', workerStatus = 'none', workerInitial = null, referrerInitial = null, payoutLast3 = null, applicationNote = null }: {
  name: string
  initial: Profile | null
  editing: boolean
  referrerStatus?: string
  workerStatus?: string
  workerInitial?: Profile | null
  referrerInitial?: Profile | null
  payoutLast3?: string | null
  applicationNote?: string | null
}) {
  const init = (k: string, d: unknown) => (initial && initial[k] !== undefined ? initial[k] : d)
  const wInit = (k: string, d: unknown) => (workerInitial && workerInitial[k] !== undefined ? workerInitial[k] : d)
  const [modes, setModes] = useState({
    referrer: referrerStatus === 'approved' || referrerStatus === 'pending' || referrerStatus === 'suspended',
    worker: workerStatus === 'approved' || workerStatus === 'pending' || workerStatus === 'suspended',
  })
  const [p, setP] = useState({
    fullName: name,
    displayName: init('displayName', name) as string,
    phone: init('phone', '') as string,
    whatsapp: (init('whatsapp', '') as string) || (init('phone', '') as string),
    photoUrl: init('photoUrl', '') as string,
    city: init('city', '') as string,
    education: init('education', '') as string,
    institution: init('institution', '') as string,
    programme: init('programme', '') as string,
    bio: init('bio', '') as string,
    fields: (wInit('lanes', init('fields', [])) as string[]) || [],
    primaryField: (wInit('primaryField', init('primaryField', '')) as string) || '',
    skills: (wInit('skills', init('skills', [])) as string[]) || [],
    otherSkills: (wInit('otherSkills', init('otherSkills', '')) as string) || '',
    subjects: (wInit('subjects', init('subjects', [])) as string[]) || [],
    levels: (wInit('levels', init('levels', [])) as string[]) || [],
    citationStyles: (wInit('citationStyles', init('citationStyles', [])) as string[]) || [],
    tools: (wInit('tools', init('tools', [])) as string[]) || [],
    experienceYears: (wInit('experienceYears', init('experienceYears', 1)) as number) || 1,
    hoursPerWeek: (wInit('hoursPerWeek', init('hoursPerWeek', 10)) as number) || 10,
    days: (wInit('days', init('days', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])) as string[]) || [],
    urgentOk: (wInit('urgentOk', init('urgentOk', false)) as boolean) || false,
    maxJobs: (wInit('maxJobs', init('maxJobs', 2)) as number) || 2,
    preferredHours: (wInit('preferredHours', '') as string) || '',
    portfolio: (wInit('portfolio', init('portfolio', '')) as string) || '',
    sampleText: (wInit('sampleText', '') as string) || '',
    shareChannels: (referrerInitial?.shareChannels as string[]) || [],
    payoutNetwork: '',
    payoutNumber: '',
    payoutConfirm: '',
    agreeIntegrity: !!workerInitial?.agreedIntegrityAt,
    agreeRules: !!referrerInitial?.agreedRulesAt,
    agreeConfidential: init('agreeConfidential', false) as boolean,
  })
  const [subjectDraft, setSubjectDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [draftSaved, setDraftSaved] = useState(false)
  const [error, setError] = useState('')
  const [uplineCode, setUplineCode] = useState('')
  const set = <K extends keyof typeof p>(k: K, v: (typeof p)[K]) => setP((x) => ({ ...x, [k]: v }))

  const steps: StepId[] = useMemo(() => [
    'mode',
    'basics',
    ...(modes.worker ? ['worker' as StepId] : []),
    ...(modes.referrer ? ['referrer' as StepId] : []),
    'review',
  ], [modes])
  const [stepIdx, setStepIdx] = useState(0)
  const step: StepId = steps[Math.min(stepIdx, steps.length - 1)]
  const stepNum = Math.min(stepIdx, steps.length - 1)
  const STEP_TITLES: Record<StepId, string> = { mode: 'How you’ll take part', basics: 'About you', worker: 'Your work', referrer: 'Referral & payout', review: 'Review & submit' }

  useEffect(() => {
    if (editing) return
    const fromUrl = new URLSearchParams(window.location.search).get('upline') || ''
    let saved = ''
    try {
      const stored = JSON.parse(localStorage.getItem('inquire_upline') || 'null') as { code?: string } | null
      saved = stored?.code || ''
    } catch {}
    setUplineCode((fromUrl || saved).trim().toUpperCase().slice(0, 20))
  }, [editing])

  const skillOptions = useMemo(() => p.fields.flatMap((f) => SKILLS[f] || []), [p.fields])
  const academic = p.fields.includes('academic')
  const needsIntegrity = workerStatus === 'none' || workerStatus === 'rejected'
  const needsReferrerSetup = referrerStatus === 'none' || referrerStatus === 'rejected' || referrerStatus === 'pending'
  const payoutDigits = p.payoutNumber.replace(/\D/g, '')

  const problem = (() => {
    if (step === 'mode' && !modes.referrer && !modes.worker) return 'Choose at least one: Referrer, Worker, or both.'
    if (step === 'basics' && p.fullName.trim().length < 2) return 'Add your full name.'
    if (step === 'basics' && p.phone.trim().length < 9) return 'Add a phone number the team can reach you on.'
    if (step === 'basics' && !p.education) return 'Choose your highest education.'
    if (step === 'worker' && !p.fields.length) return 'Pick at least one field.'
    if (step === 'worker' && p.skills.length < 2) return 'Pick at least two skills.'
    if (step === 'worker' && !p.levels.length) return 'Choose the levels you can work at.'
    if (step === 'worker' && !p.days.length) return 'Pick the days you are available.'
    if (step === 'worker' && needsIntegrity && !p.agreeIntegrity) return 'Please accept the integrity policy to apply as a worker.'
    if (step === 'referrer' && !p.shareChannels.length) return 'Tell us how you plan to share your link.'
    if (step === 'referrer' && needsReferrerSetup && !p.payoutNetwork) return 'Choose your Mobile Money network.'
    if (step === 'referrer' && needsReferrerSetup && payoutDigits.length < 9) return 'Enter your Mobile Money number.'
    if (step === 'referrer' && needsReferrerSetup && p.payoutNumber.replace(/\D/g, '') !== p.payoutConfirm.replace(/\D/g, '')) return 'The payout numbers do not match. Type the number twice to be sure it is right.'
    if (step === 'referrer' && needsReferrerSetup && !p.agreeRules) return 'Please accept the referral rules to continue.'
    if (step === 'review' && !p.agreeConfidential) return 'Please accept the confidentiality agreement.'
    return ''
  })()

  const saveDraft = async () => {
    try {
      await fetch('/api/onboarding/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          basics: { phone: p.phone, whatsapp: p.whatsapp, displayName: p.displayName, photoUrl: p.photoUrl, city: p.city, education: p.education, institution: p.institution, programme: p.programme, bio: p.bio },
          worker: modes.worker ? { lanes: p.fields, primaryField: p.primaryField, skills: p.skills, otherSkills: p.otherSkills, subjects: p.subjects, levels: p.levels, citationStyles: p.citationStyles, tools: p.tools, experienceYears: p.experienceYears, hoursPerWeek: p.hoursPerWeek, days: p.days, urgentOk: p.urgentOk, maxJobs: p.maxJobs, preferredHours: p.preferredHours, portfolio: p.portfolio, sampleText: p.sampleText } : undefined,
          referrer: modes.referrer ? { shareChannels: p.shareChannels } : undefined,
        }),
      })
      setDraftSaved(true)
    } catch {}
  }

  const next = async () => {
    if (problem) return setError(problem)
    setError('')
    if (step === 'worker') {
      if (!p.primaryField || !p.fields.includes(p.primaryField)) set('primaryField', p.fields[0])
      set('skills', p.skills.filter((s) => p.fields.some((f) => SKILLS[f]?.includes(s))))
    }
    await saveDraft()
    setStepIdx((s) => Math.min(s + 1, steps.length - 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const onPhoto = async (file?: File) => {
    if (!file) return
    setPhotoBusy(true)
    setError('')
    try {
      const url = await uploadStorageFile(createClient(), file, 'uploads', `avatars/${Date.now()}-${file.name}`)
      set('photoUrl', url)
    } catch {
      setError('That photo could not be uploaded. You can continue without it.')
    } finally {
      setPhotoBusy(false)
    }
  }

  const submit = async () => {
    if (problem) return setError(problem)
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modes,
          basics: { fullName: p.fullName, displayName: p.displayName, phone: p.phone, whatsapp: p.whatsapp, city: p.city, education: p.education, institution: p.institution, programme: p.programme, bio: p.bio, photoUrl: p.photoUrl },
          worker: {
            fields: p.fields, primaryField: p.primaryField, skills: p.skills, otherSkills: p.otherSkills, subjects: p.subjects,
            levels: p.levels, citationStyles: p.citationStyles, tools: p.tools, experienceYears: p.experienceYears,
            hoursPerWeek: p.hoursPerWeek, days: p.days, urgentOk: p.urgentOk, maxJobs: p.maxJobs,
            preferredHours: p.preferredHours, portfolio: p.portfolio, sampleText: p.sampleText, agreeIntegrity: p.agreeIntegrity,
          },
          referrer: { shareChannels: p.shareChannels, payoutNetwork: p.payoutNetwork, payoutNumber: p.payoutNumber, payoutNumberConfirm: p.payoutConfirm, agreeRules: p.agreeRules },
          agreeConfidential: p.agreeConfidential,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'Could not save your answers.')
      if (uplineCode && !editing) {
        const linkRes = await fetch(`/api/agent/upline?upline=${encodeURIComponent(uplineCode)}`, { method: 'POST' })
        const link = await linkRes.json().catch(() => ({}))
        if (!linkRes.ok) throw new Error(link.error || 'We could not link your invite code.')
      }
      window.location.assign(isAgentRole(d.role) ? '/agent/dashboard' : '/dashboard')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your answers.')
      setSaving(false)
    }
  }

  const addSubject = () => {
    const s = subjectDraft.trim()
    if (s && !p.subjects.includes(s) && p.subjects.length < 20) set('subjects', [...p.subjects, s])
    setSubjectDraft('')
  }

  const pct = Math.round(((stepNum + 1) / steps.length) * 100)
  const isLast = stepNum === steps.length - 1

  const modeCard = (key: 'referrer' | 'worker', title: string, desc: string, needs: string, Icon: typeof Share2) => {
    const on = modes[key]
    return (
      <button
        key={key}
        type="button"
        aria-pressed={on}
        onClick={() => setModes((m) => ({ ...m, [key]: !m[key] }))}
        className={`min-h-11 rounded-2xl border p-4 text-left transition ${on ? 'border-cyan-300/70 bg-cyan-300/10 ring-1 ring-cyan-300/40' : 'border-white/10 bg-white/[0.03] hover:border-white/30'}`}
      >
        <Icon className="size-5 text-cyan-300" />
        <p className="mt-3 text-sm font-semibold">{title}</p>
        <p className="mt-1 text-xs leading-5 text-slate-400">{desc}</p>
        <p className="mt-2 text-[11px] leading-4 text-slate-500">{needs}</p>
        {on && <p className="mt-3 flex items-center gap-1 text-[11px] font-bold text-cyan-300"><Check className="size-3" /> Selected</p>}
      </button>
    )
  }

  return (
    <main className="min-h-screen bg-[#06121d] px-5 py-10 text-white">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 top-24 size-96 rounded-full bg-cyan-400/10 blur-[110px]" />
        <div className="absolute right-0 top-0 size-[34rem] rounded-full bg-indigo-500/15 blur-[140px]" />
      </div>

      <div className="relative mx-auto max-w-2xl">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-cyan-300"><Sparkles className="size-3.5" /> {editing ? 'Update your profile' : 'Set up your account'}</p>
        <AnimatedHeading as="h1" className="mt-3 text-3xl font-bold tracking-tight">{editing ? 'Your profile' : `Welcome, ${name.split(' ')[0]}!`}</AnimatedHeading>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          Choose how you want to take part, then tell us a little about yourself. Your progress saves as you go.
        </p>

        <div className="mt-6">
          <div className="flex justify-between text-[11px] text-slate-500">
            <span>Step {stepNum + 1} of {steps.length} · <strong className="text-slate-300">{STEP_TITLES[step]}</strong></span>
            <span>{pct}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-[#00F0FF] transition-all" style={{ width: `${pct}%` }} />
          </div>
          {draftSaved && <p className="mt-1.5 text-[11px] text-slate-500">Progress saved on this account.</p>}
        </div>

        <div className={`${glass} mt-6 rounded-[2rem] p-6 sm:p-8`}>
          {applicationNote && step === 'mode' && (
            <p role="status" className="mb-4 rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-4 py-3 text-xs leading-5 text-amber-100">
              Message from the admin team: {applicationNote}
            </p>
          )}
          {step === 'mode' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {modeCard('referrer', 'Referrer', 'Share my link and earn commission on paid jobs that come through it.', 'Needs: a profile and payout details. Approved automatically once your email is verified.', Share2)}
              {modeCard('worker', 'Worker', 'Take on assigned tickets in my lanes and get paid for completed work.', 'Needs: admin approval after an identity and skills check. You only see tickets assigned to you.', Briefcase)}
              <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
                You can do both, and you can pause or add a mode later from your profile. Joining is free — no fees or deposits, ever.
              </p>
            </div>
          )}

          {step === 'basics' && (
            <div className="flex flex-col gap-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div><Label>Full name</Label><input className={input} value={p.fullName} onChange={(e) => set('fullName', e.target.value)} placeholder="Ama Serwaa" /></div>
                <div><Label hint="shown on your profile">Display name</Label><input className={input} value={p.displayName} onChange={(e) => set('displayName', e.target.value)} placeholder="Ama" /></div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><Label>Phone number</Label><input className={input} value={p.phone} onChange={(e) => set('phone', e.target.value)} placeholder="024 000 0000" inputMode="tel" /></div>
                <div><Label hint="where clients/team reach you">WhatsApp number</Label><input className={input} value={p.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} placeholder="024 000 0000" inputMode="tel" /></div>
              </div>
              <div>
                <Label hint="optional">Photo</Label>
                <div className="flex items-center gap-3">
                  {p.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.photoUrl} alt="" className="size-12 rounded-full object-cover ring-1 ring-white/20" />
                  ) : (
                    <span className="flex size-12 items-center justify-center rounded-full bg-white/[0.05] ring-1 ring-white/15"><Camera className="size-5 text-slate-400" /></span>
                  )}
                  <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-white/15 px-4 text-xs font-semibold text-slate-200 hover:border-cyan-300/50">
                    {photoBusy ? 'Uploading…' : p.photoUrl ? 'Change photo' : 'Add a photo'}
                    <input type="file" accept="image/*" className="sr-only" disabled={photoBusy} onChange={(e) => onPhoto(e.target.files?.[0])} aria-label="Upload a profile photo" />
                  </label>
                </div>
              </div>
              <div><Label>Highest education</Label><Chips options={EDUCATION} value={p.education ? [p.education] : []} onChange={(v) => set('education', v.at(-1) || '')} /></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><Label hint="optional">City or town in Ghana</Label><input className={input} value={p.city} onChange={(e) => set('city', e.target.value)} placeholder="Accra" /></div>
                <div><Label hint="optional">School or university</Label><input className={input} value={p.institution} onChange={(e) => set('institution', e.target.value)} placeholder="University of Ghana" /></div>
              </div>
              <div><Label hint="optional">Programme or major</Label><input className={input} value={p.programme} onChange={(e) => set('programme', e.target.value)} placeholder="Bachelor of Science in Computer Science" /></div>
              <div>
                <Label hint="optional">Short bio</Label>
                <textarea value={p.bio} onChange={(e) => set('bio', e.target.value)} rows={3} maxLength={800} placeholder="What kind of work do you enjoy and do best?" className="w-full rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-500/50" />
              </div>
            </div>
          )}

          {step === 'worker' && (
            <div className="flex flex-col gap-6">
              <div>
                <Label hint="pick all that apply">Which fields do you work in?</Label>
                <div className="grid gap-3 sm:grid-cols-3">
                  {FIELD_CARDS.map(({ value, title, desc, icon: Icon }) => {
                    const on = p.fields.includes(value)
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={on}
                        onClick={() => set('fields', on ? p.fields.filter((f) => f !== value) : [...p.fields, value])}
                        className={`rounded-2xl border p-4 text-left transition ${on ? 'border-cyan-300/70 bg-cyan-300/10 ring-1 ring-cyan-300/40' : 'border-white/10 bg-white/[0.03]'}`}
                      >
                        <Icon className="size-5 text-cyan-300" />
                        <p className="mt-3 text-sm font-semibold">{title}</p>
                        <p className="mt-1 text-xs text-slate-400">{desc}</p>
                        {on && <p className="mt-3 flex items-center gap-1 text-[11px] font-bold text-cyan-300"><Check className="size-3" /> Selected</p>}
                      </button>
                    )
                  })}
                </div>
                {p.fields.length > 1 && (
                  <div className="mt-5">
                    <Label>Which is your main field?</Label>
                    <Chips
                      options={p.fields.map((f) => FIELD_CARDS.find((c) => c.value === f)!.title)}
                      value={p.primaryField ? [FIELD_CARDS.find((c) => c.value === p.primaryField)?.title || ''] : []}
                      onChange={(v) => set('primaryField', FIELD_CARDS.find((c) => c.title === v.at(-1))?.value || '')}
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-5">
                {p.fields.map((f) => (
                  <div key={f}>
                    <Label hint="pick everything you can do well">{FIELD_CARDS.find((c) => c.value === f)?.title}</Label>
                    <Chips options={SKILLS[f]} value={p.skills} onChange={(v) => set('skills', v)} />
                  </div>
                ))}
                <div>
                  <Label hint="optional">Anything else?</Label>
                  <input className={input} value={p.otherSkills} onChange={(e) => set('otherSkills', e.target.value)} placeholder="e.g. French translation, AutoCAD, accounting" />
                </div>
                <p className="text-[11px] text-slate-500">{p.skills.length} of {skillOptions.length} skills selected</p>
              </div>

              <div className="flex flex-col gap-5">
                <div>
                  <Label>Years of experience</Label>
                  <div className="flex items-center gap-4">
                    <input type="range" min={0} max={15} value={p.experienceYears} onChange={(e) => set('experienceYears', Number(e.target.value))} className="min-h-11 flex-1 accent-cyan-400" aria-label="Years of experience" />
                    <span className="w-20 rounded-lg bg-cyan-300/10 px-2.5 py-1 text-center text-xs font-bold text-cyan-200">{p.experienceYears === 15 ? '15+' : p.experienceYears} yr{p.experienceYears === 1 ? '' : 's'}</span>
                  </div>
                </div>
                <div><Label>Levels you can work at</Label><Chips options={LEVELS} value={p.levels} onChange={(v) => set('levels', v)} /></div>
                {academic && <div><Label hint="optional">Citation styles you know</Label><Chips options={CITATIONS} value={p.citationStyles} onChange={(v) => set('citationStyles', v)} /></div>}
                <div><Label hint="optional">Tools you use</Label><Chips options={TOOLS} value={p.tools} onChange={(v) => set('tools', v)} /></div>
                <div>
                  <Label hint="optional, press Enter to add">Subjects you&apos;re strongest in</Label>
                  <div className="flex gap-2">
                    <input className={input} value={subjectDraft} onChange={(e) => setSubjectDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSubject())} placeholder="e.g. Economics, Nursing, Marketing" />
                    <button type="button" onClick={addSubject} className="min-h-11 rounded-xl border border-white/15 px-4 text-sm hover:border-cyan-300/50">Add</button>
                  </div>
                  {p.subjects.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {p.subjects.map((s) => (
                        <button key={s} type="button" onClick={() => set('subjects', p.subjects.filter((x) => x !== s))} className="min-h-11 rounded-full bg-indigo-400/15 px-3 text-xs text-indigo-100 hover:bg-rose-500/20" title="Remove">
                          {s} ✕
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-5">
                <div>
                  <Label>Hours you can give per week</Label>
                  <div className="flex items-center gap-4">
                    <input type="range" min={2} max={60} step={2} value={p.hoursPerWeek} onChange={(e) => set('hoursPerWeek', Number(e.target.value))} className="min-h-11 flex-1 accent-cyan-400" aria-label="Hours per week" />
                    <span className="w-20 rounded-lg bg-cyan-300/10 px-2.5 py-1 text-center text-xs font-bold text-cyan-200">{p.hoursPerWeek} h/wk</span>
                  </div>
                </div>
                <div><Label>Days you&apos;re usually available (GMT)</Label><Chips options={DAYS} value={p.days} onChange={(v) => set('days', v)} /></div>
                <div><Label hint="optional">Preferred working hours</Label><input className={input} value={p.preferredHours} onChange={(e) => set('preferredHours', e.target.value)} placeholder="e.g. Weekday evenings after 6pm (GMT)" /></div>
                <div>
                  <Label>How many jobs can you handle at once?</Label>
                  <div className="flex gap-2">
                    {[1, 2, 3, 5, 8].map((n) => (
                      <button key={n} type="button" onClick={() => set('maxJobs', n)} className={`h-11 w-14 rounded-xl border text-sm font-bold ${p.maxJobs === n ? 'border-cyan-300/70 bg-cyan-300/15 text-cyan-100' : 'border-white/10 text-slate-300'}`}>
                        {n === 8 ? '8+' : n}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <input type="checkbox" checked={p.urgentOk} onChange={(e) => set('urgentOk', e.target.checked)} className="mt-0.5 size-4 accent-cyan-500" />
                  <span><span className="block text-sm font-semibold">I can take urgent jobs</span><span className="text-xs text-slate-400">Work due in under 24 hours (usually pays more).</span></span>
                </label>
                <div><Label hint="optional">Portfolio or LinkedIn link</Label><input className={input} value={p.portfolio} onChange={(e) => set('portfolio', e.target.value)} placeholder="Google Drive, GitHub, Behance, LinkedIn…" /></div>
                <div>
                  <Label hint="optional">A short sample of your work</Label>
                  <textarea value={p.sampleText} onChange={(e) => set('sampleText', e.target.value)} rows={4} maxLength={2000} placeholder="Paste a short sample (a paragraph or two) that shows your style. Guidance-style work only — not finished client submissions." className="w-full rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-500/50" />
                </div>
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.06] p-4">
                  <input type="checkbox" checked={p.agreeIntegrity} onChange={(e) => set('agreeIntegrity', e.target.checked)} className="mt-0.5 size-4 accent-emerald-500" />
                  <span>
                    <span className="flex items-center gap-1.5 text-sm font-semibold"><ShieldCheck className="size-4 text-emerald-300" /> Integrity policy</span>
                    <span className="mt-1 block text-xs leading-5 text-slate-400">{INTEGRITY_POLICY_TEXT}</span>
                  </span>
                </label>
              </div>
            </div>
          )}

          {step === 'referrer' && (
            <div className="flex flex-col gap-5">
              <div>
                <Label>How do you plan to share your link?</Label>
                <Chips options={SHARE_CHANNELS} value={p.shareChannels} onChange={(v) => set('shareChannels', v)} />
              </div>
              {needsReferrerSetup ? (
                <div>
                  <Label hint="for commission payouts">Mobile Money</Label>
                  <div className="flex gap-2" role="group" aria-label="Mobile Money network">
                    {NETWORKS.map((n) => (
                      <button key={n} type="button" aria-pressed={p.payoutNetwork === n} onClick={() => set('payoutNetwork', n)} className={`min-h-11 rounded-xl border px-3 text-xs font-semibold ${p.payoutNetwork === n ? 'border-cyan-300/70 bg-cyan-300/15 text-cyan-100' : 'border-white/10 text-slate-300'}`}>{n}</button>
                    ))}
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <input className={input} value={p.payoutNumber} onChange={(e) => set('payoutNumber', e.target.value)} placeholder="MoMo number" inputMode="tel" aria-label="Mobile Money number" />
                    <input className={input} value={p.payoutConfirm} onChange={(e) => set('payoutConfirm', e.target.value)} placeholder="Type the number again to confirm" inputMode="tel" aria-label="Confirm Mobile Money number" />
                  </div>
                  <p className="mt-2 text-[11px] leading-4 text-slate-500">Enter the number twice so payouts reach the right wallet. Your full number is only ever shown masked (•••last 3 digits).</p>
                </div>
              ) : (
                <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs leading-5 text-slate-400">
                  Payout details are already saved{payoutLast3 ? ` (•••${payoutLast3})` : ''}. Leave this step as-is to keep them unchanged.
                </p>
              )}
              <div className="rounded-2xl border border-white/10 bg-black/15 p-4">
                <p className="text-sm font-semibold text-slate-100">Referral rules</p>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-5 text-slate-400">
                  {REFERRAL_RULES.map((rule) => <li key={rule}>{rule}</li>)}
                </ul>
              </div>
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.06] p-4">
                <input type="checkbox" checked={p.agreeRules} onChange={(e) => set('agreeRules', e.target.checked)} className="mt-0.5 size-4 accent-emerald-500" />
                <span className="text-sm font-semibold">I agree to the referral rules above</span>
              </label>
            </div>
          )}

          {step === 'review' && (
            <div className="flex flex-col gap-5">
              <div className="rounded-2xl border border-white/10 bg-black/15 p-4 text-xs leading-5 text-slate-300">
                <p className="mb-2 flex items-center gap-1.5 font-semibold text-slate-100"><FileText className="size-3.5" /> Review</p>
                <p><strong className="text-slate-100">Participating as:</strong> {[modes.referrer && 'Referrer', modes.worker && 'Worker'].filter(Boolean).join(' + ')}</p>
                <p className="mt-1"><strong className="text-slate-100">About:</strong> {p.fullName} · {p.phone} · {p.city || '—'}</p>
                {modes.worker && <p className="mt-1"><strong className="text-slate-100">Work:</strong> {p.fields.map((f) => FIELD_CARDS.find((c) => c.value === f)?.title).join(', ') || '—'} · {p.skills.length} skills · {p.levels.join(', ') || 'no levels'} · {p.experienceYears} yrs · {p.hoursPerWeek} h/week · up to {p.maxJobs} jobs{p.urgentOk ? ' · urgent OK' : ''}</p>}
                {modes.referrer && <p className="mt-1"><strong className="text-slate-100">Referral:</strong> sharing via {p.shareChannels.join(', ') || '—'}{needsReferrerSetup ? ` · payout ${p.payoutNetwork || '—'} •••${payoutDigits.slice(-3)}` : payoutLast3 ? ` · payout •••${payoutLast3}` : ''}</p>}
                <p className="mt-1 text-slate-500">
                  {modes.worker && workerStatus !== 'approved' ? 'Worker mode goes to admin review. ' : ''}
                  {modes.referrer && referrerStatus !== 'approved' ? 'Referrer mode activates once your email is verified.' : ''}
                </p>
              </div>
              {uplineCode && (
                <p className="flex items-center gap-2 rounded-2xl border border-violet-300/20 bg-violet-300/[0.06] px-4 py-3 text-xs text-violet-100">
                  <Users className="size-4 text-violet-300" /> Joining under invite <strong className="font-mono">{uplineCode}</strong>. Your upline can only earn from Gemini Nexus margin, never from your pay.
                </p>
              )}
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.06] p-4">
                <input type="checkbox" checked={p.agreeConfidential} onChange={(e) => set('agreeConfidential', e.target.checked)} className="mt-0.5 size-4 accent-emerald-500" />
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-semibold"><ShieldCheck className="size-4 text-emerald-300" /> Confidentiality agreement</span>
                  <span className="mt-1 block text-xs leading-5 text-slate-400">I'll keep all client work and information private, deliver original work, and never contact clients outside Gemini Nexus.</span>
                </span>
              </label>
            </div>
          )}

          {error && <p role="alert" className="mt-5 rounded-xl border border-rose-300/30 bg-rose-300/10 px-4 py-3 text-sm text-rose-200">{error}</p>}

          <div className="mt-8 flex items-center justify-between gap-3">
            <button type="button" onClick={() => { setError(''); setStepIdx((s) => Math.max(0, s - 1)) }} disabled={stepIdx === 0} className="flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm text-slate-400 hover:text-white disabled:opacity-0">
              <ArrowLeft className="size-4" /> Back
            </button>
            {!isLast ? (
              <button type="button" onClick={next} className="flex min-h-11 items-center gap-2 rounded-xl bg-cyan-300 px-6 text-sm font-bold text-slate-950 hover:bg-cyan-200">
                Continue <ArrowRight className="size-4" />
              </button>
            ) : (
              <button type="button" onClick={submit} disabled={saving} className="flex min-h-11 items-center gap-2 rounded-xl bg-[#00F0FF] px-6 text-sm font-bold text-[#060B14] hover:bg-[#F8FAFC] disabled:opacity-60">
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} {editing ? 'Save profile' : 'Submit application'}
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
