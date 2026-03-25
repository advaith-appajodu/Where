"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface AuthFormProps {
  onSuccess: () => Promise<void>;
}

export function AuthForm({ onSuccess }: AuthFormProps) {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setErr(null);
    setBusy(false);
  }, [tab]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const endpoint = tab === "login" ? "/api/auth/login" : "/api/auth/register";
      const body =
        tab === "login"
          ? { identifier: identifier.trim(), password }
          : { email: email.trim(), username: username.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.statusText);

      setPassword("");
      await onSuccess();
    } catch (er: unknown) {
      setErr(er instanceof Error ? er.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-7 w-full max-w-md shadow-xl shadow-gray-900/5">
      <h2 className="text-xl font-bold text-gray-900 mb-5">Account</h2>
      <div className="flex gap-2 mb-5">
        <button
          type="button"
          onClick={() => setTab("login")}
          className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
            tab === "login"
              ? "bg-rose-50 border border-rose-400 text-rose-600"
              : "bg-gray-50 border border-gray-200 text-gray-400 hover:text-gray-600"
          }`}
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={() => setTab("register")}
          className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
            tab === "register"
              ? "bg-rose-50 border border-rose-400 text-rose-600"
              : "bg-gray-50 border border-gray-200 text-gray-400 hover:text-gray-600"
          }`}
        >
          Register
        </button>
      </div>

      {err && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-sm mb-4 font-medium">
          {err}
        </div>
      )}

      <form onSubmit={submit}>
        {tab === "login" ? (
          <label className="block mb-4">
            <span className="block text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
              Email or username
            </span>
            <input
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
              required
              className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-[0.94rem] text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 transition-shadow"
            />
          </label>
        ) : (
          <>
            <label className="block mb-4">
              <span className="block text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
                Email
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
                className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-[0.94rem] text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 transition-shadow"
              />
            </label>
            <label className="block mb-4">
              <span className="block text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
                Username
              </span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
                className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-[0.94rem] text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 transition-shadow"
              />
            </label>
          </>
        )}
        <label className="block mb-5">
          <span className="block text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
            Password
          </span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={tab === "login" ? "current-password" : "new-password"}
            required
            minLength={8}
            className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-[0.94rem] text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 transition-shadow"
          />
        </label>
        <div className="flex items-center justify-end gap-3 flex-wrap">
          <Link
            href="/"
            className="mr-auto rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-600 hover:border-gray-400 no-underline transition-colors"
          >
            Back to app
          </Link>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-gradient-to-r from-rose-500 to-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-500/30 hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            {busy ? "Please wait…" : tab === "login" ? "Sign in" : "Create account"}
          </button>
        </div>
      </form>
    </div>
  );
}
