import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const files = {
  detection: 'ch_PP-OCRv4_det_infer.onnx',
  recognition: 'ch_PP-OCRv4_rec_infer.onnx',
  dictionary: 'ppocr_keys_v1.txt',
}

export const assetsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'assets')

export const detectionPath = path.join(assetsDir, files.detection)
export const recognitionPath = path.join(assetsDir, files.recognition)
export const dictionaryPath = path.join(assetsDir, files.dictionary)
