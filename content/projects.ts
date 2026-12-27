import type { StaticImageData } from 'next/image'
import clone from './cards/clone.webp'
import coil from './cards/coil.webp'
import earned from './cards/earned.webp'
import kayVee from './cards/kayvee.webp'
import openInvite from './cards/open-invite.webp'
import regdoc from './cards/regdoc.webp'
import stellaApp from './cards/stella-app.webp'
import stellaJewelry from './cards/stella-jewelry.webp'

/**
 * What's live and maintained right now, listed on the homepage. A project leaves the list when it
 * stops being looked after. Client sites go by name, link and front page only.
 */
export interface LiveProject {
  name: string
  href: string
  about?: string
  /** A still of its front page, for the card its link lifts. */
  picture: StaticImageData
}

export const LIVE_PROJECTS: LiveProject[] = [
  { name: 'AI clone', href: '/resume#ask', about: 'Ask it about my work', picture: clone },
  { name: 'REGDOC Assistant', href: 'https://npx.curlycloud.dev', about: 'Nuclear rules, with sources', picture: regdoc },
  { name: 'Open Invite', href: 'https://openinviteto.ca', about: 'Small events in Toronto', picture: openInvite },
  { name: 'Earned', href: 'https://75.createplus.club', about: 'Habits, with an AI coach', picture: earned },
  { name: 'My T3 Code fork', href: 'https://coil.curlycloud.dev', about: 'Runs coding agents', picture: coil },
  { name: 'Stella 56 app', href: 'https://stella56.app', picture: stellaApp },
  { name: 'Stella 56 jewelry', href: 'https://www.stella56diamonds.com', picture: stellaJewelry },
  { name: 'Kay Vee Gems', href: 'https://kayveegems.com', picture: kayVee },
]
