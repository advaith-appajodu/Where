"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import Map, { Marker, Source, Layer } from "react-map-gl/mapbox";
import circle from "@turf/circle";
import type { Recommendation } from "@/lib/types";
import type { MapRef } from "react-map-gl/mapbox";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || "";

interface MapPanelProps {
  center: { lat: number; lng: number };
  /** True when coordinates come from the browser geolocation API (not the app default). */
  hasRealUserLocation: boolean;
  radiusMeters: number;
  recommendations: Recommendation[];
  selectedId: string | null;
  hoveredId: string | null;
  onMarkerClick: (placeId: string) => void;
}

export function MapPanel({
  center,
  hasRealUserLocation,
  radiusMeters,
  recommendations,
  selectedId,
  hoveredId,
  onMarkerClick,
}: MapPanelProps) {
  const mapRef = useRef<MapRef | null>(null);

  const radiusKm = radiusMeters > 0 ? radiusMeters / 1000 : 0;
  const circleFeature = useMemo(() => {
    if (!center || radiusKm <= 0) return null;
    return circle([center.lng, center.lat], radiusKm, { steps: 64, units: "kilometers" });
  }, [center.lat, center.lng, radiusKm]);

  const easeTo = useCallback((lng: number, lat: number) => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    map.easeTo({ center: [lng, lat], duration: 450 });
  }, []);

  useEffect(() => {
    if (!center) return;
    easeTo(center.lng, center.lat);
  }, [center.lat, center.lng, easeTo]);

  useEffect(() => {
    if (!selectedId) return;
    const rec = recommendations.find((r) => r.placeId === selectedId);
    if (rec) easeTo(rec.lon, rec.lat);
  }, [selectedId, recommendations, easeTo]);

  const userMarkerTitle = hasRealUserLocation
    ? "Your location"
    : "Default search area — allow location in your browser to see where you are";

  if (!MAPBOX_TOKEN) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[280px] p-6 text-gray-400 text-center bg-gray-50">
        <p>
          Set <code className="text-rose-500">NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN</code> to show the map.
        </p>
        <p className="text-sm mt-1">List view still works.</p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-[280px]">
      <Map
        ref={mapRef}
        mapboxAccessToken={MAPBOX_TOKEN}
        initialViewState={{ longitude: center.lng, latitude: center.lat, zoom: 14 }}
        style={{ width: "100%", height: "100%", minHeight: 280 }}
        mapStyle="mapbox://styles/mapbox/light-v11"
        reuseMaps
      >
        {circleFeature && (
          <Source id="radius-circle" type="geojson" data={circleFeature}>
            <Layer id="radius-fill" type="fill" paint={{ "fill-color": "#ff385c", "fill-opacity": 0.07 }} />
            <Layer id="radius-line" type="line" paint={{ "line-color": "#ff385c", "line-width": 2, "line-opacity": 0.45 }} />
          </Source>
        )}

        <Marker longitude={center.lng} latitude={center.lat} anchor="center" onClick={(e) => e.originalEvent.stopPropagation()}>
          <div className="relative flex items-center justify-center pointer-events-auto" title={userMarkerTitle}>
            {hasRealUserLocation && (
              <span className="absolute inline-flex h-11 w-11 rounded-full bg-teal-400/30 animate-ping opacity-60" aria-hidden />
            )}
            <span
              className={`relative z-[1] rounded-full border-[3px] border-white shadow-lg ${
                hasRealUserLocation
                  ? "w-4 h-4 bg-teal-500 shadow-teal-500/35"
                  : "w-3.5 h-3.5 bg-gray-400 shadow-gray-500/25"
              }`}
            />
          </div>
        </Marker>

        {/* Recommendation markers */}
        {recommendations.map((rec) => {
          const isSel = rec.placeId === selectedId;
          const isHover = rec.placeId === hoveredId;
          const selectionActive = selectedId != null;
          const dimmed = selectionActive && !isSel && !isHover;

          let sizeClass = "w-7 h-7 text-xs";
          let styleClass = "bg-white border-2 border-gray-300 text-gray-800 shadow-md opacity-90";

          if (isSel) {
            sizeClass = "w-10 h-10 text-sm";
            styleClass = "bg-gradient-to-br from-rose-500 to-rose-600 border-[3px] border-white text-white shadow-xl shadow-rose-500/45 z-10";
          } else if (isHover) {
            sizeClass = "w-8 h-8 text-xs";
            styleClass = "bg-gradient-to-br from-pink-50 to-white border-2 border-rose-400 text-rose-600 shadow-lg shadow-rose-500/25";
          }

          if (dimmed) {
            styleClass += " !opacity-35 scale-90";
          }

          return (
            <Marker
              key={rec.placeId}
              longitude={rec.lon}
              latitude={rec.lat}
              anchor="center"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                onMarkerClick(rec.placeId);
              }}
            >
              <div
                className={`rounded-full flex items-center justify-center font-extrabold cursor-pointer transition-all duration-200 ${sizeClass} ${styleClass}`}
                title={rec.name}
              >
                {rec.rank}
              </div>
            </Marker>
          );
        })}
      </Map>
    </div>
  );
}
