import type { DB as DBType, Table } from "./types";
export type DB = DBType;
export type Op = { t: "upsert"; table: Table; row: Record<string, unknown> } | { t: "delete"; table: Table; id: string };
export type Mode = "demo" | "cloud" | null;
