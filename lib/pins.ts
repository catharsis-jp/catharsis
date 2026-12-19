import type { Toilet } from "./toilets";

type Stripes = { outline: string } & (
  | { colors: [string, string, string]; heights: [number, number, number] }
  | { colors: [string, string, string, string]; heights: [number, number, number, number] }
  | { colors: [string, string, string, string, string]; heights: [number, number, number, number, number] }
);

const brands = new Map<string, Stripes>([
  ["セブン-イレブン", { outline: "#008060", colors: ["#F58220", "#EE1C25", "#008060"], heights: [34, 33, 33] }],
  ["ファミリーマート", { outline: "#28A738", colors: ["#28A738", "#FFFFFF", "#0077B6"], heights: [44, 12, 44] }],
  ["ローソン", { outline: "#008CD6", colors: ["#008CD6", "#FFFFFF", "#FF66A3", "#FFFFFF"], heights: [50, 11, 12, 27] }],
  ["ミニストップ", {
    outline: "#0066CC",
    colors: ["#F7B500", "#FFFFFF", "#0066CC", "#FFFFFF", "#FF5500"],
    heights: [49, 6, 12, 4, 29],
  }],
]);

const badges = {
  ok: { color: "#22C55E", mark: "M-4 0l2.7 2.9L4-3" },
  no_ask: { color: "#0077B6", mark: "M-4 0l2.7 2.9L4-3" },
  time_limited: { color: "#EAB308", mark: "M0-4V0.7M0 4v.1" },
  ng: { color: "#EF4444", mark: "M-3.2-3.2l6.4 6.4M3.2-3.2l-6.4 6.4" },
  conditional: { color: "#EAB308", mark: "M0-4V0.7M0 4v.1" },
  unknown: { color: "#9CA3AF", mark: "M-2.6-2.3C-2.4-5.4 3-5.1 2.6-2.1C2.4-.4 0-.5 0 1M0 4v.1" },
};

// The 26 × 34 body ends at Leaflet's existing anchor [21, 45].
const drop = "M21 45C17 40 8 31 8 24a13 13 0 1 1 26 0c0 7-9 16-13 21Z";

// Clip the centered stroke to the original silhouette. The white rim covers
// its outer 0.9px, leaving 2.3px of brand color on the inside.
const rimWidth = 1.8;
const innerWidth = 2.3;
const outlineWidth = rimWidth + 2 * innerWidth;

function palette(pin?: Toilet): string | Stripes {
  if (!pin) return "#00634F";
  if (pin.facility_type === "public_toilet") return "#0D9488";
  if (pin.facility_type === "commercial") return "#7C3AED";
  return brands.get(pin.chain_name?.trim() ?? "") ?? "#475569";
}

function body(fill: string | Stripes) {
  if (typeof fill === "string") return `<path d="${drop}" fill="${fill}"/>`;

  // Clip overlapping layers locally, without shared SVG IDs or seams between bands.
  const layers = [];
  let percent = 0;
  for (let index = 0; index < fill.colors.length - 1; index++) {
    percent += fill.heights[index];
    const edge = 11 + 34 * percent / 100;
    layers.push(`<svg width="48" height="${edge}" style="overflow:hidden;filter:none">
      <path d="${drop}" fill="${fill.colors[index]}"/>
    </svg>`);
  }
  const bottom = fill.colors[fill.colors.length - 1];
  return `<path d="${drop}" fill="${bottom}"/>${layers.reverse().join("")}`;
}

function statusBadge(pin: Toilet) {
  if (pin.facility_type === "smoking_area") return "";
  const status = pin.is_surveyed ? pin.toilet_status : null;
  const { color, mark } = badges[status ?? "unknown"] ?? badges.unknown;
  return `<g transform="translate(34 13)" style="filter:drop-shadow(0 1px 1px #0004)">
    <circle r="8.1" fill="${color}" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="${mark}" transform="scale(1.1)" fill="none" stroke="#FFFFFF" stroke-width="2.2"
      stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}

function pinBody(pin?: Toilet): string {
  if (pin?.facility_type === "smoking_area") {
    return `<path d="${drop}" fill="#6B4423" stroke="#FFFFFF" stroke-width="${rimWidth}" stroke-linejoin="round"/>
    <circle cx="21" cy="24" r="5.2" fill="#FF3B30"/>`;
  }
  const chain = pin?.chain_name?.trim();
  if (pin?.facility_type === "convenience" && (chain === "デイリーヤマザキ" || chain === "daily_yamazaki")) {
    const clipId = "daily-drop-" + (pin.id || "preview").replace(/[^a-zA-Z0-9_-]/g, "");
    return `<defs><clipPath id="${clipId}"><path d="${drop}"/></clipPath></defs>
    <path d="${drop}" fill="#E60012"/>
    <g clip-path="url(#${clipId})">
      <rect x="8" y="36.6" width="26" height="2.04" fill="#FFFFFF"/>
      <path d="${drop}" fill="none" stroke="#E60012" stroke-width="3.1" stroke-linejoin="round"/>
      <circle cx="21" cy="24" r="9.6" fill="#FFF100"/>
      <circle cx="21" cy="24" r="4.95" fill="#FFFFFF" stroke="#000000" stroke-width="1.5"/>
    </g>
    <path d="${drop}" fill="none" stroke="#FFFFFF" stroke-width="0.8" stroke-linejoin="round"/>`;
  }

  const fill = palette(pin);
  const outline = typeof fill === "string" ? fill : fill.outline;
  return `${body(fill)}
    <path d="${drop}" fill="none" stroke="${outline}" stroke-width="${outlineWidth}"
      stroke-linejoin="round" style="clip-path:path('${drop}')"/>
    <path d="${drop}" fill="none" stroke="#FFFFFF" stroke-width="${rimWidth}" stroke-linejoin="round"/>
    <circle cx="21" cy="24" r="5.2" fill="#FFFFFF" stroke="${outline}" stroke-width="1.8"/>`;
}

export function pinSvg(pin?: Toilet): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="54" height="56"
    viewBox="0 0 54 56" style="overflow:visible;filter:drop-shadow(0 2px 3px rgba(15, 23, 42, 0.35))">
    ${pinBody(pin)}
    ${pin ? statusBadge(pin) : ""}
  </svg>`;
}
