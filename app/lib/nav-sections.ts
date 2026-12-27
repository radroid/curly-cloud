export interface NavSection {
  id: string
  label: string
}

/** The bracket nav shared by the top bar and the mobile dock: `[1] HOME` … `[5] CONTACT`. */
export const NAV_SECTIONS: NavSection[] = [
  { id: 'home', label: 'Home' },
  { id: 'work', label: 'Work' },
  { id: 'fit', label: 'Fit' },
  { id: 'agents', label: 'Agents' },
  { id: 'contact', label: 'Contact' },
]

/** /resume opens on the match, which is also its fit check. */
export const RESUME_SECTIONS: NavSection[] = NAV_SECTIONS.filter((s) => s.id !== 'fit').map((s) => (s.id === 'home' ? { ...s, label: 'Match' } : s))
