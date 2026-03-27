"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { useAuth } from "@/components/AuthProvider";
import { MapPanel } from "@/components/MapPanel";
import { SearchForm } from "@/components/SearchForm";
import { PlaceCard, type FriendOption } from "@/components/PlaceCard";
import type { Recommendation } from "@/lib/types";

const defaultCenter = { lat: 37.8087, lng: -122.4098 };

export default function HomePage() {
  const { authUser } = useAuth();
  const [friendOptions, setFriendOptions] = useState<FriendOption[]>([]);
  const [values, setValues] = useState({
    minutesAvailable: 45,
    intent: "",
    energyLevel: "medium",
    maxDistanceKm: 2,
  });
  const [userLoc, setUserLoc] = useState(defaultCenter);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<{ recommendations: Recommendation[]; context?: { radiusMeters?: number } } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  const recs = payload?.recommendations || [];
  const radiusMeters = payload?.context?.radiusMeters ?? values.maxDistanceKm * 1000;

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setUserLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  useEffect(() => {
    if (!authUser) {
      setFriendOptions([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/friends", { credentials: "include" });
      const data = await res.json().catch(() => ({}));
      if (!cancelled && res.ok && Array.isArray(data.accepted)) {
        setFriendOptions(data.accepted);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authUser]);

  const center = useMemo(() => ({ lat: userLoc.lat, lng: userLoc.lng }), [userLoc.lat, userLoc.lng]);

  const isDefaultLocation =
    Math.abs(userLoc.lat - defaultCenter.lat) < 1e-6 && Math.abs(userLoc.lng - defaultCenter.lng) < 1e-6;

  const resetHomeView = useCallback(() => {
    setPayload(null);
    setSelectedId(null);
    setHoveredId(null);
    setError(null);
    setLoading(false);
  }, []);

  const fetchRecs = async () => {
    if (!values.intent.trim()) {
      setError("Add a short description under Intent (what you want to do).");
      return;
    }
    setLoading(true);
    setError(null);
    setSelectedId(null);
    try {
      const res = await fetch("/api/recommend", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, userLat: userLoc.lat, userLng: userLoc.lng }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.errorCode === "AUTH_REQUIRED") {
          throw new Error("Sign in to get recommendations.");
        }
        if (data?.errorCode === "MISSING_PLACES_API_KEY" || data?.errorCode === "PLACES_UNAVAILABLE") {
          throw new Error("Error, please try again later");
        }
        throw new Error(data.error || res.statusText);
      }
      setPayload(data);
    } catch (e: unknown) {
      setPayload(null);
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

  const updateUserLocation = useCallback(() => {
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError("This browser does not support location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      (geoErr) => {
        setLocating(false);
        const msg =
          geoErr.code === geoErr.PERMISSION_DENIED
            ? "Location permission denied. Allow access in your browser settings."
            : geoErr.code === geoErr.POSITION_UNAVAILABLE
              ? "Location unavailable. Try again in a better-signal area."
              : geoErr.code === geoErr.TIMEOUT
                ? "Location request timed out."
                : "Could not read your location.";
        setLocationError(msg);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }, []);

  const scrollToCard = (placeId: string) => {
    const el = cardRefs.current[placeId];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const onSelectPlace = (placeId: string) => {
    setSelectedId(placeId);
    scrollToCard(placeId);
  };

  const sendFeedback = async (rec: Recommendation) => {
    try {
      await fetch("/api/feedback", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId: rec.placeId, rank: rec.rank, contextSnapshot: payload?.context }),
      });
    } catch {
      /* ignore */
    }
  };

  const onFieldChange = (key: string, v: string | number) => {
    setValues((prev) => ({ ...prev, [key]: v }));
  };

  return (
    <div className="flex flex-col h-screen">
      <AppHeader onResetHome={resetHomeView} />
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_420px] lg:gap-5 min-h-0 lg:p-4">
        <div className="relative flex flex-col min-h-[280px] lg:min-h-0 lg:rounded-2xl lg:overflow-hidden lg:border lg:border-slate-200">
          <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 bg-gradient-to-r from-indigo-50/90 via-sky-50/85 to-indigo-50/90 backdrop-blur-sm border-b border-indigo-100 shadow-sm">
            <button
              type="button"
              onClick={updateUserLocation}
              disabled={locating}
              aria-busy={locating}
              className="min-w-[156px] rounded-2xl bg-gradient-to-r from-indigo-600 to-sky-500 px-6 py-3 text-[0.95rem] font-bold text-white shadow-lg shadow-indigo-500/30 hover:shadow-xl hover:shadow-indigo-500/40 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transition-all cursor-pointer"
            >
              {locating ? "Locating..." : "Update location"}
            </button>
            {locationError && <p className="text-xs text-red-600 font-medium">{locationError}</p>}
          </div>
          <div className="flex-1 min-h-0">
            <MapPanel
              center={center}
              hasRealUserLocation={!isDefaultLocation}
              radiusMeters={radiusMeters}
              recommendations={recs}
              selectedId={selectedId}
              hoveredId={hoveredId}
              onMarkerClick={onSelectPlace}
            />
          </div>
        </div>

        <aside className="flex flex-col bg-white/95 overflow-hidden max-h-[calc(100vh-var(--header-h,64px))] lg:max-h-none lg:rounded-2xl lg:border lg:border-indigo-100 lg:shadow-2xl lg:shadow-indigo-900/10 lg:relative lg:z-20 lg:-ml-8 backdrop-blur-sm">
          <div className="px-4 pt-4 pb-2 border-b border-slate-200 bg-slate-50/90">
            <h2 className="text-lg font-bold text-gray-900">Places for you</h2>
            <p className="text-xs text-gray-500 font-medium mt-0.5">
              Select a card to focus the map. Results update when you search.
            </p>
          </div>

          <SearchForm values={values} onChange={onFieldChange} onSubmit={fetchRecs} loading={loading} />

          <div className="px-4 py-2 text-xs text-gray-500 font-medium border-b border-slate-200 bg-slate-50/90">
            Searching near{" "}
            <span className="text-indigo-600 font-bold">
              {userLoc.lat.toFixed(4)}, {userLoc.lng.toFixed(4)}
            </span>
            {isDefaultLocation ? " · default location until you allow GPS" : ""}
          </div>

          {error && (
            <div className="mx-4 mt-2 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-sm font-medium">
              {error}
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-4 py-3 bg-gradient-to-b from-gray-50/60 to-gray-50">
            {recs.length === 0 && (
              <div className="text-center py-8 px-4 text-sm text-gray-500 bg-sky-50/50 rounded-2xl border border-dashed border-sky-100 leading-relaxed">
                Run a search to see ranked picks in the search area on the map.
                <br />
                Your position appears on the map when location access is allowed.
              </div>
            )}
            {recs.map((rec, index) => (
              <div
                key={rec.placeId}
                ref={(el) => {
                  cardRefs.current[rec.placeId] = el;
                }}
              >
                <PlaceCard
                  rec={rec}
                  index={index}
                  selected={selectedId === rec.placeId}
                  durationMinutes={values.minutesAvailable}
                  intent={values.intent}
                  isAuthenticated={Boolean(authUser)}
                  friends={friendOptions}
                  ridePickup={isDefaultLocation ? null : userLoc}
                  onSelect={() => onSelectPlace(rec.placeId)}
                  onHoverStart={() => setHoveredId(rec.placeId)}
                  onHoverEnd={() => setHoveredId(null)}
                  onOpenMaps={() => window.open(`https://www.google.com/maps?q=${rec.lat},${rec.lon}`, "_blank")}
                  onLogChoice={() => sendFeedback(rec)}
                />
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
