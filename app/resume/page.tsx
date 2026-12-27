import type { Metadata, Viewport } from 'next'
import { Anton } from 'next/font/google'
import { AgentsSection } from '@/app/components/site/agents-section'
import { AskPanel } from '@/app/components/site/ask-panel'
import { Builds } from '@/app/components/site/builds'
import { Contact, Footer, HowItWorks } from '@/app/components/site/closing'
import { Community } from '@/app/components/site/community'
import { Dock } from '@/app/components/site/dock'
import { FooterBar } from '@/app/components/site/footer-bar'
import { Match } from '@/app/components/site/match/match'
import { Numbers } from '@/app/components/site/numbers'
import { Profile } from '@/app/components/site/profile'
import { SectionHeading } from '@/app/components/site/resume'
import { SiteProvider } from '@/app/components/site/site-context'
import { SkillLens } from '@/app/components/site/skills'
import { Timeline } from '@/app/components/site/timeline'
import { TopBar } from '@/app/components/site/top-bar'
import { Roles, Study } from '@/app/components/site/work'
import { RESUME_SECTIONS } from '@/app/lib/nav-sections'

const anton = Anton({ subsets: ['latin'], weight: '400', variable: '--font-anton', display: 'swap' })

// Not linked or indexed until it replaces `/` as the resume (the new homepage and this switch together).
export const metadata: Metadata = {
  title: 'How well do we match?',
  description: 'Paste a job description, or pick a role, and see how well Raj Dholakia matches it, with the evidence and what’s missing.',
  alternates: { canonical: '/resume' },
  robots: { index: false },
  icons: { icon: '/mark.svg' },
}

export const viewport: Viewport = { themeColor: '#0b2a26', colorScheme: 'light' }

/** The resume, opening on "How well do we match?" in place of the portrait. */
export default function ResumePage() {
  return (
    <SiteProvider>
      <div className={anton.variable}>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-paper">
          Skip to content
        </a>
        <TopBar sections={RESUME_SECTIONS} />
        <main id="main" className="lg:grid lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px]">
          <div className="min-w-0 lg:col-span-2">
            <Match />
          </div>
          <div className="@container min-w-0 px-gutter pb-24">
            <Profile />
            <Numbers />
            <section id="work" aria-labelledby="work-title" className="scroll-mt-16 pt-14 sm:pt-24">
              <SectionHeading id="work-title" index={2} title="Work" />
              <SkillLens />
              <Timeline />
              <Roles />
              <Builds />
              <Community />
              <Study />
            </section>
            <AgentsSection index={3} />
            <HowItWorks />
            <Contact />
            <Footer />
          </div>
          <div id="ask" className="scroll-mt-14 lg:sticky lg:top-14 lg:h-[calc(100dvh-3.5rem)] lg:self-start print:hidden">
            <AskPanel />
          </div>
        </main>
        <FooterBar />
        <Dock sections={RESUME_SECTIONS} />
      </div>
    </SiteProvider>
  )
}
