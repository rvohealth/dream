import { Kysely, sql } from 'kysely'
import DreamMigrationHelpers from '../../../../src/db/migration-helpers/DreamMigrationHelpers.js'
import db from '../../../../test-app/db/index.js'

describe('DreamMigrationHelpers.renameEnumValue', () => {
  let _db: Kysely<any>

  beforeEach(async () => {
    _db = db('default', 'primary')
    await _db.schema.createType('temp_enum').asEnum(['a', 'b']).execute()
  })

  afterEach(async () => {
    await _db.schema.dropType('temp_enum').execute()
  })

  it('renames the value in place, keeping its position in the enum', async () => {
    await DreamMigrationHelpers.renameEnumValue(_db, {
      enumName: 'temp_enum',
      from: 'a',
      to: 'z',
    })

    const response = await sql`SELECT unnest(enum_range(NULL::temp_enum))`.execute(_db)
    const allEnumValues = response.rows.map(row => (row as any).unnest)
    expect(allEnumValues).toEqual(['z', 'b'])
  })

  it('renames a value containing an apostrophe to another value containing an apostrophe', async () => {
    await DreamMigrationHelpers.addEnumValue(_db, { enumName: 'temp_enum', value: "o'brien" })

    await DreamMigrationHelpers.renameEnumValue(_db, {
      enumName: 'temp_enum',
      from: "o'brien",
      to: "o'neil",
    })

    const response = await sql`SELECT unnest(enum_range(NULL::temp_enum))`.execute(_db)
    const allEnumValues = response.rows.map(row => (row as any).unnest)
    expect(allEnumValues).toEqual(['a', 'b', "o'neil"])
  })

  it('renames a value containing a backslash to another value containing a backslash', async () => {
    await DreamMigrationHelpers.addEnumValue(_db, { enumName: 'temp_enum', value: 'ready\\tnow' })

    await DreamMigrationHelpers.renameEnumValue(_db, {
      enumName: 'temp_enum',
      from: 'ready\\tnow',
      to: 'done\\tnow',
    })

    const response = await sql`SELECT unnest(enum_range(NULL::temp_enum))`.execute(_db)
    const allEnumValues = response.rows.map(row => (row as any).unnest)
    expect(allEnumValues).toEqual(['a', 'b', 'done\\tnow'])
  })

  context('on a connection with standard_conforming_strings off', () => {
    it('writes a backslash in the new value as given', async () => {
      await _db.transaction().execute(async trx => {
        await sql`SET LOCAL standard_conforming_strings = off`.execute(trx)

        await DreamMigrationHelpers.renameEnumValue(trx, {
          enumName: 'temp_enum',
          from: 'a',
          to: 'ready\\tnow',
        })
      })

      const response = await sql`SELECT unnest(enum_range(NULL::temp_enum))`.execute(_db)
      const allEnumValues = response.rows.map(row => (row as any).unnest)
      expect(allEnumValues).toEqual(['ready\\tnow', 'b'])
    })

    it('renames the value whose label contains a backslash as given', async () => {
      await DreamMigrationHelpers.addEnumValue(_db, { enumName: 'temp_enum', value: 'ready\\tnow' })

      await _db.transaction().execute(async trx => {
        await sql`SET LOCAL standard_conforming_strings = off`.execute(trx)

        await DreamMigrationHelpers.renameEnumValue(trx, {
          enumName: 'temp_enum',
          from: 'ready\\tnow',
          to: 'done',
        })
      })

      const response = await sql`SELECT unnest(enum_range(NULL::temp_enum))`.execute(_db)
      const allEnumValues = response.rows.map(row => (row as any).unnest)
      expect(allEnumValues).toEqual(['a', 'b', 'done'])
    })
  })

  it('rejects with the Postgres error when the value to rename does not exist', async () => {
    await expect(
      DreamMigrationHelpers.renameEnumValue(_db, {
        enumName: 'temp_enum',
        from: 'c',
        to: 'd',
      })
    ).rejects.toThrow('"c" is not an existing enum label')
  })

  it('rejects with the Postgres error when the new value already exists', async () => {
    await expect(
      DreamMigrationHelpers.renameEnumValue(_db, {
        enumName: 'temp_enum',
        from: 'a',
        to: 'b',
      })
    ).rejects.toThrow('enum label "b" already exists')
  })

  context('with a column of the enum type', () => {
    beforeEach(async () => {
      await _db.schema
        .alterTable('pets')
        .addColumn('temporary_enum', sql`temp_enum`)
        .execute()
    })

    afterEach(async () => {
      await _db.schema.alterTable('pets').dropColumn('temporary_enum').execute()
    })

    it('a row that held the old value reads the new value', async () => {
      await _db
        .insertInto('pets')
        .values({
          temporary_enum: 'a',
          created_at: '2024-02-02',
        })
        .execute()

      await DreamMigrationHelpers.renameEnumValue(_db, {
        enumName: 'temp_enum',
        from: 'a',
        to: 'z',
      })

      const pet = await _db.selectFrom('pets').selectAll().executeTakeFirst()
      expect(pet!.temporaryEnum).toEqual('z')
    })

    context('within a migration transaction', () => {
      it('the renamed value can be used before commit, even after another value was added', async () => {
        await _db.transaction().execute(async trx => {
          await DreamMigrationHelpers.addEnumValue(trx, { enumName: 'temp_enum', value: 'c' })
          await DreamMigrationHelpers.renameEnumValue(trx, {
            enumName: 'temp_enum',
            from: 'a',
            to: 'z',
          })

          const castResponse = await sql`SELECT 'z'::temp_enum AS value`.execute(trx)
          expect((castResponse.rows[0] as any).value).toEqual('z')

          await trx
            .insertInto('pets')
            .values({
              temporary_enum: 'z',
              created_at: '2024-02-02',
            })
            .execute()
        })

        const pet = await _db.selectFrom('pets').selectAll().executeTakeFirst()
        expect(pet!.temporaryEnum).toEqual('z')
      })

      it('a value added in the same transaction is still unsafe to use after it is renamed', async () => {
        await expect(
          _db.transaction().execute(async trx => {
            await DreamMigrationHelpers.addEnumValue(trx, { enumName: 'temp_enum', value: 'c' })
            await DreamMigrationHelpers.renameEnumValue(trx, {
              enumName: 'temp_enum',
              from: 'c',
              to: 'd',
            })

            await sql`SELECT 'd'::temp_enum`.execute(trx)
          })
        ).rejects.toThrow('unsafe use of new value "d" of enum type temp_enum')
      })
    })
  })

  context('an enum named with a reserved word', () => {
    beforeEach(async () => {
      await _db.schema.createType('order').asEnum(['a']).execute()
    })

    afterEach(async () => {
      await _db.schema.dropType('order').execute()
    })

    it('renames the value', async () => {
      await DreamMigrationHelpers.renameEnumValue(_db, {
        enumName: 'order',
        from: 'a',
        to: 'b',
      })

      const response = await sql`SELECT unnest(enum_range(NULL::"order"))`.execute(_db)
      const allEnumValues = response.rows.map(row => (row as any).unnest)
      expect(allEnumValues).toEqual(['b'])
    })
  })

  context('an enum name with capital letters', () => {
    beforeEach(async () => {
      await _db.schema.createType('TempCamelEnum').asEnum(['a']).execute()
    })

    afterEach(async () => {
      await _db.schema.dropType('TempCamelEnum').execute()
    })

    it('renames the value in the snake_case type the schema builder created', async () => {
      await DreamMigrationHelpers.renameEnumValue(_db, {
        enumName: 'TempCamelEnum',
        from: 'a',
        to: 'b',
      })

      const response = await sql`SELECT unnest(enum_range(NULL::temp_camel_enum))`.execute(_db)
      const allEnumValues = response.rows.map(row => (row as any).unnest)
      expect(allEnumValues).toEqual(['b'])
    })
  })
})
