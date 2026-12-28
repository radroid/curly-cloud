/**
 * Rewrites content/notes.json from a folder of approved drafts. The private drafts repo runs this when
 * Raj merges one:   bun scripts/publish-notes.ts <folder of .md files>
 * The folder is the whole truth: a note removed from it is taken off the site. One bad draft stops them all.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Note } from '@/content/notes'
import { parseNote, sortNotes } from '@/lib/notes/parse'

const dir = process.argv[2]
if (!dir) {
  console.error('Usage: bun scripts/publish-notes.ts <folder of .md files>')
  process.exit(1)
}

const notes: Note[] = []
const errors: string[] = []
for (const file of readdirSync(resolve(dir)).filter((f) => f.endsWith('.md'))) {
  const parsed = parseNote(file, readFileSync(join(resolve(dir), file), 'utf8'))
  if (parsed.ok) notes.push(parsed.note)
  else errors.push(...parsed.errors)
}
if (errors.length) {
  console.error(`Nothing published:\n${errors.map((e) => `- ${e}`).join('\n')}`)
  process.exit(1)
}

writeFileSync(fileURLToPath(new URL('../content/notes.json', import.meta.url)), `${JSON.stringify(sortNotes(notes), null, 2)}\n`)
console.log(`Published ${notes.length} note${notes.length === 1 ? '' : 's'}.`)
