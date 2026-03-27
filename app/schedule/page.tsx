"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { useAuth } from "@/components/AuthProvider";
import { ScheduleMap, type ScheduleMapPoint } from "@/components/ScheduleMap";

interface CalendarEventDto {
  id: string;
  summary: string;
  location: string | null;
  htmlLink: string | null;
  start: string;
  end: string;
  allDay: boolean;
  mapLocation?: {
    lat: number;
    lng: number;
    label: string;
  } | null;
}
interface NumberedCalendarEventDto extends CalendarEventDto {
  displayOrder: number;
}

function localDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function oauthErrorMessage(code: string): string {
  switch (code) {
    case "access_denied":
      return "Google sign-in was cancelled.";
    case "invalid_state":
      return "Security check failed. Try connecting again.";
    case "session_expired":
      return "Your session expired. Sign in and connect again.";
    case "not_configured":
      return "Google Calendar OAuth is not configured on the server.";
    case "no_refresh_token":
      return "Google did not return a refresh token. Revoke the app in your Google account and try again, or use another Google account.";
    case "token_exchange":
      return "Could not complete Google sign-in. Try again.";
    default:
      return `Google returned: ${code}`;
  }
}

function formatEventTimeRange(ev: CalendarEventDto): string {
  if (ev.allDay) return "All day";
  try {
    const s = new Date(ev.start);
    const e = new Date(ev.end);
    if (!Number.isFinite(s.getTime()) || !Number.isFinite(e.getTime())) return ev.start;
    const opts: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
    return `${s.toLocaleTimeString(undefined, opts)} – ${e.toLocaleTimeString(undefined, opts)}`;
  } catch {
    return ev.start;
  }
}

