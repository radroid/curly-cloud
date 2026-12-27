import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { LIVE_PROJECTS } from '@/content/projects'
import { RESUME } from '@/content/resume'
import { KingStreet } from '@/app/components/home/king-street'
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

// Day turns to night over two seconds, in step with the scene. Set wherever a colour is, since it doesn't reach children.
const EASE = 'transition-colors duration-[2s]'
const STRONG = `font-medium text-home-ink ${EASE}`
// The padding makes a 44 px target without moving the line.
const LINK = `-my-2.5 inline-block py-2.5 text-home-ink underline decoration-dotted underline-offset-4 ${EASE}`

function profile(label: string): string {
  const link = RESUME.links.find((l) => l.label === label)
  if (!link) throw new Error(`content/resume.ts has no ${label} link`)
  return link.href
}

function TextLink({ href, children }: { href: string; children: React.ReactNode }): React.ReactNode {
  if (href.startsWith('/')) {
    return (
      <Link href={href} className={LINK}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} target="_blank" rel="noopener" className={LINK}>
      {children}
    </a>
  )
}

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
              I’m <b className={STRONG}>Raj</b>, an <b className={STRONG}>AI engineer</b> based in <b className={STRONG}>Toronto</b>.
            </h1>
            <p>{RESUME.pitch}</p>
            <p>
              My <TextLink href="/resume">resume</TextLink> shows how well we’d match. Find me on <TextLink href={profile('LinkedIn')}>LinkedIn</TextLink> or{' '}
              <TextLink href={profile('GitHub')}>GitHub</TextLink>.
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
