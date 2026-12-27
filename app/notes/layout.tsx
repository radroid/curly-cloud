import { Anton } from 'next/font/google'
import Link from 'next/link'

// Same display face as the home page, loaded per section so /terminal and /mac don't fetch it.
const anton = Anton({ subsets: ['latin'], weight: '400', variable: '--font-anton', display: 'swap' })

const link = 'inline-flex min-h-11 items-center underline decoration-current/45 decoration-1 underline-offset-4 transition-colors hover:text-ink hover:decoration-current'

export default function NotesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${anton.variable} flex min-h-dvh flex-col bg-paper text-ink`}>
      <header className="border-b border-rule px-gutter print:hidden">
        <nav aria-label="Site" className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-5">
          <Link href="/" className="type-display inline-flex h-11 items-center whitespace-nowrap text-[21px]">
            Raj Dholakia
          </Link>
          <Link href="/notes" className="inline-flex h-11 items-center font-mono text-[13px] font-medium text-muted transition-colors hover:text-ink">
            Notes
          </Link>
        </nav>
      </header>
      <main className="flex-1 px-gutter">
        <div className="mx-auto max-w-3xl">{children}</div>
      </main>
      <footer className="px-gutter text-sm text-muted print:hidden">
        <div className="mx-auto mt-20 flex max-w-3xl flex-wrap gap-x-5 border-t border-rule py-4">
          <Link href="/" className={link}>
            Resume
          </Link>
          <Link href="/#ask" className={link}>
            Ask my AI clone
          </Link>
          <a href="/notes/feed.xml" className={link}>
            RSS
          </a>
        </div>
      </footer>
    </div>
  )
}
