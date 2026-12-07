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
  // Classes. A class has one owner and may have co-teachers (class_teachers lists both, with their role).
  `CREATE TABLE IF NOT EXISTS classes (
     id TEXT PRIMARY KEY,
     owner_id INTEGER NOT NULL,
     name TEXT NOT NULL,
     level TEXT NOT NULL DEFAULT '',
     join_locked INTEGER NOT NULL DEFAULT 0,
     archived INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS class_teachers (
     class_id TEXT NOT NULL,
     teacher_id INTEGER NOT NULL,
     role TEXT NOT NULL,
     added_at INTEGER NOT NULL,
     PRIMARY KEY (class_id, teacher_id)
   )`,
  `CREATE INDEX IF NOT EXISTS class_teachers_teacher ON class_teachers(teacher_id)`,
  // Co-teacher invitations: only the SHA-256 of the invitation token, valid for 7 days.
  `CREATE TABLE IF NOT EXISTS invites (
     token_hash TEXT PRIMARY KEY,
     class_id TEXT NOT NULL,
     created_by INTEGER NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS invites_class ON invites(class_id)`,
  // Students: a display name only (no email, no password). Their personal link is worked out from the student's id
  // and link_version with the LINK_KEY secret, so it is never stored; "New link" adds 1 to link_version.
  `CREATE TABLE IF NOT EXISTS students (
     id TEXT PRIMARY KEY,
     class_id TEXT NOT NULL,
     name TEXT NOT NULL,
     link_version INTEGER NOT NULL DEFAULT 1,
     created_at INTEGER NOT NULL,
     joined_at INTEGER,
     last_seen_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS students_class ON students(class_id)`,
  // The phones and computers a student joined on: only the SHA-256 of each device's token.
  `CREATE TABLE IF NOT EXISTS devices (
     token_hash TEXT PRIMARY KEY,
     student_id TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     last_seen_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS devices_student ON devices(student_id)`,
  // One row per set a student checked (or exam paper handed in).
  `CREATE TABLE IF NOT EXISTS results (
     id INTEGER PRIMARY KEY,
     student_id TEXT NOT NULL,
     class_id TEXT NOT NULL,
     page TEXT NOT NULL,
     set_no INTEGER NOT NULL,
     part TEXT NOT NULL DEFAULT '',
     title TEXT NOT NULL DEFAULT '',
     score INTEGER NOT NULL,
     max INTEGER NOT NULL,
     mistakes TEXT NOT NULL DEFAULT '[]',
     seconds INTEGER,
     attempt INTEGER,
     revealed INTEGER NOT NULL DEFAULT 0,
     at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS results_class ON results(class_id, at)`,
  `CREATE INDEX IF NOT EXISTS results_student ON results(student_id, at)`,
  // Homework: for the whole class (student_id NULL) or one student. items = [{page, set, label}] (set 0: any set
  // on that page, e.g. an exam paper). answers: when students may see the answers ('now', 'after_due', 'never').
  `CREATE TABLE IF NOT EXISTS assignments (
     id TEXT PRIMARY KEY,
     class_id TEXT NOT NULL,
     student_id TEXT,
     title TEXT NOT NULL,
     note TEXT NOT NULL DEFAULT '',
     items TEXT NOT NULL,
     due_at INTEGER,
     answers TEXT NOT NULL DEFAULT 'now',
     created_by INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS assignments_class ON assignments(class_id, created_at)`,
  // Teachers' own sets (api/sets.js): items in the shapes quiz.js draws; image = a media id; youtube = a video id.
  `CREATE TABLE IF NOT EXISTS sets (
     id TEXT PRIMARY KEY,
     teacher_id INTEGER NOT NULL,
     title TEXT NOT NULL,
     level TEXT NOT NULL DEFAULT '',
     intro TEXT NOT NULL DEFAULT '',
     youtube TEXT NOT NULL DEFAULT '',
     image TEXT,
     items TEXT NOT NULL DEFAULT '[]',
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS sets_teacher ON sets(teacher_id, updated_at)`,
  // Images for teachers' sets, resized in the browser before upload (at most 450 KB each), kept as base64 text (sets.js).
  `CREATE TABLE IF NOT EXISTS media (
     id TEXT PRIMARY KEY,
     teacher_id INTEGER NOT NULL,
     type TEXT NOT NULL,
     b64 TEXT NOT NULL,
     size INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS media_teacher ON media(teacher_id)`,
  // Class codes (joining with a code and a PIN instead of a personal link). The code itself is worked out from the
  // class id and version with LINK_KEY; only its SHA-256 is kept, for finding the class.
  `CREATE TABLE IF NOT EXISTS class_codes (
     class_id TEXT PRIMARY KEY,
     code_hash TEXT NOT NULL UNIQUE,
     version INTEGER NOT NULL
   )`,
  // A student's PIN for joining with the class code: HMAC with LINK_KEY; 5 wrong PINs lock it for 15 minutes.
  `CREATE TABLE IF NOT EXISTS pins (
     student_id TEXT PRIMARY KEY,
     pin_hash TEXT NOT NULL,
     fails INTEGER NOT NULL DEFAULT 0,
     locked_until INTEGER NOT NULL DEFAULT 0
   )`,
  // Rate limits (class code guesses per network address): a count per key until reset_at.
  `CREATE TABLE IF NOT EXISTS limits (
     key TEXT PRIMARY KEY,
     count INTEGER NOT NULL,
     reset_at INTEGER NOT NULL
   )`,
  // Sign-ins, sign-outs and deletions: who (teacher id only), what, when.
  `CREATE TABLE IF NOT EXISTS audit_log (
     id INTEGER PRIMARY KEY,
     teacher_id INTEGER,
     action TEXT NOT NULL,
     at INTEGER NOT NULL
   )`,
  // The answers a student gave in a checked set, as quiz.js saw them (one value per box or option, in order), so the
  // teacher can open the set exactly as the student left it. One row per result; deleted with the result.
  `CREATE TABLE IF NOT EXISTS result_answers (
     result_id INTEGER PRIMARY KEY,
     answers TEXT NOT NULL
   )`,
  // Writing that a student sent to their teacher (api/writing.js): a writing page's task (page + task number from 1) or a
  // teacher's writing task (/custom/<id>, task 1). marks = {c, a, o, l}: Content, Communicative achievement,
  // Organisation and Language, 0–5 each, as in Cambridge's writing assessment. notes = comments on parts of the text,
  // [{s, e, t}] (start and end as character positions in text). Sending again before the teacher returns it replaces
  // the text; after that it is a new row (a rewrite), so the marked one stays as it was.
  `CREATE TABLE IF NOT EXISTS writings (
     id TEXT PRIMARY KEY,
     student_id TEXT NOT NULL,
     class_id TEXT NOT NULL,
     page TEXT NOT NULL,
     task INTEGER NOT NULL,
     title TEXT NOT NULL DEFAULT '',
     text TEXT NOT NULL,
     words INTEGER NOT NULL,
     sent_at INTEGER NOT NULL,
     marks TEXT,
     feedback TEXT NOT NULL DEFAULT '',
     notes TEXT NOT NULL DEFAULT '[]',
     marked_by INTEGER,
     returned_at INTEGER,
     seen_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS writings_class ON writings(class_id, sent_at)`,
  `CREATE INDEX IF NOT EXISTS writings_student ON writings(student_id, page, task)`,
  // A message from the teacher to the whole class, shown at the top of My class (one per class; empty = none).
  `CREATE TABLE IF NOT EXISTS class_notes (
     class_id TEXT PRIMARY KEY,
     text TEXT NOT NULL,
     by_name TEXT NOT NULL DEFAULT '',
     updated_at INTEGER NOT NULL
   )`,
  // Live quiz games (api/live.js): the questions as the class screen sent them (with the answers), the question now
  // open (q, -1 in the lobby), the phase (lobby, question, reveal, end) and when the question opened (started_ms, in ms).
  // Deleted two days after they were made, with their players and answers.
  `CREATE TABLE IF NOT EXISTS live_games (
     id TEXT PRIMARY KEY,
     class_id TEXT NOT NULL,
     teacher_id INTEGER NOT NULL,
     title TEXT NOT NULL,
     page TEXT NOT NULL DEFAULT '',
     set_no INTEGER NOT NULL DEFAULT 0,
     questions TEXT NOT NULL,
     q INTEGER NOT NULL DEFAULT -1,
     phase TEXT NOT NULL DEFAULT 'lobby',
     started_ms INTEGER NOT NULL DEFAULT 0,
     seconds INTEGER NOT NULL DEFAULT 20,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS live_games_class ON live_games(class_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS live_players (
     game_id TEXT NOT NULL,
     student_id TEXT NOT NULL,
     name TEXT NOT NULL,
     score INTEGER NOT NULL DEFAULT 0,
     streak INTEGER NOT NULL DEFAULT 0,
     joined_at INTEGER NOT NULL,
     PRIMARY KEY (game_id, student_id)
   )`,
  `CREATE TABLE IF NOT EXISTS live_answers (
     game_id TEXT NOT NULL,
     q INTEGER NOT NULL,
     student_id TEXT NOT NULL,
     answer TEXT NOT NULL,
     correct INTEGER NOT NULL,
     points INTEGER NOT NULL,
     ms INTEGER NOT NULL,
     at INTEGER NOT NULL,
     PRIMARY KEY (game_id, q, student_id)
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
