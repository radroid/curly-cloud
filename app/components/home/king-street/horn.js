// The streetcar's horn: two soft notes, the higher one joining in just after the lower. It is made here, so there is no sound to
// download, and nothing is set up until the first honk.
const NOTES = [
  [349, 0],
  [440, 0.13],
]
const LONG = 0.6
let ctx,
  last = -Infinity

/** Play one honk on `on` (an AudioContext, or an offline one to measure it), starting at time t. Returns the last thing to end. */
export function honk(on, t) {
  let end
  for (const [f, wait] of NOTES) {
    const o = on.createOscillator(),
      soft = on.createBiquadFilter(),
      g = on.createGain()
    o.type = 'sawtooth'
    o.frequency.value = f
    soft.type = 'lowpass'
    soft.frequency.value = 900
    soft.Q.value = 0.4
    g.gain.setValueAtTime(0, t + wait)
    g.gain.linearRampToValueAtTime(0.07, t + wait + 0.03)
    g.gain.setValueAtTime(0.07, t + LONG - 0.22)
    g.gain.linearRampToValueAtTime(0, t + LONG)
    o.connect(soft).connect(g).connect(on.destination)
    o.start(t + wait)
    o.stop(t + LONG)
    end = o
  }
  return end
}

/** Honk, in answer to a tap: browsers allow sound only then. Silent where there is no Web Audio, or if it honked a moment ago. */
export function horn() {
  const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext,
    now = performance.now()
  if (!Context || now - last < 700) return
  last = now
  ctx ??= new Context()
  ctx.resume().then(
    () => {
      // a browser that kept it waiting for a later tap has that one to honk for
      if (performance.now() - now < 400) honk(ctx, ctx.currentTime + 0.01).onended = () => ctx.suspend()
    },
    () => {},
  )
}
