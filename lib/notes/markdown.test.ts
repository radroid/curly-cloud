import { describe, expect, it } from 'vitest'
import { buildFeed } from './feed'
import { parseBlocks, parseInline } from './markdown'

describe('parseBlocks', () => {
  it('reads every kind of block, including ones that touch without a blank line', () => {
    const md = ['## What broke', 'Two dev servers', 'at 4.5 GB each:', '- one', '- two', '  wrapped', '1. first', '2) second', '> said', '> twice', '```sh', '## not a heading', '', 'run', '```', '### After'].join('\n')
    expect(parseBlocks(md)).toEqual([
      { type: 'heading', level: 2, text: 'What broke' },
      { type: 'paragraph', text: 'Two dev servers at 4.5 GB each:' },
      { type: 'list', ordered: false, items: ['one', 'two wrapped'] },
      { type: 'list', ordered: true, items: ['first', 'second'] },
      { type: 'quote', text: 'said twice' },
      { type: 'code', text: '## not a heading\n\nrun' },
      { type: 'heading', level: 3, text: 'After' },
    ])
  })

  it('finishes on a code block that is never closed', () => {
    expect(parseBlocks('```\nrun')).toEqual([{ type: 'code', text: 'run' }])
  })
})

describe('parseInline', () => {
  it('reads bold, italics, code and links, and leaves lone asterisks alone', () => {
    expect(parseInline('**b** and *i* and `a*b*` [x](https://a.dev/y) 2 * 3 * 4')).toEqual([
      { type: 'strong', text: 'b' },
      { type: 'text', text: ' and ' },
      { type: 'em', text: 'i' },
      { type: 'text', text: ' and ' },
      { type: 'code', text: 'a*b*' },
      { type: 'text', text: ' ' },
      { type: 'link', text: 'x', href: 'https://a.dev/y' },
      { type: 'text', text: ' 2 * 3 * 4' },
    ])
  })

  it.each(['javascript:alert', 'data:text/html,x', '//evil.dev', 'http://plain.dev'])('does not link to %s', (href) => {
    expect(parseInline(`[x](${href})`)).toEqual([{ type: 'text', text: `[x](${href})` }])
  })
  it('links to a page on this site', () => {
    expect(parseInline('[mine](/notes/one)')).toEqual([{ type: 'link', text: 'mine', href: '/notes/one' }])
  })
})

it('escapes titles and summaries in the feed', () => {
  const xml = buildFeed([{ slug: 'one', title: 'R&D <fast>', kind: 'tip', date: '2026-12-20', summary: 'a "b"', body: 'b' }], 'https://curlycloud.dev')
  expect(xml).toContain('<title>R&amp;D &lt;fast&gt;</title>')
  expect(xml).toContain('<description>a &quot;b&quot;</description>')
  expect(xml).toContain('<guid isPermaLink="true">https://curlycloud.dev/notes/one</guid>')
  expect(xml).toContain('<pubDate>Sun, 20 Dec 2026 12:00:00 GMT</pubDate>')
})
