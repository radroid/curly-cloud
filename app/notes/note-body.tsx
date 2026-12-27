import { parseBlocks, parseInline, type Block } from '@/lib/notes/markdown'

function Inline({ text }: { text: string }) {
  return parseInline(text).map((part, i) => {
    switch (part.type) {
      case 'strong':
        return (
          <strong key={i} className="font-semibold">
            {part.text}
          </strong>
        )
      case 'em':
        return <em key={i}>{part.text}</em>
      case 'code':
        return (
          <code key={i} className="rounded bg-rule/50 px-1 font-mono text-[0.88em] [overflow-wrap:anywhere]">
            {part.text}
          </code>
        )
      case 'link':
        return (
          <a key={i} href={part.href} className="font-medium text-forest underline decoration-current/45 underline-offset-4 hover:decoration-current">
            {part.text}
          </a>
        )
      default:
        return part.text
    }
  })
}

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case 'heading':
      return block.level === 2 ? (
        <h2 className="mt-12 text-2xl font-semibold leading-snug">
          <Inline text={block.text} />
        </h2>
      ) : (
        <h3 className="mt-9 text-lg font-semibold leading-snug">
          <Inline text={block.text} />
        </h3>
      )
    case 'quote':
      return (
        <blockquote className="mt-6 border-l-2 border-coral pl-5 text-muted">
          <Inline text={block.text} />
        </blockquote>
      )
    case 'code':
      return (
        <pre className="mt-6 whitespace-pre-wrap rounded-lg bg-term-bg p-4 font-mono text-sm leading-relaxed text-term-text [overflow-wrap:anywhere] print:bg-transparent print:text-ink">
          <code>{block.text}</code>
        </pre>
      )
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul'
      return (
        <List className={`mt-5 space-y-2 pl-6 marker:text-coral-ink ${block.ordered ? 'list-decimal' : 'list-disc'}`}>
          {block.items.map((item, i) => (
            <li key={i} className="pl-1">
              <Inline text={item} />
            </li>
          ))}
        </List>
      )
    }
    default:
      return (
        <p className="mt-5">
          <Inline text={block.text} />
        </p>
      )
  }
}

export function NoteBody({ markdown }: { markdown: string }) {
  return (
    <div className="max-w-[68ch] text-[17px] leading-[1.7]">
      {parseBlocks(markdown).map((b, i) => (
        <BlockView key={i} block={b} />
      ))}
    </div>
  )
}
