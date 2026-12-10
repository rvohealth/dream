import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import Dream from '../../Dream.js'
import { DreamModelSerializerType, SimpleObjectSerializerType } from '../../types/serializer.js'

export default class DreamImporter {
  public static async ls(dir: string): Promise<string[]> {
    try {
      const dirents = await fs.readdir(dir, { withFileTypes: true })
      const files = await Promise.all(
        // eslint-disable-next-line @typescript-eslint/await-thenable
        dirents
          .map(dirent => {
            const res = path.resolve(dir, dirent.name)
            return dirent.isDirectory()
              ? this.ls(res)
              : ['.js', '.ts'].includes(path.extname(res))
                ? res
                : null
          })
          .filter(ent => ent !== null)
      )
      return Array.prototype.concat(...files)
    } catch (err) {
      if ((err as any).code === 'ENOENT') return []
      throw err
    }
  }

  public static async importDreams(
    pathToModels: string,
    importCb: (path: string) => Promise<any>
  ): Promise<[string, typeof Dream][]> {
    const modelPaths = await DreamImporter.ls(pathToModels)
    return await DreamImporter.importInSequence<typeof Dream>(modelPaths, importCb)
  }

  public static async importSerializers(
    pathToSerializers: string,
    importCb: (path: string) => Promise<any>
  ): Promise<[string, Record<string, DreamModelSerializerType | SimpleObjectSerializerType>][]> {
    const serializerPaths = await DreamImporter.ls(pathToSerializers)
    return await DreamImporter.importInSequence<
      Record<string, DreamModelSerializerType | SimpleObjectSerializerType>
    >(serializerPaths, importCb)
  }

  /**
   * Imports one file at a time, and pairs each path with what its import
   * resolved to.
   *
   * The files are not imported all at once because of Vitest. Its module runner
   * evaluates a file twice when the file is fetched for the first time by its
   * absolute path, as an import callback fetches it, while a static import in
   * another file is fetching it too. The app then holds two copies of the class
   * the file exports: the one registered here, and the one every static import
   * receives. The children of an STI base model then extend a copy of it that
   * has no associations. Waiting for each import to settle before the next
   * begins keeps the two fetches from overlapping.
   */
  private static async importInSequence<Imported>(
    paths: string[],
    importCb: (path: string) => Promise<any>
  ): Promise<[string, Imported][]> {
    const imported: [string, Imported][] = []
    for (const filePath of paths) imported.push([filePath, (await importCb(filePath)) as Imported])
    return imported
  }
}
