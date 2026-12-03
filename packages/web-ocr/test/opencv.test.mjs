// The published opencv.cjs has to do what the unmodified opencv.js does, and has to do it where
// building code from a string is refused. Node's --disallow-code-generation-from-strings refuses
// what a Content-Security-Policy without 'unsafe-eval' refuses.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const exerciseScript = path.join(root, 'test', 'exercise-opencv.cjs')
const original = path.join(root, 'node_modules', '@techstark', 'opencv-js', 'dist', 'opencv.js')
const published = path.join(root, 'build', 'vendor', 'opencv.cjs')
const NO_CODE_GENERATION = '--disallow-code-generation-from-strings'

async function exercise(file, flags = []) {
  const { stdout } = await run(process.execPath, [...flags, exerciseScript, file], { maxBuffer: 16 * 1024 * 1024 })
  return JSON.parse(stdout)
}

test('the unmodified opencv.js does not load where code generation is refused', async () => {
  const { loadError } = await exercise(original, [NO_CODE_GENERATION])
  assert.equal(loadError?.name, 'EvalError')
})

test('the published opencv.cjs gives the same results as the unmodified file', async () => {
  const expected = await exercise(original)
  assert.equal(expected.loadError, undefined)
  assert.ok(expected.contours.length > 0, 'the test image has a contour')
  assert.ok(expected.errors.tooFewArguments, 'a wrong argument count is reported')

  assert.deepEqual(await exercise(published, [NO_CODE_GENERATION]), expected)
})
