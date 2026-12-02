// Downloads the model assets this package ships into assets/, and checks each one
// against the sha256 in ../models/assets.json. Nothing is published unless every file matches.
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { files } from './index.js'

const root = path.dirname(fileURLToPath(import.meta.url))
const assetsDir = path.join(root, 'assets')
const manifest = JSON.parse(await readFile(path.join(root, '../models/assets.json'), 'utf8'))

// Tried in order. The checksum decides whether a download is accepted, not where it came from.
const baseUrls = [
  process.env.GUTEN_OCR_MODELS_BASE_URL,
  manifest.baseUrl,
  'https://cdn.jsdelivr.net/npm/@gutenye/ocr-models@1.4.2/assets',
].filter(Boolean)

await mkdir(assetsDir, { recursive: true })

for (const name of Object.values(files)) {
  const asset = manifest.assets.find((v) => v.name === name)
  if (!asset) {
    throw new Error(`${name} is not listed in packages/models/assets.json`)
  }
  const target = path.join(assetsDir, name)
  if ((await sha256(target)) === asset.sha256) {
    console.log(`ok       ${name}`)
    continue
  }
  const failures = []
  for (const baseUrl of baseUrls) {
    const failure = await download(`${baseUrl}/${name}`, target, asset.sha256)
    if (!failure) {
      break
    }
    failures.push(failure)
  }
  if (failures.length === baseUrls.length) {
    throw new Error(`Could not fetch ${name}:\n  ${failures.join('\n  ')}`)
  }
  console.log(`ok       ${name}`)
}

// Returns undefined on success, or the reason the download was rejected
async function download(url, target, expected) {
  console.log(`fetching ${url}`)
  const response = await fetch(url)
  if (!response.ok) {
    return `${url}: ${response.status} ${response.statusText}`
  }
  const temp = `${target}.download`
  await writeFile(temp, new Uint8Array(await response.arrayBuffer()))
  const actual = await sha256(temp)
  if (actual !== expected) {
    await rm(temp, { force: true })
    return `${url}: checksum mismatch, expected ${expected}, got ${actual}`
  }
  await rename(temp, target)
}

async function sha256(file) {
  try {
    return createHash('sha256')
      .update(await readFile(file))
      .digest('hex')
  } catch {
    return undefined
  }
}
