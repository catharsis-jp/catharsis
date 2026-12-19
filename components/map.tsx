"use client";

import { useEffect, useRef } from "react";
import { divIcon } from "leaflet";
import { Crosshair } from "lucide-react";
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
    const container = map.getContainer();
    const app = container.parentElement!;
    const visual = window.visualViewport;
    const standalone = window.matchMedia("(display-mode: standalone)");
    const homeScreen = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const legacyMode = homeScreen && !standalone.matches;
    if (legacyMode) document.documentElement.setAttribute("data-home-screen", "");
    let frame = 0;
    let settled = 0;

    function measure() {
      frame = 0;
      const root = document.documentElement;
      const rect = container.getBoundingClientRect();
      const bounds = app.getBoundingClientRect();
      if (!bounds.height || !rect.width) return;

      const visibleBottom = visual ? visual.height + visual.offsetTop : window.innerHeight;
      const visibleHeight = Math.min(bounds.bottom, visibleBottom) - rect.top;
      const layoutBottom = Math.max(bounds.bottom, root.clientHeight, window.innerHeight);
      let target = layoutBottom;
      const installed = standalone.matches || homeScreen;
      if (installed && (!visual || visual.scale === 1)) {
        // The standalone 100vh root may extend below the fixed containing block.
        target = Math.max(target, visibleBottom, root.getBoundingClientRect().bottom);
        // Some standalone layouts report a short viewport even after rotation.
        // Only accept a full-width, safe-area-sized discrepancy on the same screen.
        const style = getComputedStyle(app);
        const top = parseFloat(style.getPropertyValue("--safe-top")) || 0;
        const bottom = parseFloat(style.getPropertyValue("--safe-bottom")) || 0;
        const screen = window.screen;
        const width = Math.round(bounds.width);
        const screenBottom = width === screen.width ? screen.height :
          width === screen.height ? screen.width : 0;
        const gap = screenBottom - target;
        if (gap > 0 && gap <= top + bottom && visibleBottom >= layoutBottom - top - bottom) {
          target = screenBottom;
        }
      }

      // The map normally fills the app. Extend only the tiles, then drop the
      // override as soon as the fixed viewport catches up with the document.
      const previous = container.style.getPropertyValue("--tile-min-height");
      const required = Math.ceil(target - rect.top);
      const short = rect.bottom < target || (previous !== "" && bounds.bottom < target);
      if (short && previous !== required + "px") {
        container.style.setProperty("--tile-min-height", required + "px");
      } else if (!short && previous) {
        container.style.removeProperty("--tile-min-height");
      }
      container.style.setProperty("--credits-limit", Math.max(0, visibleHeight) + "px");

      const size = map.getSize();
      if (size.x !== container.clientWidth || size.y !== container.clientHeight) {
        map.invalidateSize({ animate: false, debounceMoveend: true });
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    function refresh() {
      schedule();
      clearTimeout(settled);
      settled = window.setTimeout(schedule, 300);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(app);
    observer.observe(container);
    const events = ["resize", "orientationchange", "pageshow", "focusout"];
    for (const event of events) window.addEventListener(event, refresh);
    document.addEventListener("visibilitychange", refresh);
    visual?.addEventListener("resize", refresh);
    visual?.addEventListener("scroll", schedule);
    refresh();
    // WebKit may expand the root after the first resize has already settled.
    const launchCheck = window.setTimeout(schedule, 1100);
    return () => {
      clearTimeout(launchCheck);
      if (legacyMode) document.documentElement.removeAttribute("data-home-screen");
      observer.disconnect();
      for (const event of events) window.removeEventListener(event, refresh);
      document.removeEventListener("visibilitychange", refresh);
      visual?.removeEventListener("resize", refresh);
      visual?.removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
      clearTimeout(settled);
      container.style.removeProperty("--tile-min-height");
      container.style.removeProperty("--credits-limit");
    };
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
    <MapContainer className="main-map" trackResize={false} center={gps ?? tokyo} zoom={13} zoomControl={false} maxZoom={19}>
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
        const description = toilet.facility_type === "smoking_area" ? "喫煙所" : status ? statusLabels[status] : "未調査";
        const icon = markerIcon(toilet);
        return (
          <Marker key={toilet.id + toilet.updated_at} position={toilet} icon={icon}
            title={`${toilet.name} · ${description}`}
            alt={toilet.name}
            eventHandlers={{ click: () => onSelect(toilet.id) }}
          />
        );
      })}
    </MapContainer>
  );
}

type PositionControls = {
  focus: MapFocus | null;
  onChange: (position: Coordinates) => void;
  onMoving: (active: boolean) => void;
};

function PickPosition({ focus, onChange, onMoving }: PositionControls) {
  const moving = useRef(false);
  const recentering = useRef(false);

  function begin() {
    if (recentering.current || moving.current) return;
    moving.current = true;
    onMoving(true);
  }

  const map = useMapEvents({
    click({ latlng }) {
      // A tap at the exact center can produce moveend without movestart.
      begin();
      map.panTo(latlng, { animate: true, duration: 0.22 });
    },
    movestart: begin,
    moveend() {
      // Ignore resize-only events and GPS changes already applied by the form.
      if (!moving.current || recentering.current) return;
      moving.current = false;
      const { lat, lng } = map.getCenter().wrap();
      onChange({ lat, lng });
      onMoving(false);
    },
  });

  useEffect(() => {
    const container = map.getContainer();
    let frame = 0;
    let deferred = false;

    function schedule() {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (!container.clientWidth || !container.clientHeight) return;
        // invalidateSize can emit moveend. Never interrupt a user gesture.
        if (moving.current) {
          deferred = true;
          return;
        }
        map.invalidateSize({ animate: false });
      });
    }

    function afterMove() {
      if (!deferred) return;
      deferred = false;
      schedule();
    }

    // The editor mounts once per dialog opening, sometimes before showModal().
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    observer?.observe(container);
    map.on("moveend", afterMove);
    schedule();
    const timer = window.setTimeout(schedule, 250);
    return () => {
      observer?.disconnect();
      map.off("moveend", afterMove);
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
    };
  }, [map]);

  useEffect(() => {
    if (!focus) return;
    recentering.current = true;
    try {
      map.setView(focus, Math.max(map.getZoom(), 16), { animate: false });
    } finally {
      recentering.current = false;
    }
  }, [focus, map]);

  return null;
}

export function PositionMap({ position, start, ...controls }: PositionControls & {
  position: Coordinates | null;
  start: Coordinates;
}) {
  return (
    <MapContainer className="position-map" trackResize={typeof ResizeObserver === "undefined"} center={start} zoom={position ? 17 : 13}
      maxZoom={19} zoomControl={false} zoomAnimation={false} scrollWheelZoom={false}>
      <TileLayer attribution={attribution} url={tileUrl} maxZoom={19} />
      <PickPosition {...controls} />
      <Crosshair className="position-target" aria-hidden="true" size={36} strokeWidth={2.5} />
    </MapContainer>
  );
}
