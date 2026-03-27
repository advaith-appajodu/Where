"use client";

import { useMemo, useState } from "react";
import { buildGoogleCalendarTemplateUrl, parseDatetimeLocalValue } from "@/lib/googleCalendarUrl";
import { buildUberLookingUrl } from "@/lib/uberRideUrl";
import type { Recommendation } from "@/lib/types";

export interface FriendOption {
  id: number;
  username: string;
}

function calendarIntentTitle(intent: string): string {
  const t = intent.trim();
  if (!t) return "Outing";
  return t.length > 72 ? `${t.slice(0, 69)}…` : t;
}

const GRADIENTS = [
  "from-indigo-500 to-sky-500",
  "from-sky-500 to-cyan-500",
  "from-indigo-500 to-violet-500",
  "from-blue-500 to-indigo-500",
  "from-cyan-500 to-sky-500",
];

interface PlaceCardProps {
  rec: Recommendation;
  index: number;
  selected: boolean;
  durationMinutes: number;
  intent: string;
  isAuthenticated: boolean;
  friends: FriendOption[];
  /** When set, prefills Uber pickup near this point (e.g. GPS search origin). */
  ridePickup: { lat: number; lng: number } | null;
  onSelect: () => void;
  onHoverStart: () => void;
  onHoverEnd: () => void;
  onOpenMaps: () => void;
  onLogChoice: () => void;
}

