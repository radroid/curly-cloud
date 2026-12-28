import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import eccc from '@/content/cards/eccc.webp'
import github from '@/content/cards/github.webp'
import gong from '@/content/cards/gong.webp'
import linkedin from '@/content/cards/linkedin.webp'
import resume from '@/content/cards/resume.webp'
import x from '@/content/cards/x.webp'
import { LIVE_PROJECTS } from '@/content/projects'
import { RESUME } from '@/content/resume'
import { KingStreet } from '@/app/components/home/king-street'
import { Peek } from '@/app/components/home/peek'
import { SiteLink } from '@/app/components/home/site-link'
import { Story } from '@/app/components/home/story'
import { CARD, EASE, STRONG } from '@/app/components/home/styles'

export const metadata: Metadata = {
  alternates: { canonical: '/', types: { 'text/plain': '/llms.txt' } },
}

// --color-home in app/global.css, for the browser's own bars.
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fafaf8' },
    { media: '(prefers-color-scheme: dark)', color: '#171918' },
  ],
  colorScheme: 'light dark',
}

const personJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: RESUME.name,
  jobTitle: 'Product Engineer',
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

/** The front door: a raccoon on King Street, who Raj is, and what's live. The resume is at /resume. */
export default function Home(): React.ReactNode {
  return (
    <div className={`home-root min-h-dvh overflow-x-clip bg-home leading-[1.65] text-home-dim ${EASE}`}>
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
              , a <b className={STRONG}>product engineer</b> in{' '}
              <Peek word="Toronto" lean="right">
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
              My <SiteLink word="resume" href="/resume" name="Resume" picture={resume} /> can tell you how well we’d match. I’m also on{' '}
              <SiteLink word="LinkedIn" href={profile('LinkedIn')} picture={linkedin} />, <SiteLink word="GitHub" href={profile('GitHub')} picture={github} />{' '}
              and <SiteLink word="X" href="https://x.com/curlycloud__" picture={x} />.
            </p>
          </div>
          <h2 className={`mb-2.5 mt-[30px] ${STRONG}`}>Live now</h2>
          <ul>
            {LIVE_PROJECTS.map((p) => (
              <li key={p.href} className={`flex flex-wrap justify-between gap-x-4 border-t border-home-rule py-[11px] text-[15px] leading-normal ${EASE}`}>
                <SiteLink word={p.name} href={p.href} picture={p.picture} />
                {p.about && <span>{p.about}</span>}
              </li>
            ))}
          </ul>
          <p className={`mt-8 text-[13px] leading-6 ${EASE}`}>
            The street has Toronto’s weather right now. Data source:{' '}
            <SiteLink
              word="Environment and Climate Change Canada"
              href="https://eccc-msc.github.io/open-data/licence/readme_en"
              name="Open data licence"
              picture={eccc}
            />
            . The streetcar’s gong is a real one, cleaned up from a video by{' '}
            <SiteLink
              word="Sky’s Trains"
              href="https://commons.wikimedia.org/wiki/File:TTC_509_Harbourfront_Streetcar_on_Queen%27s_Quay_(March_2025)_001.webm"
              name="CC BY 3.0"
              picture={gong}
            />{' '}
            (CC BY 3.0).
          </p>
        </div>
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd).replace(/</g, '\\u003c') }} />
    </div>
  )
}
