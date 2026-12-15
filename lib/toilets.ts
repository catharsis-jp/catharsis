export const facilities = {
  convenience: "コンビニ",
  commercial: "商業施設",
  public_toilet: "公衆便所",
} as const;

export const chains = [
  "セブン-イレブン", "ファミリーマート", "ローソン",
  "ミニストップ", "デイリーヤマザキ", "その他",
] as const;

export const toiletStatuses = {
  ok: "貸出OK",
  no_ask: "声かけ不要",
  time_limited: "時間制限あり",
  ng: "貸出不可",
} as const;

export const carParking = {
  parking: "駐車場あり",
  shoulder: "路肩停車OK",
  difficult: "停車困難",
} as const;

export const truckParking = {
  large_lot: "大駐車場あり",
  wide_shoulder: "路肩余裕あり",
  selective: "場所選べば可",
  difficult: "停車困難",
} as const;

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
  truck: "トラック停車可",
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
  car_parking: keyof typeof carParking | null;
  truck_parking: keyof typeof truckParking | null;
  cleanliness: keyof typeof equipmentLabels | null;
  memo: string | null;
  is_surveyed: boolean;
  updated_at: string | null;
};

export type Survey = Toilet & {
  toilet_status: Status;
  car_parking: NonNullable<Toilet["car_parking"]>;
  truck_parking: NonNullable<Toilet["truck_parking"]>;
  cleanliness: keyof typeof cleanliness | null;
  updated_by: "カタルシス";
  is_anchor: true;
  is_surveyed: true;
  updated_at: string;
};

export type Coordinates = { lat: number; lng: number };
export type GpsFix = Coordinates & { accuracy: number };
export const tokyo = { lat: 35.686, lng: 139.658 };

export function canStopTruck(toilet: Toilet) {
  return toilet.is_surveyed && toilet.truck_parking !== null && toilet.truck_parking !== "difficult";
}

export function matchesFilter(toilet: Toilet, filter: Filter) {
  switch (filter) {
    case "all": return true;
    case "ok": return toilet.is_surveyed && (toilet.toilet_status === "ok" || toilet.toilet_status === "no_ask");
    case "truck": return canStopTruck(toilet);
    case "unsurveyed": return !toilet.is_surveyed;
    default: return toilet.facility_type === filter;
  }
}

export function getGps(fresh = false): Promise<GpsFix> {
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
      { enableHighAccuracy: true, timeout: 10000, maximumAge: fresh ? 0 : 30000 },
    );
  });
}
