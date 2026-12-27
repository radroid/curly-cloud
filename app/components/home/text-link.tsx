import Link from 'next/link'
import { PRESS } from './styles'

export function TextLink({ href, children }: { href: string; children: React.ReactNode }): React.ReactNode {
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
