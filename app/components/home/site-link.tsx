import Image, { type StaticImageData } from 'next/image'
import { Peek } from './peek'
import { CARD } from './styles'

interface SiteLinkProps {
  word: string
  href: string
  /** What the link opens, as written on the card. */
  name?: string
  picture: StaticImageData
}

/** A link that shows a picture of where it goes. */
export function SiteLink({ word, href, name = word, picture }: SiteLinkProps): React.ReactNode {
  return (
    <Peek word={word} href={href}>
      <span className={`w-70 ${CARD}`}>
        <Image src={picture} alt="" unoptimized fetchPriority="low" className="w-full" />
        <span className="flex justify-between whitespace-nowrap bg-white px-2 pb-1 pt-1.5 text-xs font-normal leading-5 text-home-ink night:bg-home-rule">
          <b className="font-medium">{name}</b>
          <span>
            {new URL(href, 'https://curlycloud.dev').hostname.replace('www.', '')}
            {!href.startsWith('/') && <span aria-hidden> ↗</span>}
          </span>
        </span>
      </span>
    </Peek>
  )
}
