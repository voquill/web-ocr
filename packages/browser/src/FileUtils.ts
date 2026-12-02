import { FileUtilsBase } from '@gutenye/ocr-common'

export class FileUtils extends FileUtilsBase {
  static async read(url: string) {
    const res = await fetch(url)
    if (!res.ok) {
      throw new Error(`Failed to load ${url}: ${res.status} ${res.statusText}`)
    }
    return await res.text()
  }
}