export default function SchedulePage() {
  const { authUser, refreshAuth } = useAuth();
  const [selectedDate, setSelectedDate] = useState(() => localDateInputValue(new Date()));
  const timeZone = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";

  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [configured, setConfigured] = useState(true);
  const [events, setEvents] = useState<CalendarEventDto[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [disconnectBusy, setDisconnectBusy] = useState(false);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const oauthErr = params.get("error");
    const connectedParam = params.get("connected");
    if (oauthErr) {
      setBanner({ kind: "err", text: oauthErrorMessage(oauthErr) });
    } else if (connectedParam === "1") {
      setBanner({ kind: "ok", text: "Google Calendar connected." });
    }
    if (oauthErr || connectedParam) {
      window.history.replaceState({}, "", "/schedule");
    }
  }, []);

  const loadEvents = useCallback(async () => {
    if (!authUser) {
      setLoading(false);
      setConnected(null);
      setEvents([]);
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      const q = new URLSearchParams({ date: selectedDate, timeZone });
      const res = await fetch(`/api/calendar/events?${q}`, { credentials: "include" });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

      if (res.status === 503 && data.configured === false) {
        setConfigured(false);
        setConnected(false);
        setEvents([]);
        setErr(String(data.error ?? "Calendar integration is not configured."));
        return;
      }

      if (!res.ok) {
        setErr(String(data.error ?? "Could not load events"));
        setEvents([]);
        setConnected(null);
        return;
      }

      setConfigured(true);
      const conn = data.connected === true;
      setConnected(conn);
      setEvents(Array.isArray(data.events) ? (data.events as CalendarEventDto[]) : []);
      setSelectedEventId(null);
    } catch {
      setErr("Could not load events");
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [authUser, selectedDate, timeZone]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const disconnect = async () => {
    setDisconnectBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/calendar/google/disconnect", { method: "POST", credentials: "include" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String((data as { error?: string }).error ?? "Disconnect failed"));
      setBanner({ kind: "ok", text: "Disconnected Google Calendar." });
      setConnected(false);
      setEvents([]);
      setSelectedEventId(null);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not disconnect");
    } finally {
      setDisconnectBusy(false);
    }
  };

  const orderedEvents = useMemo<NumberedCalendarEventDto[]>(
    () => events.map((ev, idx) => ({ ...ev, displayOrder: idx + 1 })),
    [events]
  );

  const mapPoints = useMemo<ScheduleMapPoint[]>(
    () =>
      orderedEvents
        .filter((ev) => ev.mapLocation)
        .map((ev) => ({
          eventId: ev.id,
          order: ev.displayOrder,
          summary: ev.summary,
          lat: ev.mapLocation!.lat,
          lng: ev.mapLocation!.lng,
          label: ev.mapLocation!.label,
        })),
    [orderedEvents]
  );

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <AppHeader showTagline={false} />
      <main className="flex-1 mx-auto w-full max-w-[1200px] px-4 py-8">
        <h1 className="text-xl font-bold text-gray-900">Schedule</h1>
        <p className="text-sm text-gray-500 mt-1">
          See where your Google Calendar puts you on a given day (event <span className="font-medium text-gray-700">Location</span> field).
        </p>
        <p className="text-xs text-gray-400 mt-1">Times use your device zone: {timeZone}</p>

        {!authUser ? (
          <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-6 text-center">
            <p className="text-sm text-gray-600 mb-4">Sign in to connect Google Calendar and load your day.</p>
            <Link
              href="/sign-in"
              className="inline-block rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 px-5 py-2.5 text-sm font-bold text-white shadow-md no-underline"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {banner && (
              <div
                className={
                  banner.kind === "ok"
                    ? "rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm text-teal-900 font-medium"
                    : "rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 font-medium"
                }
              >
                {banner.text}
              </div>
            )}

            {err && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 font-medium">{err}</div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_460px] gap-5 items-stretch">
              <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-end gap-4">
                  <div>
                    <label htmlFor="schedule-date" className="block text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400 mb-1">
                      Day
                    </label>
                    <input
                      id="schedule-date"
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {connected ? (
                      <a
                        href="/api/calendar/google/oauth/start"
                        className="inline-flex items-center rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-gray-400 no-underline"
                      >
                        Reconnect Google
                      </a>
                    ) : (
                      <a
                        href="/api/calendar/google/oauth/start"
                        className="inline-flex items-center rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 px-4 py-2.5 text-sm font-bold text-white shadow-md no-underline"
                      >
                        Connect Google Calendar
                      </a>
                    )}
                    {connected && (
                      <button
                        type="button"
                        disabled={disconnectBusy}
                        onClick={() => void disconnect()}
                        className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer disabled:opacity-50"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </div>

                {!configured && (
                  <p className="text-sm text-gray-600">
                    Set <code className="text-xs bg-gray-100 px-1 rounded">GOOGLE_OAUTH_CLIENT_ID</code>,{" "}
                    <code className="text-xs bg-gray-100 px-1 rounded">GOOGLE_OAUTH_CLIENT_SECRET</code>, and{" "}
                    <code className="text-xs bg-gray-100 px-1 rounded">GOOGLE_OAUTH_REDIRECT_URI</code> in{" "}
                    <code className="text-xs bg-gray-100 px-1 rounded">.env.local</code>.
                  </p>
                )}

                {loading ? (
                  <p className="text-sm text-gray-500 py-4">Loading calendar…</p>
                ) : connected === false && configured ? (
                  <p className="text-sm text-gray-600 py-2">Connect Google Calendar above to see events for this day.</p>
                ) : connected && orderedEvents.length === 0 ? (
                  <p className="text-sm text-gray-600 py-2">No events on this day (or none in your primary calendar for this window).</p>
                ) : connected ? (
                  <ul className="space-y-3">
                    {orderedEvents.map((ev) => (
                      <li
                        key={ev.id}
                        onClick={() => setSelectedEventId(ev.id)}
                        className={`rounded-xl border px-4 py-3 flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4 cursor-pointer transition-colors ${
                          selectedEventId === ev.id
                            ? "border-indigo-300 bg-indigo-50/60"
                            : "border-gray-100 bg-gray-50/80 hover:border-indigo-200 hover:bg-indigo-50/30"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold">
                              {ev.displayOrder}
                            </span>
                            <p className="text-sm font-semibold text-gray-900">
                              {ev.htmlLink ? (
                                <a href={ev.htmlLink} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">
                                  {ev.summary}
                                </a>
                              ) : (
                                ev.summary
                              )}
                            </p>
                          </div>
                          <p className="text-xs font-medium text-gray-500 mt-0.5">{formatEventTimeRange(ev)}</p>
                        </div>
                        <div className="text-sm text-gray-700 sm:text-right sm:max-w-[50%]">
                          <span className="text-gray-400 text-xs font-semibold uppercase tracking-wide block sm:mb-0.5">Location</span>
                          {ev.location ? <span className="break-words">{ev.location}</span> : <span className="text-gray-400">No location set</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <ScheduleMap points={mapPoints} selectedEventId={selectedEventId} onMarkerClick={setSelectedEventId} />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
