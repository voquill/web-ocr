# @voquill/web-ocr-models

The model files [`@voquill/web-ocr`](https://www.npmjs.com/package/@voquill/web-ocr) needs, as static assets:

| File | What it is | Size |
| --- | --- | --- |
| `assets/ch_PP-OCRv4_det_infer.onnx` | PP-OCRv4 text detection model | 4.7 MB |
| `assets/ch_PP-OCRv4_rec_infer.onnx` | PP-OCRv4 text recognition model | 10.8 MB |
| `assets/ppocr_keys_v1.txt` | Character dictionary of the recognition model | 26 KB |

## Use

The browser fetches these files by URL, so your build has to copy or serve them. The package's entry point is for that build tooling (Node only):

```js
import { assetsDir, files } from '@voquill/web-ocr-models'

// assetsDir: absolute path of the assets directory
// files: { detection, recognition, dictionary } file names inside it
```

Then give the URLs you serve them at to `Ocr.create`:

```ts
const ocr = await Ocr.create({
  models: {
    detectionPath: '/models/ch_PP-OCRv4_det_infer.onnx',
    recognitionPath: '/models/ch_PP-OCRv4_rec_infer.onnx',
    dictionaryPath: '/models/ppocr_keys_v1.txt',
  },
})
```

## Where the files come from

The models and the dictionary are from [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) (Copyright PaddlePaddle Authors). The models were converted from the Paddle inference format to ONNX; the weights are otherwise unchanged. The files are byte-identical to the ones in `@gutenye/ocr-models` 1.4.2, and `fetch.mjs` checks each one against the sha256 in `packages/models/assets.json` before the package is packed.

## License

[Apache-2.0](./LICENSE), the license of PaddleOCR.
