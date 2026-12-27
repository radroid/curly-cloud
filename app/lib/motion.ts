import { THEME_KEY } from './theme'

/**
 * Render tiers, and the tiny <head> script that runs before first paint so nothing flashes before
 * hydration. It sets two attributes on <html>:
 * - `data-motion`: `high` | `medium` | `saver`. A choice saved in localStorage wins; otherwise it's
 *   picked from reduced motion, Save-Data, pointer type, cores and memory (`data-tier-auto` marks
 *   an automatic pick).
 * - `data-theme`: `light` | `dark`, only when the visitor picked Day or Night (app/lib/theme.ts).
 *
 * It also forwards old links: the resume lived at `/` until it moved to `/resume`, and citations,
 * agents' answers and bookmarks still point at `/#r-…` and the old sections.
 */

export type MotionTier = 'high' | 'medium' | 'saver'

export const MOTION_TIERS: { id: MotionTier; label: string }[] = [
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'saver', label: 'Saver' },
]

/** localStorage: the visitor's chosen tier. */
export const TIER_KEY = 'curlycloud-tier'

export function isMotionTier(v: unknown): v is MotionTier {
  return v === 'high' || v === 'medium' || v === 'saver'
}

// Plain ES5 on purpose: it runs before anything else, in every browser that loads the page.
export const BOOT_SCRIPT = `(function(){var d=document.documentElement;try{
var h=location.hash.slice(1);
if(location.pathname==='/'&&/^(r-.+|work|fit|agents|contact|privacy|ask)$/.test(h))location.replace('/resume#'+(h==='fit'?'home':h));
var p=localStorage.getItem('${THEME_KEY}');
if(p==='light'||p==='dark')d.setAttribute('data-theme',p);
var t=localStorage.getItem('${TIER_KEY}');
var rm=matchMedia('(prefers-reduced-motion: reduce)').matches;
if(t!=='high'&&t!=='medium'&&t!=='saver'){
var c=navigator.connection,n=navigator.hardwareConcurrency||8,m=navigator.deviceMemory||8;
t=rm||(c&&c.saveData)?'saver':matchMedia('(pointer: coarse)').matches||n<=4||m<=4?'medium':'high';
d.setAttribute('data-tier-auto','');}
d.setAttribute('data-motion',t);
}catch(e){}})()`

/** The tier currently applied to the page (`saver` before the head script has run, e.g. on the server). */
export function currentTier(): MotionTier {
  if (typeof document === 'undefined') return 'saver'
  const t = document.documentElement.dataset.motion
  return isMotionTier(t) ? t : 'saver'
}

/**
 * True when motion is off, matching the `still:` variant: the Saver tier, or reduced motion unless the
 * visitor opted in to a render tier. Scripted motion (smooth scroll, WAAPI) checks this, since the CSS
 * motion-off rule doesn't reach it.
 */
export function motionOff(): boolean {
  const d = document.documentElement.dataset.motion
  if (d === 'saver') return true
  if (d === 'high' || d === 'medium') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Apply a tier. `persist: false` is for automatic downgrades (slow frames), which shouldn't
 * overwrite what the visitor chose.
 */
export function applyTier(tier: MotionTier, { persist = true }: { persist?: boolean } = {}): void {
  const d = document.documentElement
  d.dataset.motion = tier
  if (!persist) return
  delete d.dataset.tierAuto
  try {
    localStorage.setItem(TIER_KEY, tier)
  } catch {
    // Private mode or storage disabled: the choice lasts for this page only.
  }
}
