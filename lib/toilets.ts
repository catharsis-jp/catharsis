export const facilities = {
  convenience: "コンビニ",
  commercial: "商業施設",
  public_toilet: "公衆便所",
  smoking_area: "喫煙所",
} as const;

export const chains = [
  "セブン-イレブン", "ファミリーマート", "ローソン",
  "ミニストップ", "デイリーヤマザキ", "その他",
] as const;

export const toiletStatuses = {
  ok: "貸出OK",
  no_ask: "声かけ不要",
  time_limited: "注意あり／時間制限",
  ng: "貸出不可",
} as const;

export const vehicleLabels = {
  car: "乗用車・2tトラック（標準）",
  truck: "中型・大型トラック（4t〜）",
} as const;

export const carParking = {
  parking: "専用Pあり",
  shoulder: "路肩余裕あり",
  difficult: "停車困難",
} as const;

export const truckParking = {
  large_lot: "大型Pあり",
  four_ton_lot: "4tPあり",
  wide_shoulder: "路肩余裕あり",
  difficult: "停車困難",
} as const;

type CarParking = keyof typeof carParking;
type TruckParking = keyof typeof truckParking;

function parkingReader<K extends string>(options: Record<K, string>, aliases: Record<string, K>) {
  const lookup = new Map<string, K>();
  for (const code of Object.keys(options) as K[]) {
    lookup.set(code, code);
    lookup.set(options[code].toLowerCase(), code);
  }
  for (const label of Object.keys(aliases)) lookup.set(label, aliases[label]);

  return (value: string | null): K | null => {
    if (!value) return null;
    const key = value.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    return lookup.get(key) ?? null;
  };
}

export const normalizeCar = parkingReader<CarParking>(carParking, {
  "駐車場あり": "parking",
  "路上可": "shoulder",
  "路上注意": "shoulder",
  "路肩停車ok": "shoulder",
  "不可": "difficult",
});

export const normalizeTruck = parkingReader<TruckParking>(truckParking, {
  "大駐車場あり": "large_lot",
  "大型可": "large_lot",
  "4t可": "four_ton_lot",
  "路上可": "wide_shoulder",
  "路上注意": "wide_shoulder",
  "路肩停車ok": "wide_shoulder",
  "不可": "difficult",
});

export const cleanliness = {
  clean: "きれい",
  normal: "ふつう",
  basic: "和式/最低限",
} as const;

export const statusLabels = { ...toiletStatuses, conditional: "条件付き（旧）" };
export const equipmentLabels = { ...cleanliness, dirty: "汚い・注意（旧）" };
export type Status = keyof typeof toiletStatuses;

export const filters = {
  all: "すべて",
  ok: "トイレOKのみ",
  car: "乗用車・2t標準 P・路肩",
  truck: "4t以上 P・路肩",
  convenience: "コンビニ",
  public_toilet: "公衆便所",
  unsurveyed: "未調査のみ",
} as const;

export type Filter = keyof typeof filters;
export type Toilet = {
  id: string;
  facility_type: keyof typeof facilities;
  name: string;
  chain_name: string | null;
  updated_by: string | null;
  is_anchor: boolean | null;
  lat: number;
  lng: number;
  toilet_status: keyof typeof statusLabels | null;
  car_parking: string | null;
  truck_parking: string | null;
  cleanliness: keyof typeof equipmentLabels | null;
  memo: string | null;
  is_surveyed: boolean;
  updated_at: string | null;
};

export type Survey = Toilet & {
  toilet_status: Status | null;
  car_parking: CarParking;
  truck_parking: TruckParking;
  cleanliness: keyof typeof cleanliness | null;
  updated_by: "カタルシス";
  is_anchor: true;
  is_surveyed: true;
  updated_at: string;
};

export type Coordinates = { lat: number; lng: number };
export type GpsFix = Coordinates & { accuracy: number };
export const tokyo = { lat: 35.686, lng: 139.658 };

function hasParkingSpace(toilet: Toilet, filter: "car" | "truck") {
  const parking = filter === "car" ? normalizeCar(toilet.car_parking) : normalizeTruck(toilet.truck_parking);
  return toilet.is_surveyed && parking !== null && parking !== "difficult";
}

export function matchesFilter(toilet: Toilet, filter: Filter) {
  switch (filter) {
    case "all": return true;
    case "ok": return toilet.facility_type !== "smoking_area" && toilet.is_surveyed && (toilet.toilet_status === "ok" || toilet.toilet_status === "no_ask");
    case "car":
    case "truck": return hasParkingSpace(toilet, filter);
    case "unsurveyed": return !toilet.is_surveyed;
    default: return toilet.facility_type === filter;
  }
}

export function gpsWarning(fix: GpsFix) {
  return fix.accuracy > 150
    ? `GPS精度が低めです（約${Math.round(fix.accuracy)}m）。地図で位置を確認してください。`
    : "";
}

export function getGps(): Promise<GpsFix> {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext || !navigator.geolocation) {
      reject(new Error("位置情報にはHTTPSまたはlocalhostが必要です。"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }),
      ({ code }) => reject(new Error(code === 1
        ? "ブラウザの設定で位置情報を許可してください。"
        : "現在地を取得できませんでした。もう一度お試しください。")),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  });
}
