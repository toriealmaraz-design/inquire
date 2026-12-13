import { PageShell, Block } from '@/components/page-shell'

export const metadata = { title: 'About | Gemini Nexus' }

export default function AboutPage() {
  return (
    <PageShell
      title="About Gemini Nexus"
      subtitle="A Ghana-based digital operations network connecting clients with vetted specialists for academic research, visual media, and technical systems work."
    >
      <Block heading="Who we are">
        <p>
          Gemini Nexus is a specialist services platform operating in Ghana. We provide a single, secure intake line
          where individuals and organisations can request guidance on academic research, presentations and visual media,
          and software, IT and web systems work. Every brief is routed to a specialist matched to the task.
        </p>
      </Block>
      <Block heading="What we do">
        <ul className="list-disc space-y-1.5 pl-5">
          <li><strong className="text-slate-200">Guidance on research</strong> — help shaping research questions, structuring arguments, and locating resources.</li>
          <li><strong className="text-slate-200">Presentations &amp; technical problems</strong> — assistance with defense decks, infographics and media design for technical problems.</li>
          <li><strong className="text-slate-200">Technical support</strong> — coding, web systems, databases and technical troubleshooting.</li>
        </ul>
      </Block>
      <Block heading="How we work">
        <p>
          You submit a brief through our intake portal with the scope, requirements and any files. A specialist reviews it
          and sends a custom quote in Ghana Cedis (GHS) — no deposit is required to receive a quote. Work begins once the
          quote is accepted, and you receive progress updates throughout. You can reach us any time through Live Chat.
        </p>
      </Block>
      <Block heading="Our commitment">
        <p>
          Gemini Nexus provides coaching, feedback, formatting help and technical guidance. You write and submit your own work.
        </p>
      </Block>
    </PageShell>
  )
}
