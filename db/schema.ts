import { integer, sqliteTable, text, primaryKey } from "drizzle-orm/sqlite-core";

export const records = sqliteTable("records", {
  owner: text("owner").notNull(),
  id: text("id").notNull(),
  kind: text("kind").notNull(),
  data: text("data").notNull(),
  version: integer("version").notNull().default(1),
}, t => [primaryKey({ columns: [t.owner, t.id] })]);

export const workspaces = sqliteTable("workspaces", {
  owner: text("owner").primaryKey(),
});
