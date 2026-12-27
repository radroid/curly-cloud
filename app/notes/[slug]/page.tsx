import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { NOTES, type Note } from '@/content/notes'
import { RESUME } from '@/content/resume'
import { NoteBody } from '../note-body'
import { NoteMeta } from '../note-meta'

interface Props {
  params: Promise<{ slug: string }>
}

export const dynamicParams = false

export function generateStaticParams(): { slug: string }[] {
  return NOTES.map(({ slug }) => ({ slug }))
}

async function findNote(params: Props['params']): Promise<Note> {
  const { slug } = await params
  return NOTES.find((n) => n.slug === slug) ?? notFound()
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const note = await findNote(params)
  const url = `/notes/${note.slug}`
  return {
    title: note.title,
    description: note.summary,
    alternates: { canonical: url, types: { 'application/rss+xml': '/notes/feed.xml' } },
    openGraph: { title: note.title, description: note.summary, url, siteName: 'curlycloud.dev', type: 'article', publishedTime: note.date, authors: [RESUME.name] },
  }
}

export default async function NotePage({ params }: Props) {
  const note = await findNote(params)
  const structured = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: note.title,
    description: note.summary,
    datePublished: note.date,
    url: `https://curlycloud.dev/notes/${note.slug}`,
    author: { '@type': 'Person', name: RESUME.name, url: 'https://curlycloud.dev' },
  }
  return (
    <article className="pt-[clamp(40px,7vh,72px)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, '\\u003c') }} />
      <NoteMeta note={note} />
      <h1 className="mt-3 max-w-[24ch] text-balance text-[clamp(32px,6vw,48px)] font-semibold leading-[1.12] tracking-[-0.02em]">{note.title}</h1>
      <p className="mt-5 max-w-[56ch] text-xl leading-normal text-muted">{note.summary}</p>
      <div className="mt-9 border-t border-rule pt-3">
        <NoteBody markdown={note.body} />
      </div>
      <Link href="/notes" className="mt-12 inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4 print:hidden">
        All notes
      </Link>
    </article>
  )
}
