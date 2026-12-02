/** File names of the assets inside `assetsDir`. */
export declare const files: {
  detection: 'ch_PP-OCRv4_det_infer.onnx'
  recognition: 'ch_PP-OCRv4_rec_infer.onnx'
  dictionary: 'ppocr_keys_v1.txt'
}

/** Absolute path of the directory that holds the assets. Node only, for build tooling that copies or serves them. */
export declare const assetsDir: string

export declare const detectionPath: string
export declare const recognitionPath: string
export declare const dictionaryPath: string
