/**
 * What's live and maintained right now, listed on the homepage. A project leaves the list when it
 * stops being looked after. Client sites go by name and link only.
 */
export interface LiveProject {
  name: string
  href: string
  about?: string
}

export const LIVE_PROJECTS: LiveProject[] = [
  { name: 'AI clone', href: '/resume#ask', about: 'Answers questions about my work, as me' },
  { name: 'REGDOC Assistant', href: 'https://npx.curlycloud.dev', about: 'Answers questions on nuclear regulations, with citations' },
  { name: 'Open Invite', href: 'https://openinviteto.ca', about: 'Toronto events and tickets' },
  { name: 'Earned', href: 'https://75.createplus.club', about: 'A habit tracker' },
  { name: 'My T3 Code fork', href: 'https://coil.curlycloud.dev', about: 'My own build of the coding-agent app' },
  { name: 'Stella 56 app', href: 'https://stella56.app' },
  { name: 'Stella 56 jewelry', href: 'https://www.stella56diamonds.com' },
  { name: 'Kay Vee Gems', href: 'https://kayveegems.com' },
]
