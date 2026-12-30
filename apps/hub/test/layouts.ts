import { MIGRATIONS, type Migration } from '../src/adapters/store/migrations';

/** What a later version of the hub could do with the layout of the store. */
const NEXT = {
  /** An older hub goes on with it. */
  adds: {
    onlyAdds: true,
    sql: `CREATE TABLE trial (text TEXT NOT NULL) STRICT;
          ALTER TABLE audit ADD COLUMN trial TEXT NOT NULL DEFAULT 'none';`,
  },
  more: {
    onlyAdds: true,
    sql: `CREATE TABLE more (text TEXT) STRICT;`,
  },
  /** An older hub does not find something that it needs. */
  removes: {
    onlyAdds: false,
    sql: `DROP INDEX audit_at;`,
  },
  /** The hub itself does not fit it any more: a mistake. */
  breaks: {
    onlyAdds: false,
    sql: `ALTER TABLE audit RENAME COLUMN place TO somewhere;`,
  },
  /** Fails in its middle. */
  fails: {
    onlyAdds: true,
    sql: `CREATE TABLE half (text TEXT) STRICT;
          ALTER TABLE audit ADD COLUMN half TEXT;
          INSERT INTO nowhere VALUES (1);`,
  },
} satisfies Record<string, Migration>;

export type Next = keyof typeof NEXT;

/** The layouts of a version that comes after this one. */
export const layoutsWith = (...next: Next[]): Migration[] => [
  ...MIGRATIONS,
  ...next.map((name) => NEXT[name]),
];
