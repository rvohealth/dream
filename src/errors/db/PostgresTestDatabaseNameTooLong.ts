export default class PostgresTestDatabaseNameTooLong extends Error {
  constructor(
    private connectionName: string,
    private databaseName: string,
    private poolSize: number,
    private maxBytes: number
  ) {
    super()
  }

  public override get message() {
    const longestSuffix = `_${this.poolSize}`

    return `
The test database name "${this.databaseName}", configured for the
"${this.connectionName}" connection, is ${Buffer.byteLength(this.databaseName)} bytes long, which is too long.

Postgres keeps only the first ${this.maxBytes} bytes of a database name. Dream also creates
copies of the test database for parallel spec workers, named with the suffixes
_2 to ${longestSuffix}, and Postgres would shorten some of those names, or the configured
name itself, until two of them were the same database.

Shorten the database name to ${this.maxBytes - longestSuffix.length} bytes or fewer.`
  }
}
