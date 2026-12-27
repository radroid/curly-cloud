/** How the homepage's street looks: a clear day, or what Toronto's season and weather make of it. */
export const LOOKS = ['clear', 'fall', 'rain', 'snow'] as const
export type Look = (typeof LOOKS)[number]

export function isLook(value: unknown): value is Look {
  return LOOKS.includes(value as Look)
}

/** A look's still picture. Bump the version when scripts/king-street/posters.mjs has taken new ones. */
export function still(look: Look, time: 'day' | 'night'): string {
  return `/scene/king-street-${look}-${time}.webp?v=1`
}

/**
 * The look for a moment in Toronto. `condition` is Environment Canada's wording for the sky ("Light
 * Snow", "Mostly Cloudy"), or null when it isn't known. Weather comes before season. Freezing rain and
 * a mix of rain and snow leave a wet road, so they count as rain.
 */
export function pickLook(condition: string | null, now: Date): Look {
  if (condition) {
    if (/rain|drizzle|thunder|hail/i.test(condition)) return 'rain'
    if (/snow|flurr|ice pellets/i.test(condition)) return 'snow'
    if (/shower/i.test(condition)) return 'rain'
  }
  // The maples turn in October and the last leaves are down by the end of November.
  const month = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'numeric' }).format(now))
  return month === 10 || month === 11 ? 'fall' : 'clear'
}
