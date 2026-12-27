export interface NavSection {
  id: string
  label: string
}

/** The bracket nav shared by the resume's top bar and mobile dock: `[1] MATCH` … `[4] CONTACT`. */
export const NAV_SECTIONS: NavSection[] = [
  { id: 'home', label: 'Match' },
  { id: 'work', label: 'Work' },
  { id: 'agents', label: 'Agents' },
  { id: 'contact', label: 'Contact' },
]
