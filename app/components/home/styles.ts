// Day turns to night over two seconds, in step with the scene. Set wherever a colour is, since it doesn't reach children.
export const EASE = 'transition-colors duration-[2s]'
export const STRONG = `font-medium text-home-ink ${EASE}`

/** What sits on the page's paper while a word is held up: a small print. */
export const CARD = 'block overflow-hidden rounded-2xl border-4 border-white shadow-[0_10px_30px_rgb(0_0_0/0.28)] night:border-home-rule'

/**
 * A word you can press: a dotted line that turns solid under the mouse. The line is drawn on the text and the
 * padding is outside it, so the target is 44 px tall without moving the line of text.
 */
export const PRESS =
  '-my-[11px] inline-block cursor-pointer py-[11px] text-home-ink underline decoration-home-dim decoration-dotted decoration-1 underline-offset-[5px] [transition:color_2s,text-decoration-color_0.2s] hover:decoration-home-ink hover:decoration-solid focus-visible:decoration-solid'
