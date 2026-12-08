// Receipt ledger. Postgres when DATABASE_URL is set (the hosted deployment); memory otherwise (tests).
// The payments themselves are on chain; this table adds which page and which badge each one was for.
import pg from "pg";
import type { Receipt } from "./tollhouse.ts";

const url = process.env.DATABASE_URL;
const pool = url ? new pg.Pool({ connectionString: url, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false }, max: 4 }) : null;
const memory: Receipt[] = [];

export async function initStore() {
  if (!pool) return;
  await pool.query(`create table if not exists receipts (
    tx text primary key,
    at timestamptz not null,
    path text not null,
    badge text not null,
    token_id integer not null,
    owner text not null,
    payer text not null,
    amount bigint not null,
    explorer text not null
  )`);
}

export async function saveReceipt(r: Receipt) {
  if (!pool) { memory.unshift(r); return; }
  await pool.query(
    `insert into receipts (tx, at, path, badge, token_id, owner, payer, amount, explorer) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict do nothing`,
    [r.tx, r.at, r.path, r.badge, r.tokenId, r.owner, r.payer, r.amount, r.explorer],
  );
}

export async function listReceipts(limit = 100): Promise<Receipt[]> {
  if (!pool) return memory.slice(0, limit);
  const { rows } = await pool.query(`select * from receipts order by at desc limit $1`, [limit]);
  return rows.map((x) => ({ tx: x.tx, at: new Date(x.at).toISOString(), path: x.path, badge: x.badge, tokenId: x.token_id, owner: x.owner, payer: x.payer, amount: String(x.amount), explorer: x.explorer }));
}

export async function totals() {
  if (!pool) {
    const agents = new Set(memory.map((r) => r.badge));
    return { pages: memory.length, earned: memory.reduce((s, r) => s + BigInt(r.amount), 0n).toString(), agents: agents.size };
  }
  const { rows } = await pool.query(`select count(*)::int as pages, coalesce(sum(amount),0)::text as earned, count(distinct badge)::int as agents from receipts`);
  return rows[0] as { pages: number; earned: string; agents: number };
}
