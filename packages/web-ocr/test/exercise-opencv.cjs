// Loads the opencv.js named on the command line, runs the calls @voquill/web-ocr makes on it
// and prints what they return as JSON, or `loadError` when the file does not load.
// opencv.test.mjs compares the output of the published file with the output of the unmodified one.
const path = require('node:path')

let cv
try {
  cv = require(path.resolve(process.argv[2]))
} catch (error) {
  process.stdout.write(JSON.stringify({ loadError: { name: error.name, message: error.message } }))
  process.exit(0)
}

function whenReady() {
  if (cv.Mat) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    cv.onRuntimeInitialized = resolve
  })
}

function messageOf(run) {
  try {
    run()
    return null
  } catch (error) {
    return { name: error.name, message: error.message }
  }
}

// embind ends this message with the source text of every overload, which is the one thing the
// rewrite changes on purpose
function withoutOverloadSources(error) {
  return error && { ...error, message: error.message.split(' - expects one of ')[0] }
}

// A black image with one white bar on it, tilted so that the box around it is not axis-aligned
function barImage(width, height) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const along = (x - 20) * 0.94 + (y - 30) * 0.34
      const across = -(x - 20) * 0.34 + (y - 30) * 0.94
      const lit = along >= 0 && along <= 90 && across >= 0 && across <= 18
      const at = (y * width + x) * 4
      data[at] = data[at + 1] = data[at + 2] = lit ? 255 : 0
      data[at + 3] = 255
    }
  }
  return { data, width, height }
}

function exercise() {
  const out = {}
  const image = barImage(160, 120)

  const src = cv.matFromImageData(image)
  out.source = { rows: src.rows, cols: src.cols, type: src.type(), channels: src.channels() }

  const gray = cv.matFromImageData(image)
  cv.cvtColor(gray, gray, cv.COLOR_RGBA2GRAY, 0)
  out.gray = { type: gray.type(), sum: gray.data.reduce((sum, value) => sum + value, 0) }

  const contours = new cv.MatVector()
  const hierarchy = new cv.Mat()
  cv.findContours(gray, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE)
  out.contours = []
  for (let i = 0; i < contours.size(); i++) {
    const contour = contours.get(i)
    const box = cv.minAreaRect(contour)
    out.contours.push({ points: contour.rows, center: box.center, size: box.size, angle: box.angle })
    contour.delete()
  }

  const clipBox = [10, 10, 120, 12, 118, 40, 8, 38]
  const boxMap = cv.matFromArray(clipBox.length / 2, 1, cv.CV_32SC2, clipBox)
  const mini = cv.minAreaRect(boxMap)
  out.boxMap = { center: mini.center, size: mini.size, angle: mini.angle }
  boxMap.delete()

  const srcTri = cv.matFromArray(4, 1, cv.CV_32FC2, [22, 32, 104, 62, 98, 78, 16, 48])
  const dstTri = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, 90, 0, 90, 18, 0, 18])
  const transform = cv.getPerspectiveTransform(srcTri, dstTri)
  out.transform = Array.from(transform.data64F)

  const cropped = new cv.Mat()
  cv.warpPerspective(src, cropped, transform, new cv.Size(90, 18), cv.INTER_CUBIC, cv.BORDER_REPLICATE, new cv.Scalar())
  out.cropped = {
    matSize: Array.from(cropped.matSize),
    rows: cropped.rows,
    cols: cropped.cols,
    sum: cropped.data.slice().reduce((sum, value) => sum + value, 0),
  }

  const rotated = new cv.Mat()
  const rotation = cv.getRotationMatrix2D(new cv.Point(cropped.cols / 2, cropped.cols / 2), 90, 1)
  cv.warpAffine(
    cropped,
    rotated,
    rotation,
    new cv.Size(cropped.rows, cropped.cols),
    cv.INTER_CUBIC,
    cv.BORDER_REPLICATE,
    new cv.Scalar(),
  )
  out.rotated = {
    rows: rotated.rows,
    cols: rotated.cols,
    sum: rotated.data.slice().reduce((sum, value) => sum + value, 0),
  }

  out.errors = {
    tooFewArguments: withoutOverloadSources(messageOf(() => cv.cvtColor(src))),
    wrongArgumentType: messageOf(() => cv.minAreaRect('not a matrix')),
    calledWithoutNew: messageOf(() => cv.Mat()),
    usedAfterDelete: messageOf(() => {
      const mat = new cv.Mat()
      mat.delete()
      mat.type()
    }),
  }
  out.names = {
    class: cv.Mat.name,
    function: cv.cvtColor.name,
    error: cv.BindingError.name,
    errorIsError: new cv.BindingError('x') instanceof Error,
  }

  for (const mat of [src, gray, contours, hierarchy, srcTri, dstTri, transform, cropped, rotated, rotation]) {
    mat.delete()
  }
  return out
}

whenReady().then(() => {
  process.stdout.write(JSON.stringify(exercise()))
})
