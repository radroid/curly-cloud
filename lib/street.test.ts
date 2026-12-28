import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LOOKS, pickLook, still } from './street'

const at = (iso: string): Date => new Date(iso)
const JULY = at('2026-07-15T16:00:00Z')

describe('pickLook', () => {
  it.each([
    ['Light Rain', 'rain'],
    ['Light Rainshower', 'rain'],
    ['Drizzle', 'rain'],
    ['Thunderstorm', 'rain'],
    ['Showers', 'rain'],
    ['Freezing Rain', 'rain'],
    ['Light Rain and Snow', 'rain'],
    ['Light Snow', 'snow'],
    ['Light Snowshower', 'snow'],
    ['Flurries', 'snow'],
    ['Ice Pellets', 'snow'],
    ['Blowing Snow', 'snow'],
    ['Mostly Cloudy', 'clear'],
    ['Fog', 'clear'],
    ['Ice Crystals', 'clear'],
    [null, 'clear'],
  ])('%s in July is %s', (condition, look) => {
    expect(pickLook(condition, JULY)).toBe(look)
  })

  it('has fall leaves through October and November, by the date in Toronto', () => {
    expect(pickLook('Sunny', at('2026-10-01T03:59:00Z'))).toBe('clear')
    expect(pickLook('Sunny', at('2026-10-01T04:00:00Z'))).toBe('fall')
    expect(pickLook('Sunny', at('2026-12-01T04:59:00Z'))).toBe('fall')
    expect(pickLook('Sunny', at('2026-12-01T05:00:00Z'))).toBe('clear')
  })

  it('puts the weather before the season', () => {
    expect(pickLook('Rain', at('2026-10-20T16:00:00Z'))).toBe('rain')
  })
})

it('has a still picture for every look, by day and by night', () => {
  for (const look of LOOKS)
    for (const time of ['day', 'night'] as const) expect(existsSync(`public${still(look, time).split('?')[0]}`), `${look} ${time}`).toBe(true)
})
