# @voquill/web-ocr

Text detection and recognition (OCR) in the browser. It runs [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) models on [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/), so images never leave the page.

This is Voquill's fork of [`@gutenye/ocr-browser`](https://github.com/gutenye/ocr), published from [voquill/web-ocr](https://github.com/voquill/web-ocr). It is one package (the upstream `browser` and `common` packages compiled together) and it is browser only.

## Install

```bash
npm install @voquill/web-ocr onnxruntime-web
```

`onnxruntime-web` is a peer dependency, so your project chooses its version.

The models are not part of this package. [`@voquill/web-ocr-models`](https://www.npmjs.com/package/@voquill/web-ocr-models) ships the PP-OCRv4 detection and recognition models and the dictionary; serve those three files from your own origin.

## Use

```ts
import Ocr from '@voquill/web-ocr'

const ocr = await Ocr.create({
  models: {
    detectionPath: '/models/ch_PP-OCRv4_det_infer.onnx',
    recognitionPath: '/models/ch_PP-OCRv4_rec_infer.onnx',
    dictionaryPath: '/models/ppocr_keys_v1.txt',
  },
  maxImageSize: 1600,
})

const result = await ocr.detect(imageUrl)
// or raw RGBA pixels: ocr.detect({ data, width, height })

for (const line of result.texts) {
  console.log(line.mean, line.text, line.box)
}
```

`detect` returns `{ texts, resizedImageWidth, resizedImageHeight }`. Each entry in `texts` has the `text`, its confidence `mean` (0 to 1) and its `box`, four `[x, y]` points in the coordinates of the resized image.

ONNX Runtime Web loads its own `.wasm` files at run time. Point `ort.env.wasm.wasmPaths` at wherever your build serves them.

## Options

| Option | Default | Meaning |
| --- | --- | --- |
| `models` | required | URLs of the detection model, the recognition model and the dictionary |
| `maxImageSize` | no limit | Longest side, in pixels, the detection runs at. Larger images are scaled down first. Set it when the images are not yours: memory and time grow with the pixel count. |
| `detectionThreshold` | `0.3` | Probability above which a pixel counts as text. A lower value grows the text regions, so neighbouring words merge into one line more often. |
| `unclipRatio` | `1.5` | How far each detected box is grown before the line is cropped |
| `recognitionThreshold` | `0.5` | Lines with a lower confidence are dropped |
| `onnxOptions` | `{}` | Passed to `InferenceSession.create` |
| `isDebug` | `false` | Appends the intermediate images to `document.body` |

## What differs from @gutenye/ocr-browser 1.4.9

- The OpenCV matrices made for each call are freed. Before, every `detect` call leaked WASM memory.
- `maxImageSize` is new.
- A dictionary URL that does not answer 2xx makes `Ocr.create` reject, instead of the error page being used as the dictionary.
- `detectionThreshold`, `unclipRatio` and `recognitionThreshold` are options (upstream added them after 1.4.9). The default detection threshold is `0.3`; 1.4.9 used a fixed `0.03`. Pass `detectionThreshold: 0.03` to get the same output as 1.4.9.
- `onnxruntime-web` is a peer dependency, and nothing is imported from `onnxruntime-common` directly.

## Only pass images and URLs you trust

`detect(string)` loads whatever URL it is given, and `Ocr.create` fetches the model and dictionary URLs as they are. Nothing checks the integrity of a model at load time, so host the models on your own origin.

## License

[MIT](./LICENSE). The models are separate and stay under PaddleOCR's Apache-2.0 license.
