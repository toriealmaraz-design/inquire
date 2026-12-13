import { PageShell, Block } from '@/components/page-shell'

export const metadata = { title: 'About | Gemini Nexus' }

export default function AboutPage() {
  return (
    <PageShell title="About" subtitle="Helpful support for research, slides, code, and data.">
      <Block heading="What we do">
        <p>Get clear feedback and expert help for your next task.</p>
      </Block>
      <Block heading="How it works">
        <p>Send a brief, get a quote, then approve it to start.</p>
      </Block>
      <Block heading="Privacy">
        <p>Your details stay private.</p>
      </Block>
    </PageShell>
  )
}
