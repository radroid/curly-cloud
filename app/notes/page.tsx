import type { Metadata } from 'next'
import Link from 'next/link'
import { NOTES } from '@/content/notes'
import { NoteMeta } from './note-meta'

const DESCRIPTION = 'Project stories, how I work, and small tips for building with AI agents.'

export const metadata: Metadata = {
  title: 'Notes',
  description: DESCRIPTION,
  alternates: { canonical: '/notes', types: { 'application/rss+xml': '/notes/feed.xml' } },
  openGraph: { title: 'Notes', description: DESCRIPTION, url: '/notes', siteName: 'curlycloud.dev', type: 'website' },
}

export default function NotesPage() {
  return (
    <>
      <h1 className="type-display pt-[clamp(48px,9vh,96px)] text-[clamp(56px,12vw,112px)]">Notes</h1>
      <p className="mt-5 max-w-[46ch] text-lg text-muted">{DESCRIPTION}</p>
      {NOTES.length ? (
        <ul className="mt-12 border-t border-rule">
          {NOTES.map((n) => (
            <li key={n.slug} className="group relative border-b border-rule py-7">
              <NoteMeta note={n} />
              <h2 className="mt-2 text-xl font-semibold leading-snug">
                {/* The pseudo-element makes the whole row the link. */}
                <Link href={`/notes/${n.slug}`} className="decoration-coral decoration-2 underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                  {n.title}
                </Link>
              </h2>
              <p className="mt-2 max-w-[64ch] text-muted">{n.summary}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-12 border-t border-rule pt-7 text-muted">
          Nothing published yet. Until then,{' '}
          <Link href="/resume#ask" className="font-medium text-forest underline underline-offset-4">
            ask my AI clone
          </Link>{' '}
          about my work.
        </p>
      )}
    </>
  )
}
