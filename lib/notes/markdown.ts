/** The Markdown a note may use: ## and ### headings, paragraphs, lists, quotes, code blocks, and inline marks. */

export type Block =
  | { type: 'heading'; level: 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'quote'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'code'; text: string }

export type Inline = { type: 'text' | 'strong' | 'em' | 'code'; text: string } | { type: 'link'; text: string; href: string }

const ITEM = /^(?:([-*])|\d+[.)])\s+/
const STARTS_BLOCK = /^(?:```|#{2,3}\s|>\s?|[-*]\s|\d+[.)]\s)/

export function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const out: Block[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    if (line.startsWith('```')) {
      const code: string[] = []
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i])
      i++
      out.push({ type: 'code', text: code.join('\n') })
      continue
    }
    const heading = /^(#{2,3})\s+(.*)$/.exec(line)
    if (heading) {
      out.push({ type: 'heading', level: heading[1].length as 2 | 3, text: heading[2].trim() })
      i++
      continue
    }
    if (line.startsWith('>')) {
      const quote: string[] = []
      for (; i < lines.length && lines[i].startsWith('>'); i++) quote.push(lines[i].replace(/^>\s?/, ''))
      out.push({ type: 'quote', text: quote.join(' ').trim() })
      continue
    }
    if (ITEM.test(line)) {
      const ordered = !ITEM.exec(line)![1]
      const items: string[] = []
      for (; i < lines.length && lines[i].trim(); i++) {
        const mark = ITEM.exec(lines[i])
        if (mark ? !mark[1] !== ordered : STARTS_BLOCK.test(lines[i])) break
        if (mark) items.push(lines[i].slice(mark[0].length).trim())
        else items[items.length - 1] += ` ${lines[i].trim()}`
      }
      out.push({ type: 'list', ordered, items })
      continue
    }
    const text: string[] = [line.trim()]
    for (i++; i < lines.length && lines[i].trim() && !STARTS_BLOCK.test(lines[i]); i++) text.push(lines[i].trim())
    out.push({ type: 'paragraph', text: text.join(' ') })
  }
  return out
}

const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[([^\]]+)\]\(([^()\s]+)\)/g

/** Links may only go to https or to a page on this site; anything else stays as the text it was written as. */
function isSafeHref(href: string): boolean {
  return /^https:\/\//.test(href) || /^\/(?!\/)/.test(href)
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  let at = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push({ type: 'text', text: text.slice(at, m.index) })
    if (m[1] !== undefined) out.push({ type: 'code', text: m[1] })
    else if (m[2] !== undefined) out.push({ type: 'strong', text: m[2] })
    else if (m[3] !== undefined) out.push({ type: 'em', text: m[3] })
    else if (isSafeHref(m[5])) out.push({ type: 'link', text: m[4], href: m[5] })
    else out.push({ type: 'text', text: m[0] })
    at = m.index + m[0].length
  }
  if (at < text.length) out.push({ type: 'text', text: text.slice(at) })
  return out
}
