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
  { name: 'AI clone', href: '/resume#ask', about: 'Ask it about my work, and it answers as me' },
  { name: 'REGDOC Assistant', href: 'https://npx.curlycloud.dev', about: 'Answers questions on Canadian nuclear regulations, and shows its sources' },
  { name: 'Open Invite', href: 'https://openinviteto.ca', about: 'Small community events in Toronto' },
  { name: 'Earned', href: 'https://75.createplus.club', about: 'A habit tracker with an AI coach' },
  { name: 'My T3 Code fork', href: 'https://coil.curlycloud.dev', about: 'My version of an app for running coding agents' },
  { name: 'Stella 56 app', href: 'https://stella56.app' },
  { name: 'Stella 56 jewelry', href: 'https://www.stella56diamonds.com' },
  { name: 'Kay Vee Gems', href: 'https://kayveegems.com' },
]
