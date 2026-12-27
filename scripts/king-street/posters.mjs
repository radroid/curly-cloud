/**
 * The homepage scene's still pictures: `bun scripts/king-street/posters.mjs` draws the first moment of
 * the live scene (app/components/home/king-street) in headless Chrome, in every look by day and by night,
 * into public/scene/. They show before the scene has loaded, with motion off, and where WebGL is missing.
 * Run it after a change to how the street looks, then bump the `?v=` in lib/street.ts.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LOOKS } from '../../lib/street'

const ROOT = join(import.meta.dir, '../..')
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const NAMES = LOOKS.flatMap((look) => [`${look}-day`, `${look}-night`])

const built = await Bun.build({ entrypoints: [join(ROOT, 'app/components/home/king-street/mount.js')], format: 'esm', target: 'browser' })
if (!built.success) throw new AggregateError(built.logs, 'The scene did not build')

const page = `<!doctype html><canvas style="display:block;width:450px;height:300px"></canvas><script type="module">
import { mountKingStreet } from '/mount.js'
// The same pigeons every time.
let s = 7
Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
const canvas = document.querySelector('canvas')
const models = await (await fetch('/models.json')).json()
// \`still\` holds the first moment until a tap.
const [look, time] = location.hash.slice(1).split('-')
const stage = mountKingStreet(canvas, models, { still: true, dark: time === 'night', look })
stage.night(time === 'night')
const blob = await new Promise((done) => canvas.toBlob(done, 'image/webp', 0.6))
await fetch('/save' + location.hash.replace('#', '/'), { method: 'POST', body: blob })
</script>`

const saved = new Map(NAMES.map((name) => [name, Promise.withResolvers()]))
const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const { pathname } = new URL(req.url)
    if (pathname === '/') return new Response(page, { headers: { 'content-type': 'text/html' } })
    if (pathname === '/mount.js') return new Response(built.outputs[0], { headers: { 'content-type': 'text/javascript' } })
    if (pathname === '/models.json') return new Response(Bun.file(join(ROOT, 'public/models/king-street.json')))
    const picture = saved.get(pathname.replace('/save/', ''))
    if (!picture) return new Response(null, { status: 404 })
    const file = join(ROOT, `public/scene/king-street-${pathname.replace('/save/', '')}.webp`)
    console.log(file, await Bun.write(file, await req.arrayBuffer()), 'bytes')
    picture.resolve()
    return new Response()
  },
})

for (const name of NAMES) {
  const profile = mkdtempSync(join(tmpdir(), 'king-street-'))
  const chrome = Bun.spawn(
    [
      CHROME,
      '--headless=new',
      '--use-angle=metal',
      '--enable-gpu',
      '--force-device-scale-factor=2',
      '--no-first-run',
      `--user-data-dir=${profile}`,
      '--remote-debugging-port=0',
      `http://localhost:${server.port}/#${name}`,
    ],
    { stdout: 'ignore', stderr: 'ignore' },
  )
  const late = setTimeout(() => {
    console.error(`${name}: no picture after 60 s`)
    process.exit(1)
  }, 60_000)
  await saved.get(name)?.promise
  clearTimeout(late)
  chrome.kill()
  await chrome.exited
  rmSync(profile, { recursive: true, force: true })
}
server.stop(true)
