/* The teacher area's database (Cloudflare D1, binding DB). The tables are created the first time the Worker needs them
   (CREATE TABLE IF NOT EXISTS), so there is nothing to set up by hand. New tables are added at the end of SCHEMA as
   the teacher area grows; an existing table is never changed here (that will need a numbered change of its own). */

export const SCHEMA = [
  // One row per teacher. google_sub is Google's permanent ID for the account (the email can change).
  `CREATE TABLE IF NOT EXISTS teachers (
     id INTEGER PRIMARY KEY,
     google_sub TEXT NOT NULL UNIQUE,
     email TEXT NOT NULL,
     name TEXT NOT NULL,
     plan TEXT NOT NULL DEFAULT 'free',
     created_at INTEGER NOT NULL,
     last_login_at INTEGER
   )`,
  // One row per signed-in browser. Only the SHA-256 of the session token is kept: the token itself is in the
  // teacher's cookie and nowhere else.
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY,
     teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
     created_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS sessions_teacher ON sessions(teacher_id)`,
  `CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires_at)`,
  // Sign-ins, sign-outs and deletions: who (teacher id only), what, when.
  `CREATE TABLE IF NOT EXISTS audit_log (
     id INTEGER PRIMARY KEY,
     teacher_id INTEGER,
     action TEXT NOT NULL,
     at INTEGER NOT NULL
   )`,
];

let ready = null;   // once per running copy of the Worker (the tests start a new database: resetSchema)

export function ensureSchema(env) {
  if (!ready) {
    ready = env.DB.batch(SCHEMA.map((sql) => env.DB.prepare(sql))).catch((err) => { ready = null; throw err; });
  }
  return ready;
}
export function resetSchema() { ready = null; }

export async function audit(env, teacherId, action) {
  await env.DB.prepare("INSERT INTO audit_log (teacher_id, action, at) VALUES (?, ?, ?)")
    .bind(teacherId, action, Math.floor(Date.now() / 1000)).run();
}
