// Builds @voquill/web-ocr from the sources of the `common` and `browser` packages.
//
// The two packages are copied into stage/ and compiled as one package, so the published
// package has no dependency on @gutenye/ocr-common or @gutenye/ocr-browser.
import { execFileSync } from 'node:child_process'
import { copyFile, cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { withoutCodeGeneration } from './opencv.mjs'

const root = path.dirname(fileURLToPath(import.meta.url))
const stage = path.join(root, 'stage')
const build = path.join(root, 'build')
const bin = (name) => path.join(root, 'node_modules', '.bin', name)

// Specifiers that must not reach the published files
const FORBIDDEN = ['@gutenye/', '#common/', 'onnxruntime-common', '@techstark/']

const OPENCV_SPECIFIER = '@techstark/opencv-js'
const opencvPackage = path.join(root, 'node_modules', OPENCV_SPECIFIER)
const vendor = path.join(build, 'vendor')
const vendoredOpencv = path.join(vendor, 'opencv.cjs')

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

// OpenCV.js ships inside the package, rewritten so it runs without 'unsafe-eval' (see opencv.mjs).
// It stays CommonJS, which is what bundlers were already given by @techstark/opencv-js.
await mkdir(vendor, { recursive: true })
const opencvManifest = JSON.parse(await readFile(path.join(opencvPackage, 'package.json'), 'utf8'))
const opencvOrigin = { package: opencvManifest.name, version: opencvManifest.version, license: opencvManifest.license }
const opencv = await readFile(path.join(opencvPackage, 'dist', 'opencv.js'), 'utf8')
// Apache-2.0 asks that a changed file says it was changed
const banner = [
  `// OpenCV.js from ${opencvOrigin.package} ${opencvOrigin.version}, ${opencvOrigin.license} (opencv.LICENSE).`,
  '// Changed by Voquill: the four places that built a function from a string are closures now,',
  "// so the file runs without 'unsafe-eval'. The changes are in packages/web-ocr/opencv.mjs of",
  '// https://github.com/voquill/web-ocr.',
  '',
].join('\n')
await writeFile(vendoredOpencv, banner + withoutCodeGeneration(opencv))
await writeFile(path.join(vendor, 'opencv.json'), `${JSON.stringify(opencvOrigin, null, 2)}\n`)
await copyFile(path.join(opencvPackage, 'LICENSE'), path.join(vendor, 'opencv.LICENSE'))

for (const file of await listFiles(build)) {
  if (!file.endsWith('.js')) {
    continue
  }
  const source = await readFile(file, 'utf8')
  const relative = path.relative(path.dirname(file), vendoredOpencv).split(path.sep).join('/')
  const replaced = source.replaceAll(
    new RegExp(`(['"])${OPENCV_SPECIFIER}\\1`, 'g'),
    `$1${relative.startsWith('.') ? relative : `./${relative}`}$1`,
  )
  if (replaced !== source) {
    await writeFile(file, replaced)
  }
}

for (const file of await listFiles(build)) {
  if (file.endsWith('.map') || file.startsWith(vendor + path.sep)) {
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
