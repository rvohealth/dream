import * as fs from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
import DreamImporter from '../../../../src/dream-app/helpers/DreamImporter.js'

describe('DreamImporter', () => {
  let dir: string
  let filePaths: string[]

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dream-importer-spec-'))
    await fs.mkdir(path.join(dir, 'Nested'))

    filePaths = [
      path.join(dir, 'First.ts'),
      path.join(dir, 'Nested', 'Second.ts'),
      path.join(dir, 'Third.ts'),
    ]
    for (const filePath of filePaths) await fs.writeFile(filePath, '')
  })

  afterEach(async () => {
    await fs.rm(dir, { recursive: true })
  })

  /**
   * An import callback that takes a moment to settle and records the most
   * imports that were ever in progress at once.
   */
  function slowImportCb() {
    let importsInProgress = 0
    const recorded = { mostImportsInProgress: 0 }

    const importCb = async (filePath: string) => {
      importsInProgress++
      recorded.mostImportsInProgress = Math.max(recorded.mostImportsInProgress, importsInProgress)
      await new Promise(resolve => setTimeout(resolve, 5))
      importsInProgress--
      return `imported ${path.basename(filePath)}`
    }

    return { importCb, recorded }
  }

  describe('.importDreams', () => {
    it('pairs the path of each file in the directory with what the import callback resolves to', async () => {
      const { importCb } = slowImportCb()

      const imported = await DreamImporter.importDreams(dir, importCb)

      expect(imported).toEqual(
        expect.arrayContaining([
          [filePaths[0], 'imported First.ts'],
          [filePaths[1], 'imported Second.ts'],
          [filePaths[2], 'imported Third.ts'],
        ])
      )
      expect(imported).toHaveLength(3)
    })

    it('does not import a file until the import of the previous file has settled', async () => {
      const { importCb, recorded } = slowImportCb()

      await DreamImporter.importDreams(dir, importCb)

      expect(recorded.mostImportsInProgress).toEqual(1)
    })

    context('when the import of a file fails', () => {
      it('rejects with that failure and does not import the files after it', async () => {
        const importCb = vi.fn(async (filePath: string) => {
          await Promise.resolve()
          if (filePath === filePaths[0]) throw new Error('failed to import')
          return filePath
        })

        await expect(DreamImporter.importDreams(dir, importCb)).rejects.toThrow('failed to import')
        expect(importCb).toHaveBeenCalledTimes(1)
      })
    })
  })

  describe('.importSerializers', () => {
    it('pairs the path of each file in the directory with what the import callback resolves to', async () => {
      const { importCb } = slowImportCb()

      const imported = await DreamImporter.importSerializers(dir, importCb)

      expect(imported).toEqual(
        expect.arrayContaining([
          [filePaths[0], 'imported First.ts'],
          [filePaths[1], 'imported Second.ts'],
          [filePaths[2], 'imported Third.ts'],
        ])
      )
      expect(imported).toHaveLength(3)
    })

    it('does not import a file until the import of the previous file has settled', async () => {
      const { importCb, recorded } = slowImportCb()

      await DreamImporter.importSerializers(dir, importCb)

      expect(recorded.mostImportsInProgress).toEqual(1)
    })
  })
})
