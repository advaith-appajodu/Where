"use client";

import { useEffect, useMemo, useRef } from "react";
import Map, { Marker } from "react-map-gl/mapbox";
import type { MapRef } from "react-map-gl/mapbox";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || "";

export interface ScheduleMapPoint {
  eventId: string;
  order: number;
  summary: string;
  lat: number;
  lng: number;
  label: string;
}

interface ScheduleMapProps {
  points: ScheduleMapPoint[];
  selectedEventId: string | null;
  onMarkerClick: (eventId: string) => void;
}

export function ScheduleMap({ points, selectedEventId, onMarkerClick }: ScheduleMapProps) {
  const mapRef = useRef<MapRef | null>(null);

  const initialCenter = useMemo(() => {
    if (points.length === 0) return { lat: 37.8087, lng: -122.4098 };
    return { lat: points[0].lat, lng: points[0].lng };
  }, [points]);

  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    if (points.length === 0) return;
    if (points.length === 1) {
      map.easeTo({ center: [points[0].lng, points[0].lat], zoom: 13, duration: 350 });
      return;
    }
    const minLng = Math.min(...points.map((p) => p.lng));
    const maxLng = Math.max(...points.map((p) => p.lng));
    const minLat = Math.min(...points.map((p) => p.lat));
    const maxLat = Math.max(...points.map((p) => p.lat));
    const bounds: [[number, number], [number, number]] = [
      [minLng, minLat],
      [maxLng, maxLat],
    ];
    map.fitBounds(bounds, { padding: 60, duration: 400, maxZoom: 14 });
  }, [points]);

  useEffect(() => {
    if (!selectedEventId) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const p = points.find((x) => x.eventId === selectedEventId);
    if (!p) return;
    map.easeTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 13), duration: 350 });
  }, [selectedEventId, points]);

  if (!MAPBOX_TOKEN) {
    return (
      <div className="h-[360px] rounded-2xl border border-gray-200 bg-gray-50 px-6 text-center text-gray-500 flex items-center justify-center">
        Set <code className="px-1 mx-1 rounded bg-gray-100 text-indigo-600">NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN</code> to show the schedule map.
      </div>
    );
  }

  if (points.length === 0) {
    return (
      <div className="h-[360px] rounded-2xl border border-gray-200 bg-gray-50 px-6 text-center text-gray-500 flex items-center justify-center">
        No mappable event locations for this day.
      </div>
    );
  }

  return (
    <div className="h-[360px] lg:h-full min-h-[360px] rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-sm">
      <Map
        ref={mapRef}
        mapboxAccessToken={MAPBOX_TOKEN}
        initialViewState={{ latitude: initialCenter.lat, longitude: initialCenter.lng, zoom: 12 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle="mapbox://styles/mapbox/light-v11"
        reuseMaps
      >
        {points.map((p) => {
          const selected = p.eventId === selectedEventId;
          return (
            <Marker
              key={p.eventId}
              longitude={p.lng}
              latitude={p.lat}
              anchor="bottom"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                onMarkerClick(p.eventId);
              }}
            >
              <div
                className={`h-7 w-7 rounded-full border cursor-pointer text-xs font-bold transition-all flex items-center justify-center ${
                  selected
                    ? "bg-indigo-600 text-white border-white shadow-lg shadow-indigo-500/40"
                    : "bg-white text-gray-800 border-gray-300 shadow-md"
                }`}
                title={`${p.summary} - ${p.label}`}
              >
                {p.order}
              </div>
            </Marker>
          );
        })}
      </Map>
    </div>
  );
}
