import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { LIVE_PROJECTS } from '@/content/projects'
import { RESUME } from '@/content/resume'
import { KingStreet } from '@/app/components/home/king-street'
import { Peek } from '@/app/components/home/peek'
import { Story } from '@/app/components/home/story'
import { EASE, PRESS, STRONG } from '@/app/components/home/styles'
import { PAGE_COLOR } from '@/app/lib/theme'

export const metadata: Metadata = {
  alternates: { canonical: '/', types: { 'text/plain': '/llms.txt' } },
}

// A pick on the Day/Night switch updates these (king-street.tsx).
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: PAGE_COLOR.light },
    { media: '(prefers-color-scheme: dark)', color: PAGE_COLOR.dark },
  ],
  colorScheme: 'light dark',
}

const personJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: RESUME.name,
  jobTitle: 'AI Engineer',
  description: RESUME.pitch,
  email: `mailto:${RESUME.email}`,
  url: 'https://curlycloud.dev',
  address: { '@type': 'PostalAddress', addressLocality: 'Toronto', addressRegion: 'ON', addressCountry: 'CA' },
  sameAs: RESUME.links.filter((l) => !l.href.includes('curlycloud.dev')).map((l) => l.href),
  worksFor: { '@type': 'Organization', name: RESUME.experience[0].company },
  knowsAbout: ['Model Context Protocol', 'Retrieval-augmented generation', 'LLM evaluation', 'AI agents', 'TypeScript', 'Python'],
}

function profile(label: string): string {
  const link = RESUME.links.find((l) => l.label === label)
  if (!link) throw new Error(`content/resume.ts has no ${label} link`)
  return link.href
}

function TextLink({ href, children }: { href: string; children: React.ReactNode }): React.ReactNode {
  if (href.startsWith('/')) {
    return (
      <Link href={href} className={PRESS}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} target="_blank" rel="noopener" className={PRESS}>
      {children}
    </a>
  )
}

// What sits on the page's paper while a word is held up: a small print.
const CARD = 'block overflow-hidden rounded-2xl border-4 border-white shadow-[0_10px_30px_rgb(0_0_0/0.28)] night:border-home-rule'

/** The front door: a raccoon on King Street, who Raj is, and what's live. The resume is at /resume. */
export default function Home(): React.ReactNode {
  return (
    <div className={`home-root min-h-dvh bg-home leading-[1.65] text-home-dim ${EASE}`}>
      <main id="main" className="mx-auto max-w-[600px] pb-18 pt-10">
        <KingStreet />
        <div className="mx-auto mt-6 max-w-[460px] px-6">
          <div className="space-y-[18px]">
            <p>Hey,</p>
            <h1 className="text-base font-normal">
              I’m{' '}
              <Peek word="Raj">
                <Image
                  src="/raj-avatar.webp"
                  alt="Raj, drawn: curly black hair, a beard and a big smile"
                  width={136}
                  height={136}
                  className={`w-34 max-w-none ${CARD}`}
                />
              </Peek>
              , an <b className={STRONG}>AI engineer</b> in{' '}
              <Peek word="Toronto" side="right">
                {(['day', 'night'] as const).map((time) => (
                  <Image
                    key={time}
                    src={`/scene/toronto-${time}.svg`}
                    alt="The Toronto skyline from the islands, with the CN Tower"
                    width={176}
                    height={128}
                    unoptimized
                    className={`w-46 max-w-none ${CARD} ${time === 'day' ? 'night:hidden' : 'hidden night:block'}`}
                  />
                ))}
              </Peek>
              . I build AI features that make it past the demo.
            </h1>
            <Story />
            <p>
              There’s more in my <TextLink href="/resume">resume</TextLink>, which can also tell you how well we’d match. Or find me on{' '}
              <TextLink href={profile('LinkedIn')}>LinkedIn</TextLink> and <TextLink href={profile('GitHub')}>GitHub</TextLink>.
            </p>
          </div>
          <h2 className={`mb-2.5 mt-[30px] ${STRONG}`}>Live now</h2>
          <ul>
            {LIVE_PROJECTS.map((p) => (
              <li key={p.href} className={`border-t border-home-rule py-2.5 text-[15px] leading-normal ${EASE}`}>
                <TextLink href={p.href}>{p.name}</TextLink>
                {p.about && <span className="block">{p.about}</span>}
              </li>
            ))}
          </ul>
          <p className={`mt-8 text-[13px] leading-6 ${EASE}`}>
            The street has Toronto’s weather right now. Data source:{' '}
            <TextLink href="https://eccc-msc.github.io/open-data/licence/readme_en">Environment and Climate Change Canada</TextLink>.
          </p>
        </div>
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd).replace(/</g, '\\u003c') }} />
    </div>
  )
}
