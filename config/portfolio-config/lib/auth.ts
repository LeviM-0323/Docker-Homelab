import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { createPool, type Pool, type RowDataPacket } from "mysql2/promise";

const sessionLifetimeSeconds = 60 * 60 * 24;
const dummyPasswordHash = bcrypt.hash("invalid-login-password", 10);
const sessionTable = `
  CREATE TABLE IF NOT EXISTS portfolio_sessions (
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    INDEX portfolio_sessions_expires_at (expires_at)
  )
`;

interface UserRow extends RowDataPacket {
  id: number;
  username: string;
  email: string;
  password: string;
}

interface SessionUserRow extends RowDataPacket {
  id: number;
  username: string;
  email: string;
}

interface AccountRow extends RowDataPacket {
  id: number;
  username: string;
  email: string;
}

export interface Account {
  id: number;
  username: string;
  email: string;
}

let pool: Pool | undefined;
let sessionTableReady: Promise<void> | undefined;

function database() {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is required for account access.");
    }

    pool = createPool({
      uri: url,
      connectionLimit: 5,
      waitForConnections: true,
      queueLimit: 10,
    });
  }

  return pool;
}

async function ensureSessionTable() {
  sessionTableReady ??= database()
    .execute(sessionTable)
    .then(() => undefined)
    .catch((error: unknown) => {
      sessionTableReady = undefined;
      throw error;
    });
  await sessionTableReady;
}

function sessionHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function accountFromRow(row: UserRow | SessionUserRow): Account {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
  };
}

export function sessionCookieName() {
  return process.env.NODE_ENV === "production"
    ? "__Host-levi_session"
    : "levi_session";
}

export async function signIn(identifier: string, password: string) {
  const [rows] = await database().execute<UserRow[]>(
    `SELECT id, username, email, password
       FROM users
      WHERE username = ? OR email = ?
      LIMIT 1`,
    [identifier, identifier],
  );
  const user = rows[0];
  const matches = user
    ? await bcrypt.compare(password, user.password)
    : await bcrypt.compare(password, await dummyPasswordHash);

  if (!user || !matches) {
    return null;
  }

  return accountFromRow(user);
}

export async function createSession(userId: number) {
  await ensureSessionTable();
  const token = randomBytes(32).toString("base64url");
  await database().execute(
    "DELETE FROM portfolio_sessions WHERE expires_at <= UTC_TIMESTAMP(6)",
  );
  await database().execute(
    `INSERT INTO portfolio_sessions (token_hash, user_id, expires_at)
     VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(6), INTERVAL ? SECOND))`,
    [sessionHash(token), userId, sessionLifetimeSeconds],
  );
  return token;
}

export async function deleteSession(token: string | undefined) {
  if (!token) {
    return;
  }
  await ensureSessionTable();
  await database().execute(
    "DELETE FROM portfolio_sessions WHERE token_hash = ?",
    [sessionHash(token)],
  );
}

export async function accountFromSession(token: string | undefined) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return null;
  }

  await ensureSessionTable();
  const [rows] = await database().execute<SessionUserRow[]>(
    `SELECT users.id, users.username, users.email
       FROM portfolio_sessions
       JOIN users ON users.id = portfolio_sessions.user_id
      WHERE portfolio_sessions.token_hash = ?
        AND portfolio_sessions.expires_at > UTC_TIMESTAMP(6)
      LIMIT 1`,
    [sessionHash(token)],
  );
  return rows[0] ? accountFromRow(rows[0]) : null;
}

export function isAdmin(account: Account) {
  return account.username.toLowerCase() === "admin";
}

export async function accountById(id: number) {
  const [rows] = await database().execute<AccountRow[]>(
    "SELECT id, username, email FROM users WHERE id = ? LIMIT 1",
    [id],
  );
  return rows[0] ? accountFromRow(rows[0]) : null;
}

export async function listAccounts() {
  const [rows] = await database().execute<AccountRow[]>(
    "SELECT id, username, email FROM users ORDER BY id",
  );
  return rows.map(accountFromRow);
}

export async function updateAccount(
  id: number,
  details: { email: string },
) {
  await database().execute(
    "UPDATE users SET email = ? WHERE id = ?",
    [details.email, id],
  );
  return accountById(id);
}

export async function deleteAccount(
  adminId: number,
  accountId: number,
  password: string,
) {
  const [rows] = await database().execute<UserRow[]>(
    "SELECT password FROM users WHERE id = ? LIMIT 1",
    [adminId],
  );
  if (!rows[0] || !(await bcrypt.compare(password, rows[0].password))) {
    return false;
  }

  await database().execute("DELETE FROM portfolio_sessions WHERE user_id = ?", [accountId]);
  await database().execute("DELETE FROM users WHERE id = ?", [accountId]);
  return true;
}

export function sessionCookie(token: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${sessionCookieName()}=${token}; Max-Age=${sessionLifetimeSeconds}; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

export function clearedSessionCookie() {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${sessionCookieName()}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

export function accountToken(request: Request) {
  const prefix = `${sessionCookieName()}=`;
  return (request.headers.get("cookie") ?? "")
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(prefix))
    ?.slice(prefix.length);
}
