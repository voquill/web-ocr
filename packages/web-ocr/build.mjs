// Builds @voquill/web-ocr from the sources of the `common` and `browser` packages.
//
// The two packages are copied into stage/ and compiled as one package, so the published
// package has no dependency on @gutenye/ocr-common or @gutenye/ocr-browser.
import { execFileSync } from 'node:child_process'
import { copyFile, cp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const stage = path.join(root, 'stage')
const build = path.join(root, 'build')
const bin = (name) => path.join(root, 'node_modules', '.bin', name)

// Specifiers that must not reach the published files
const FORBIDDEN = ['@gutenye/', '#common/', 'onnxruntime-common']

await rm(stage, { recursive: true, force: true })
await rm(build, { recursive: true, force: true })
await cp(path.join(root, '../common/src'), path.join(stage, 'common'), { recursive: true })
await cp(path.join(root, '../browser/src'), path.join(stage, 'browser'), { recursive: true })

// onnxruntime-web re-exports everything in onnxruntime-common, and it is the package the consumer installs
for (const file of await listFiles(stage)) {
  const source = await readFile(file, 'utf8')
  const replaced = source.replaceAll(/(['"])onnxruntime-common\1/g, '$1onnxruntime-web$1')
  if (replaced !== source) {
    await writeFile(file, replaced)
  }
}

execFileSync(bin('tsc'), ['--project', 'tsconfig.json'], { cwd: root, stdio: 'inherit' })
execFileSync(bin('tsc-alias'), ['--project', 'tsconfig.json'], { cwd: root, stdio: 'inherit' })

for (const file of await listFiles(build)) {
  if (file.endsWith('.map')) {
    continue
  }
  const output = await readFile(file, 'utf8')
  const found = FORBIDDEN.find((specifier) => output.includes(specifier))
  if (found) {
    throw new Error(`${path.relative(root, file)} still refers to ${found}`)
  }
}

await copyFile(path.join(root, '../../LICENSE'), path.join(root, 'LICENSE'))
await rm(stage, { recursive: true, force: true })

async function listFiles(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true })
  return entries.filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name))
}
