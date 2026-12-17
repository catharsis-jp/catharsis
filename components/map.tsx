"use client";

import { useEffect } from "react";
import { divIcon, type DragEndEvent, type Marker as LeafletMarker } from "leaflet";
import { Circle, CircleMarker, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { pinSvg } from "../lib/pins";
import { tokyo, statusLabels, type Coordinates, type GpsFix, type Toilet } from "../lib/toilets";

const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const tileUrl = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const iconCache = new Map<string, ReturnType<typeof divIcon>>();

function markerIcon(pin?: Toilet) {
  const html = pinSvg(pin);
  const cached = iconCache.get(html);
  if (cached) return cached;
  const icon = divIcon({
    className: "facility-marker",
    html,
    iconSize: [48, 48],
    iconAnchor: [21, 45],
  });
  iconCache.set(html, icon);
  return icon;
}

export type MapFocus = Coordinates & { revision: number };

function Recenter({ focus }: { focus: MapFocus | null }) {
  const map = useMap();

  useEffect(() => {
    if (focus) map.setView(focus, Math.max(map.getZoom(), 16), { animate: false });
  }, [map, focus]);

  return null;
}

function TrackViewport() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export function MainMap({ toilets, gps, focus, onSelect }: {
  toilets: Toilet[];
  gps: GpsFix | null;
  focus: MapFocus | null;
  onSelect: (id: string) => void;
}) {
  return (
    <MapContainer className="main-map" center={gps ?? tokyo} zoom={13} zoomControl={false} maxZoom={19}>
      <TileLayer attribution={attribution} url={tileUrl} maxZoom={19} />
      <TrackViewport />
      <Recenter focus={focus} />
      {gps && (
        <>
          <Circle center={gps} radius={gps.accuracy} interactive={false} pathOptions={{ color: "#2576eb", weight: 1, fillOpacity: 0.13 }} />
          <CircleMarker center={gps} radius={8} interactive={false} pathOptions={{ color: "white", weight: 3, fillColor: "#2576eb", fillOpacity: 1 }} />
        </>
      )}
      {toilets.map((toilet) => {
        const status = toilet.is_surveyed ? toilet.toilet_status : null;
        const icon = markerIcon(toilet);
        return (
          <Marker key={toilet.id + toilet.updated_at} position={toilet} icon={icon}
            title={`${toilet.name} · ${status ? statusLabels[status] : "未調査"}`}
            alt={toilet.name}
            eventHandlers={{ click: () => onSelect(toilet.id) }}
          />
        );
      })}
    </MapContainer>
  );
}

function PickPosition({ onChange }: { onChange: (position: Coordinates) => void }) {
  useMapEvents({ click: ({ latlng }) => onChange(latlng.wrap()) });
  return null;
}

export function PositionMap({ position, focus, start, onChange }: {
  position: Coordinates | null;
  focus: MapFocus | null;
  start: Coordinates;
  onChange: (position: Coordinates) => void;
}) {
  function onDragEnd(event: DragEndEvent) {
    onChange((event.target as LeafletMarker).getLatLng().wrap());
  }

  return (
    <MapContainer className="position-map" center={start} zoom={position ? 17 : 13}
      maxZoom={19} zoomControl={false} scrollWheelZoom={false}>
      <TileLayer attribution={attribution} url={tileUrl} maxZoom={19} />
      <Recenter focus={focus} />
      <PickPosition onChange={onChange} />
      {position && (
        <Marker position={position} icon={markerIcon()} draggable title="登録位置" alt="登録位置"
          eventHandlers={{ dragend: onDragEnd }} />
      )}
    </MapContainer>
  );
}
