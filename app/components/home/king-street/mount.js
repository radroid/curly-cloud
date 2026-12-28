import { Engine, H, W } from './engine'
import { fetchGong } from './gong'
import { rnd } from './paint'
import { KING_STREET, PAINTING } from './street'

/**
 * @typedef {object} KingStreetStage
 * @property {(on: boolean) => void} night Ease to night or day.
 * @property {(x: number, y: number) => void} tap As if the visitor tapped here, in fractions of the picture.
 * @property {() => void} stop Take it all down again, for a page that changes without reloading.
 */

/** Paint the streetcar ahead of mounting, a picture at a time, so a slow phone still answers a scroll or a tap. */
export async function paintAhead() {
  for (const paint of PAINTING) {
    paint()
    await new Promise((r) => setTimeout(r))
  }
}

/**
 * Run the street on a canvas. It pauses when it is off screen or the tab is hidden, and drops fur and resolution on a slow device.
 * @param {HTMLCanvasElement} canvas
 * @param {Record<string, object>} models public/models/king-street.json
 * @param {{ still?: boolean, dark?: boolean, look?: import('@/lib/street').Look }} [options] `still` (motion off) only moves for a while after a tap; `dark` is night.
 * @returns {KingStreetStage}
 */
export function mountKingStreet(canvas, models, { still = false, dark = false, look = 'clear' } = {}) {
  const E = new Engine(canvas)
  E.models = models
  E.dark = dark
  E.look = look
  let raf = 0,
    last = 0,
    seen = true,
    dn = null,
    far = false,
    awake = 0,
    ready = false,
    slow = 0,
    n = 0
  const off = new AbortController(),
    on = { signal: off.signal }
  const quiet = () => still && awake <= 0
  // A slow device gets less fur first, then fewer pixels. It never goes back up, so the picture does not flicker between the two.
  const pace = (ms) => {
    if (++n < 40) return
    slow = slow * 0.95 + (ms > 25 ? 1 : 0) * 0.05
    if (slow < 0.6) return
    slow = 0
    n = 0
    if ((E.q ?? 1) > 0.5) E.q = (E.q ?? 1) - 0.25
    else if ((E.dpr ?? 2) > 1.1) {
      E.dpr = Math.max(1, (E.dpr ?? 2) - 0.5)
      E.size()
    }
  }
  const frame = (now) => {
    raf = 0
    if (last) pace(now - last)
    const dt = last ? Math.min((now - last) / 1000, 1 / 24) : 1 / 60
    last = now
    awake -= dt
    E.step(dt)
    E.render()
    go()
  }
  const go = () => {
    if (!raf && ready && seen && !document.hidden && !quiet()) raf = requestAnimationFrame(frame)
    else if (!raf) last = 0
  }
  const at = (e) => {
      const r = canvas.getBoundingClientRect()
      return E.toWorld((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
    },
    wake = () => {
      awake = 24
      go()
    },
    tap = (p) => {
      if (!ready) return
      E.sc.tap(...p)
      wake()
    }
  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        tap([rnd(110, W - 110), rnd(80, H - 80)])
      }
    },
    on,
  )
  // A finger may be starting a scroll, so a touch counts as a tap when it lifts without having moved. A mouse taps at once.
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!ready || !e.isPrimary) return
      dn = at(e)
      far = false
      if (e.pointerType === 'mouse') tap(dn)
    },
    on,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!ready) return
      const p = at(e)
      if (!dn) {
        if (e.pointerType === 'mouse') E.sc.hover?.(...p)
        return
      }
      if (Math.hypot(p[0] - dn[0], p[1] - dn[1]) * E.view[2] > 9) {
        far = true
        E.sc.drag?.(...p)
        dn = p
        wake()
      }
    },
    on,
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (dn && !far && e.pointerType !== 'mouse') tap(at(e))
      E.sc?.release?.()
      dn = null
    },
    on,
  )
  for (const t of ['pointercancel', 'pointerleave'])
    canvas.addEventListener(
      t,
      () => {
        E.sc?.release?.()
        dn = null
        if (t === 'pointerleave') E.sc?.leave?.()
      },
      on,
    )
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      ready = false
    },
    on,
  )
  canvas.addEventListener('webglcontextrestored', () => location.reload(), on)
  document.addEventListener('visibilitychange', go, on)
  const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting
      go()
    }),
    ro = new ResizeObserver(() => {
      if (!ready) return
      E.size()
      E.render()
      go()
    })
  io.observe(canvas)
  ro.observe(canvas)
  E.setScene(KING_STREET)
  canvas.style.touchAction = 'pan-y'
  for (let i = 0; i < 30; i++) E.step(1 / 60)
  ready = true
  E.render()
  awake = still ? 0 : 1
  go()
  fetchGong()
  return {
    night(on) {
      E.dark = on
      if (!ready) return
      if (still) {
        E.sc.dusk(on ? 1 : 0)
        E.render()
      }
      awake = Math.max(awake, 4)
      go()
    },
    tap: (x, y) => tap(E.toWorld(x, y)),
    stop() {
      ready = false
      cancelAnimationFrame(raf)
      off.abort()
      io.disconnect()
      ro.disconnect()
      E.sc.dispose()
      E.gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
