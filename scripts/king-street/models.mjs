/**
 * `node scripts/king-street/models.mjs`: the homepage scene's 3D models, sculpted in code (raccoon.mjs,
 * food.mjs, pigeon.mjs), baked into public/models/king-street.json. After a change, bump the `?v=` of
 * the models in app/components/home/king-street.tsx.
 */
import fs from 'node:fs'
import food from './food.mjs'
import pigeon from './pigeon.mjs'
import raccoon from './raccoon.mjs'
import { bake } from './sdf.mjs'

const models = {}
for (const [name, model] of Object.entries({ raccoon, ...food, pigeon })) models[name] = bake(model, name)
fs.writeFileSync(new URL('../../public/models/king-street.json', import.meta.url), JSON.stringify(models) + '\n')
