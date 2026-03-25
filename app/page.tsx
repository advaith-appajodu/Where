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
  const [useGooglePlaces, setUseGooglePlaces] = useState(false);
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
        body: JSON.stringify({ ...values, userLat: userLoc.lat, userLng: userLoc.lng, useGooglePlaces }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.statusText);
      setPayload(data);
    } catch (e: unknown) {
      setPayload(null);
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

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
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_420px] min-h-0">
        {/* Map column */}
        <div className="relative flex flex-col min-h-[280px] lg:min-h-0 border-r-0 lg:border-r border-gray-200">
          {/* Toolbar */}
          <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 bg-white/95 backdrop-blur-sm border-b border-gray-100 shadow-sm">
            <button
              type="button"
              onClick={fetchRecs}
              disabled={loading}
              aria-busy={loading}
              className="rounded-xl bg-gradient-to-r from-rose-500 to-rose-600 px-5 py-2 text-sm font-bold text-white shadow-md shadow-rose-500/30 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              {loading ? "Searching…" : "Search locations"}
            </button>
          </div>
          {/* Map */}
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

        {/* Side panel */}
        <aside className="flex flex-col bg-white overflow-hidden max-h-[calc(100vh-var(--header-h,64px))] lg:max-h-none">
          {/* Panel header */}
          <div className="px-4 pt-4 pb-2 border-b border-gray-100 bg-gradient-to-b from-teal-50/50 to-transparent">
            <h2 className="text-lg font-bold text-gray-900">Places for you</h2>
            <p className="text-xs text-gray-500 font-medium mt-0.5">
              Select a card to focus the map. Results update when you search.
            </p>
          </div>

          <SearchForm
            values={values}
            onChange={onFieldChange}
            onSubmit={fetchRecs}
            loading={loading}
            useGooglePlaces={useGooglePlaces}
            onToggleGoogle={setUseGooglePlaces}
          />

          <div className="px-4 py-2 text-xs text-gray-400 font-medium border-b border-gray-100">
            Searching near{" "}
            <span className="text-violet-500 font-bold">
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
              <div className="text-center py-8 px-4 text-sm text-gray-400 bg-violet-50/50 rounded-2xl border border-dashed border-gray-200 leading-relaxed">
                Run a search to see ranked picks in the coral search area on the map.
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
