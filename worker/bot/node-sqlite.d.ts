// The bit of Node's built-in SQLite that bot.test.ts uses as a stand-in for Durable Object
// storage. The Worker types don't include Node's, so it's declared here.
declare module "node:sqlite" {
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): { all(...params: (string | number | null)[]): Record<string, unknown>[] };
  }
}
