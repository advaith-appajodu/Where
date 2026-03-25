import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

let dbInstance: Database.Database | null = null;

function getAuthDbPath(): string {
  const raw = process.env.AUTH_DB_PATH;
  if (raw && raw.length > 0) return raw;
  return join(process.cwd(), "data", "auth.sqlite");
}

export function getAuthDb(): Database.Database {
  if (dbInstance) return dbInstance;
  const path = getAuthDbPath();
  mkdirSync(dirname(path), { recursive: true });
  dbInstance = new Database(path);
  dbInstance.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE TABLE IF NOT EXISTS friend_requests (
      from_user_id INTEGER NOT NULL,
      to_user_id INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'accepted', 'rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (from_user_id, to_user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_friend_to_status ON friend_requests(to_user_id, status);
    CREATE INDEX IF NOT EXISTS idx_friend_from_status ON friend_requests(from_user_id, status);
  `);
  return dbInstance;
}

interface UserRow {
  id: number;
  email: string;
  username: string;
  password_hash: string;
}

interface PublicUserRow {
  id: number;
  email: string;
  username: string;
}

export function findUserByIdentifier(identifier: string): UserRow | undefined {
  const db = getAuthDb();
  const lower = identifier.toLowerCase();
  return db
    .prepare<[string, string], UserRow>(
      `SELECT id, email, username, password_hash FROM users WHERE lower(email) = ? OR lower(username) = ? LIMIT 1`
    )
    .get(lower, lower);
}

export function insertUser(row: { email: string; username: string; passwordHash: string }): number {
  const db = getAuthDb();
  const info = db
    .prepare(`INSERT INTO users (email, username, password_hash) VALUES (@email, @username, @password_hash)`)
    .run({ email: row.email, username: row.username, password_hash: row.passwordHash });
  return Number(info.lastInsertRowid);
}

export function getUserById(id: number): PublicUserRow | undefined {
  const db = getAuthDb();
  return db.prepare<[number], PublicUserRow>(`SELECT id, email, username FROM users WHERE id = ?`).get(id);
}

export function findUserIdByUsername(username: string): number | undefined {
  const row = findUserByIdentifier(username.trim());
  return row?.id;
}

/** Accepted row exists in either direction. */
export function areFriends(a: number, b: number): boolean {
  if (a === b) return false;
  const db = getAuthDb();
  const row = db
    .prepare<[number, number, number, number], { x: number }>(
      `SELECT 1 AS x FROM friend_requests WHERE status = 'accepted' AND ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)) LIMIT 1`
    )
    .get(a, b, b, a);
  return row !== undefined;
}

export interface FriendListEntry {
  id: number;
  username: string;
}

export interface PendingIncoming {
  fromUserId: number;
  username: string;
}

export interface PendingOutgoing {
  toUserId: number;
  username: string;
}

export function listAcceptedFriends(userId: number): FriendListEntry[] {
  const db = getAuthDb();
  return db
    .prepare<[number, number, number], FriendListEntry>(
      `SELECT u.id, u.username
       FROM friend_requests fr
       INNER JOIN users u ON u.id = (CASE WHEN fr.from_user_id = ? THEN fr.to_user_id ELSE fr.from_user_id END)
       WHERE fr.status = 'accepted' AND (fr.from_user_id = ? OR fr.to_user_id = ?)
       ORDER BY u.username COLLATE NOCASE`
    )
    .all(userId, userId, userId);
}

export function listPendingIncoming(userId: number): PendingIncoming[] {
  const db = getAuthDb();
  return db
    .prepare<[number], PendingIncoming>(
      `SELECT fr.from_user_id AS fromUserId, u.username
       FROM friend_requests fr
       INNER JOIN users u ON u.id = fr.from_user_id
       WHERE fr.to_user_id = ? AND fr.status = 'pending'
       ORDER BY u.username COLLATE NOCASE`
    )
    .all(userId);
}

export function listPendingOutgoing(userId: number): PendingOutgoing[] {
  const db = getAuthDb();
  return db
    .prepare<[number], PendingOutgoing>(
      `SELECT fr.to_user_id AS toUserId, u.username
       FROM friend_requests fr
       INNER JOIN users u ON u.id = fr.to_user_id
       WHERE fr.from_user_id = ? AND fr.status = 'pending'
       ORDER BY u.username COLLATE NOCASE`
    )
    .all(userId);
}

export type FriendRequestResult = { ok: true } | { ok: false; error: string };

export function createFriendRequest(fromUserId: number, toUserId: number): FriendRequestResult {
  if (fromUserId === toUserId) return { ok: false, error: "You cannot add yourself." };
  if (areFriends(fromUserId, toUserId)) return { ok: false, error: "You are already friends." };

  const db = getAuthDb();
  const reverse = db
    .prepare<[number, number], { status: string }>(
      `SELECT status FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?`
    )
    .get(toUserId, fromUserId);

  if (reverse?.status === "pending") {
    return { ok: false, error: "This person already sent you a request. Accept it on the Friends page." };
  }

  const existing = db
    .prepare<[number, number], { status: string }>(
      `SELECT status FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?`
    )
    .get(fromUserId, toUserId);

  if (existing?.status === "pending") return { ok: false, error: "Friend request already sent." };
  if (existing?.status === "accepted") return { ok: false, error: "You are already friends." };

  if (existing?.status === "rejected") {
    db.prepare(`UPDATE friend_requests SET status = 'pending' WHERE from_user_id = ? AND to_user_id = ?`).run(fromUserId, toUserId);
    return { ok: true };
  }

  try {
    db.prepare(`INSERT INTO friend_requests (from_user_id, to_user_id, status) VALUES (?, ?, 'pending')`).run(fromUserId, toUserId);
  } catch {
    return { ok: false, error: "Could not create friend request." };
  }
  return { ok: true };
}

export type FriendRespondResult = { ok: true } | { ok: false; error: string };

export function respondToFriendRequest(responderId: number, fromUserId: number, accept: boolean): FriendRespondResult {
  const db = getAuthDb();
  const nextStatus = accept ? "accepted" : "rejected";
  const info = db
    .prepare(
      `UPDATE friend_requests SET status = @status WHERE from_user_id = @fromUserId AND to_user_id = @toUserId AND status = 'pending'`
    )
    .run({ status: nextStatus, fromUserId, toUserId: responderId });
  if (info.changes === 0) return { ok: false, error: "No pending request from that user." };
  return { ok: true };
}

const MAX_CALENDAR_GUESTS = 20;

export type VerifiedFriendEmailsResult = { emails: string[] } | { error: string };

/** Ensures every id is an accepted friend of sessionUserId (excluding self). */
export function getEmailsForVerifiedFriends(sessionUserId: number, rawFriendIds: number[]): VerifiedFriendEmailsResult {
  const unique = [...new Set(rawFriendIds.filter((id) => Number.isInteger(id)))];
  if (unique.length > MAX_CALENDAR_GUESTS) return { error: `At most ${MAX_CALENDAR_GUESTS} guests supported.` };

  const emails: string[] = [];
  for (const fid of unique) {
    if (fid === sessionUserId) return { error: "Invalid guest selection." };
    if (!areFriends(sessionUserId, fid)) return { error: "You can only invite accepted friends." };
    const u = getUserById(fid);
    if (!u) return { error: "A selected user no longer exists." };
    const e = u.email.trim().toLowerCase();
    if (!e) return { error: "A friend has no email on file." };
    emails.push(e);
  }
  return { emails };
}
