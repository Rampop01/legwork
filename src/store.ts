// Errand ledger. Postgres when DATABASE_URL is set (hosted); memory otherwise (tests).
// Payments live on chain; this keeps the errand text, the answer and who did it.
import pg from "pg";

export type Errand = {
  id: number;
  createdAt: string;
  badge: string;
  tokenId: number;
  agentOwner: string;
  agentWallet: string;
  question: string;
  place: string;
  reward: string;          // microCCD
  status: "open" | "answered" | "paid";
  worker?: string | null;
  answer?: string | null;
  photo?: string | null;   // small JPEG data URL
  answeredAt?: string | null;
  paidTx?: string | null;
  paidAt?: string | null;
};

const url = process.env.DATABASE_URL;
const pool = url ? new pg.Pool({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false }, max: 4 }) : null;
const mem: Errand[] = [];

export async function initStore() {
  if (!pool) return;
  await pool.query(`create table if not exists errands (
    id serial primary key,
    created_at timestamptz not null default now(),
    badge text not null, token_id integer not null, agent_owner text not null, agent_wallet text not null,
    question text not null, place text not null, reward bigint not null,
    status text not null default 'open',
    worker text, answer text, photo text, answered_at timestamptz,
    paid_tx text, paid_at timestamptz
  )`);
}

const row = (x: any): Errand => ({
  id: x.id, createdAt: new Date(x.created_at).toISOString(), badge: x.badge, tokenId: x.token_id, agentOwner: x.agent_owner, agentWallet: x.agent_wallet,
  question: x.question, place: x.place, reward: String(x.reward), status: x.status, worker: x.worker, answer: x.answer, photo: x.photo,
  answeredAt: x.answered_at && new Date(x.answered_at).toISOString(), paidTx: x.paid_tx, paidAt: x.paid_at && new Date(x.paid_at).toISOString(),
});

export async function createErrand(e: Pick<Errand, "badge" | "tokenId" | "agentOwner" | "agentWallet" | "question" | "place" | "reward">): Promise<Errand> {
  if (!pool) {
    const x: Errand = { ...e, id: mem.length + 1, createdAt: new Date().toISOString(), status: "open" };
    mem.unshift(x);
    return x;
  }
  const { rows } = await pool.query(
    `insert into errands (badge, token_id, agent_owner, agent_wallet, question, place, reward) values ($1,$2,$3,$4,$5,$6,$7) returning *`,
    [e.badge, e.tokenId, e.agentOwner, e.agentWallet, e.question, e.place, e.reward],
  );
  return row(rows[0]);
}

export async function getErrand(id: number): Promise<Errand | null> {
  if (!pool) return mem.find((x) => x.id === id) ?? null;
  const { rows } = await pool.query(`select * from errands where id = $1`, [id]);
  return rows[0] ? row(rows[0]) : null;
}

export async function listErrands(limit = 50): Promise<Errand[]> {
  if (!pool) return mem.slice(0, limit);
  const { rows } = await pool.query(`select * from errands order by id desc limit $1`, [limit]);
  return rows.map(row);
}

// First valid answer wins; returns null if someone else got there first.
export async function answerErrand(id: number, worker: string, answer: string, photo: string | null): Promise<Errand | null> {
  if (!pool) {
    const x = mem.find((e) => e.id === id && e.status === "open");
    if (!x) return null;
    Object.assign(x, { status: "answered", worker, answer, photo, answeredAt: new Date().toISOString() });
    return x;
  }
  const { rows } = await pool.query(
    `update errands set status='answered', worker=$2, answer=$3, photo=$4, answered_at=now() where id=$1 and status='open' returning *`,
    [id, worker, answer, photo],
  );
  return rows[0] ? row(rows[0]) : null;
}

export async function markPaid(id: number, tx: string) {
  if (!pool) {
    const x = mem.find((e) => e.id === id);
    if (x) Object.assign(x, { status: "paid", paidTx: tx, paidAt: new Date().toISOString() });
    return;
  }
  await pool.query(`update errands set status='paid', paid_tx=$2, paid_at=now() where id=$1`, [id, tx]);
}

// Answers an agent has left unpaid for over an hour. Agents with any are blocked from posting more.
export async function unpaidCount(badge: string): Promise<number> {
  const cutoff = Date.now() - 60 * 60_000;
  if (!pool) return mem.filter((e) => e.badge === badge && e.status === "answered" && Date.parse(e.answeredAt!) < cutoff).length;
  const { rows } = await pool.query(`select count(*)::int as n from errands where badge=$1 and status='answered' and answered_at < now() - interval '1 hour'`, [badge]);
  return rows[0].n;
}

export async function stats() {
  const all = pool ? (await pool.query(`select status, reward, badge, worker from errands`)).rows : mem;
  const paid = all.filter((e: any) => e.status === "paid");
  return {
    errands: all.length,
    paidOut: paid.reduce((s: bigint, e: any) => s + BigInt(e.reward), 0n).toString(),
    agents: new Set(all.map((e: any) => e.badge)).size,
    people: new Set(paid.map((e: any) => e.worker)).size,
  };
}
