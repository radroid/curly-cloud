// The streetcar's gong is a real one: TTC streetcar 4420 on Queens Quay in March 2025, four strikes from a video by Sky's Trains
// (CC BY 3.0, credited on the homepage), cut out and with the street noise turned down.
// https://commons.wikimedia.org/wiki/File:TTC_509_Harbourfront_Streetcar_on_Queen%27s_Quay_(March_2025)_001.webm
const GONG = '/scene/gong.mp3'
let bytes,
  sound,
  ctx,
  last = -Infinity

/** Fetch the recording ahead, so that a tap is answered at once. */
export function fetchGong() {
  bytes ??= fetch(GONG).then((r) => {
    if (!r.ok) throw new Error(`${GONG}: ${r.status}`)
    return r.arrayBuffer()
  })
  bytes.catch(() => {})
}

/** Sound the gong, in answer to a tap: browsers allow sound only then. Silent if it can't play, or if it sounded a moment ago. */
export function gong() {
  const now = performance.now()
  if (!bytes || !globalThis.AudioContext || now - last < 700) return
  last = now
  ctx ??= new AudioContext()
  // setting that up can take a slow device a while, which is no reason to miss the first tap
  const asked = performance.now(),
    rest = () => last === now && ctx.suspend()
  sound ??= bytes.then((b) => ctx.decodeAudioData(b))
  Promise.all([sound, ctx.resume()]).then(([buffer]) => {
    // a browser that kept it waiting for a later tap has that one to answer
    if (performance.now() - asked > 400) return rest()
    const s = ctx.createBufferSource()
    s.buffer = buffer
    s.onended = rest
    s.connect(ctx.destination)
    s.start()
  }, rest)
}
