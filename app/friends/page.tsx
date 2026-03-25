"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { useAuth } from "@/components/AuthProvider";

interface FriendEntry {
  id: number;
  username: string;
}

interface PendingIncoming {
  fromUserId: number;
  username: string;
}

interface PendingOutgoing {
  toUserId: number;
  username: string;
}

export default function FriendsPage() {
  const { authUser, refreshAuth } = useAuth();
  const [accepted, setAccepted] = useState<FriendEntry[]>([]);
  const [incoming, setIncoming] = useState<PendingIncoming[]>([]);
  const [outgoing, setOutgoing] = useState<PendingOutgoing[]>([]);
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const loadFriends = useCallback(async () => {
    if (!authUser) return;
    setErr(null);
    const res = await fetch("/api/friends", { credentials: "include" });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Could not load friends");
      return;
    }
    setAccepted(data.accepted ?? []);
    setIncoming(data.incoming ?? []);
    setOutgoing(data.outgoing ?? []);
  }, [authUser]);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    void loadFriends();
  }, [loadFriends]);

  const sendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/friends/request", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setUsername("");
      await loadFriends();
    } catch (e2: unknown) {
      setErr(e2 instanceof Error ? e2.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const respond = async (fromUserId: number, accept: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/friends/respond", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromUserId, accept }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update request");
      await loadFriends();
    } catch (e2: unknown) {
      setErr(e2 instanceof Error ? e2.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <AppHeader showTagline={false} />
      <main className="flex-1 mx-auto w-full max-w-lg px-4 py-8">
        <h1 className="text-xl font-bold text-gray-900">Friends</h1>
        <p className="text-sm text-gray-500 mt-1">Add friends by username to invite them on calendar events from place cards.</p>

        {!authUser ? (
          <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-6 text-center">
            <p className="text-sm text-gray-600 mb-4">Sign in to manage friends.</p>
            <Link
              href="/sign-in"
              className="inline-block rounded-xl bg-gradient-to-r from-rose-500 to-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-md no-underline"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {err && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 font-medium">{err}</div>
            )}

            <form onSubmit={sendRequest} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <label className="block text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400 mb-1">Add by username</label>
              <div className="flex gap-2 flex-wrap">
                <input
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="their_username"
                  className="flex-1 min-w-[140px] rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                />
                <button
                  type="submit"
                  disabled={busy || !username.trim()}
                  className="rounded-xl bg-gradient-to-r from-rose-500 to-rose-600 px-4 py-2.5 text-sm font-bold text-white shadow-md disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  Send request
                </button>
              </div>
            </form>

            {incoming.length > 0 && (
              <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                <h2 className="text-sm font-bold text-gray-900 mb-3">Requests for you</h2>
                <ul className="space-y-3">
                  {incoming.map((row) => (
                    <li key={row.fromUserId} className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-sm font-medium text-gray-800">@{row.username}</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => respond(row.fromUserId, true)}
                          className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer disabled:opacity-50"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => respond(row.fromUserId, false)}
                          className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 cursor-pointer disabled:opacity-50"
                        >
                          Decline
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {outgoing.length > 0 && (
              <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                <h2 className="text-sm font-bold text-gray-900 mb-3">Waiting for them</h2>
                <ul className="text-sm text-gray-600 space-y-1">
                  {outgoing.map((row) => (
                    <li key={row.toUserId}>
                      @{row.username} <span className="text-gray-400">pending</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-gray-900 mb-3">Your friends</h2>
              {accepted.length === 0 ? (
                <p className="text-sm text-gray-500">No friends yet. Send a request above.</p>
              ) : (
                <ul className="text-sm text-gray-800 space-y-1.5">
                  {accepted.map((row) => (
                    <li key={row.id}>@{row.username}</li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