export function PlaceCard({
  rec,
  index,
  selected,
  durationMinutes,
  intent,
  isAuthenticated,
  friends,
  ridePickup,
  onSelect,
  onHoverStart,
  onHoverEnd,
  onOpenMaps,
  onLogChoice,
}: PlaceCardProps) {
  const [plannedAt, setPlannedAt] = useState("");
  const [friendQuery, setFriendQuery] = useState("");
  const [invitedFriends, setInvitedFriends] = useState<FriendOption[]>([]);
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [calendarErr, setCalendarErr] = useState<string | null>(null);
  const gradient = GRADIENTS[index % GRADIENTS.length];

  const invitedIds = useMemo(() => new Set(invitedFriends.map((f) => f.id)), [invitedFriends]);

  const friendSuggestions = useMemo(() => {
    const q = friendQuery.trim().toLowerCase();
    if (!q) return [];
    return friends
      .filter((f) => !invitedIds.has(f.id) && f.username.toLowerCase().includes(q))
      .slice(0, 6);
  }, [friends, friendQuery, invitedIds]);

  const mapsUrl = `https://www.google.com/maps?q=${rec.lat},${rec.lon}`;
  const plannedStart = useMemo(() => parseDatetimeLocalValue(plannedAt), [plannedAt]);
  const canAddToCalendar = plannedStart !== null && durationMinutes > 0;

  const calendarUrl = useMemo(() => {
    if (!plannedStart || durationMinutes <= 0) return "";
    const reasons = rec.reasons.slice(0, 4).join(" · ");
    const details = [
      reasons,
      `${rec.distanceKm} km · ~${rec.etaMin} min walk · match ${rec.score}`,
      mapsUrl,
    ]
      .filter(Boolean)
      .join("\n");
    return buildGoogleCalendarTemplateUrl({
      title: `${calendarIntentTitle(intent)}: ${rec.name}`,
      start: plannedStart,
      durationMinutes,
      location: mapsUrl,
      details,
    });
  }, [plannedStart, durationMinutes, rec, intent, mapsUrl]);

  const uberRideUrl = useMemo(
    () =>
      buildUberLookingUrl(
        { name: rec.name, latitude: rec.lat, longitude: rec.lon },
        ridePickup ? { latitude: ridePickup.lat, longitude: ridePickup.lng, label: "Your location" } : null
      ),
    [rec.name, rec.lat, rec.lon, ridePickup]
  );

  const addInvitedFriend = (f: FriendOption) => {
    setInvitedFriends((prev) => (prev.some((x) => x.id === f.id) ? prev : [...prev, f]));
    setFriendQuery("");
  };

  const removeInvitedFriend = (id: number) => {
    setInvitedFriends((prev) => prev.filter((x) => x.id !== id));
  };

  const openGoogleCalendar = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!plannedStart || durationMinutes <= 0) return;

    const title = `${calendarIntentTitle(intent)}: ${rec.name}`;
    const reasons = rec.reasons.slice(0, 4).join(" · ");
    const details = [
      reasons,
      `${rec.distanceKm} km · ~${rec.etaMin} min walk · match ${rec.score}`,
      mapsUrl,
    ]
      .filter(Boolean)
      .join("\n");

    if (!isAuthenticated) {
      if (calendarUrl) window.open(calendarUrl, "_blank", "noopener,noreferrer");
      return;
    }

    setCalendarErr(null);
    setCalendarBusy(true);
    try {
      const res = await fetch("/api/calendar/google-template", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          startIso: plannedStart.toISOString(),
          durationMinutes,
          location: mapsUrl,
          details,
          friendUserIds: invitedFriends.map((f) => f.id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not build calendar link");
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch (er: unknown) {
      setCalendarErr(er instanceof Error ? er.message : "Calendar failed");
    } finally {
      setCalendarBusy(false);
    }
  };

  return (
    <article
      className={`relative rounded-2xl border bg-white overflow-hidden cursor-pointer mb-5 transition-all duration-200 ease-out shadow-sm hover:shadow-lg hover:-translate-y-0.5 ${
        selected
          ? "border-indigo-300 ring-2 ring-indigo-100 shadow-lg -translate-y-0.5"
          : "border-slate-200 hover:border-slate-300"
      }`}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
    >
      <div className={`h-1.5 w-full bg-gradient-to-r ${gradient}`} aria-hidden />
      <div className="p-4">
        <div className="flex items-start gap-3">
          <div
            className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-sm text-white shadow-md bg-gradient-to-br ${
              selected ? "from-sky-500 to-indigo-600 shadow-sky-500/40" : "from-indigo-500 to-indigo-600 shadow-indigo-500/40"
            }`}
          >
            {rec.rank}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-[0.98rem] font-bold text-gray-900 tracking-tight leading-snug">{rec.name}</h3>
            <p className="text-xs text-gray-500 font-medium mt-0.5">
              <span className="text-indigo-600 font-bold">{rec.distanceKm} km</span>
              {" · "}~{rec.etaMin} min walk · match {rec.score}
            </p>
            <ul className="mt-2 pl-4 text-[0.82rem] text-gray-600 leading-relaxed list-disc marker:text-sky-500">
              {rec.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <div className="mt-3 pt-3 border-t border-gray-100" onClick={(e) => e.stopPropagation()}>
              <label className="flex flex-col gap-1">
                <span className="text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400">Plan to go</span>
                <input
                  type="datetime-local"
                  value={plannedAt}
                  onChange={(e) => setPlannedAt(e.target.value)}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-[0.82rem] text-gray-900 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </label>
              {!canAddToCalendar && (
                <p className="text-[0.72rem] text-gray-400 mt-1.5">Pick a date and time to enable Google Calendar.</p>
              )}
              {isAuthenticated && friends.length > 0 && (
                <div className="mt-3 relative">
                  <span className="text-[0.68rem] font-semibold uppercase tracking-wider text-gray-400">Invite friends</span>
                  {invitedFriends.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {invitedFriends.map((f) => (
                        <span
                          key={f.id}
                          className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50/80 pl-2.5 pr-1 py-0.5 text-[0.75rem] font-medium text-sky-900"
                        >
                          @{f.username}
                          <button
                            type="button"
                            onClick={() => removeInvitedFriend(f.id)}
                            className="rounded-full p-0.5 text-sky-700 hover:bg-sky-100/80 leading-none cursor-pointer"
                            aria-label={`Remove ${f.username}`}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <input
                    type="search"
                    value={friendQuery}
                    onChange={(e) => setFriendQuery(e.target.value)}
                    placeholder="Search friends by username…"
                    autoComplete="off"
                    className="mt-1.5 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[0.82rem] text-gray-900 placeholder:text-gray-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                  {friendQuery.trim() && friendSuggestions.length > 0 && (
                    <ul
                      className="absolute left-0 right-0 z-20 mt-1 max-h-36 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
                      role="listbox"
                    >
                      {friendSuggestions.map((f) => (
                        <li key={f.id}>
                          <button
                            type="button"
                            className="w-full px-3 py-2 text-left text-[0.82rem] text-gray-800 hover:bg-sky-50 cursor-pointer"
                            onClick={() => addInvitedFriend(f)}
                          >
                            @{f.username}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {friendQuery.trim() && friendSuggestions.length === 0 && (
                    <p className="text-[0.72rem] text-gray-400 mt-1">No matching friends.</p>
                  )}
                </div>
              )}
              {isAuthenticated && friends.length === 0 && (
                <p className="text-[0.72rem] text-gray-400 mt-2">
                  Add friends on the Friends page to pre-fill them as calendar guests.
                </p>
              )}
              {!isAuthenticated && (
                <p className="text-[0.72rem] text-gray-400 mt-2">
                  Sign in to invite friends on this calendar event.
                </p>
              )}
              {calendarErr && <p className="text-[0.72rem] text-red-600 mt-2 font-medium">{calendarErr}</p>}
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenMaps();
                }}
                className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 hover:border-gray-400 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Open in Maps
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  window.open(uberRideUrl, "_blank", "noopener,noreferrer");
                }}
                className="rounded-lg border border-gray-900 bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 transition-colors cursor-pointer"
              >
                Ride with Uber
              </button>
              <button
                type="button"
                disabled={!canAddToCalendar || calendarBusy || (!isAuthenticated && !calendarUrl)}
                onClick={openGoogleCalendar}
                className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 hover:border-gray-400 hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-gray-200"
              >
                {calendarBusy ? "Opening…" : "Add to Google Calendar"}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onLogChoice();
                }}
                className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 hover:border-gray-400 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Log choice
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
