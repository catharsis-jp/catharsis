"use client";

import dynamic from "next/dynamic";
import { Cigarette, LocateFixed, MapPin, Save } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  carParking, chains, cleanliness, facilities, normalizeCar, normalizeTruck, getGps, gpsWarning, vehicleLabels, tokyo, toiletStatuses, truckParking,
  type Coordinates, type GpsFix, type Status, type Survey, type Toilet,
} from "../lib/toilets";
import { hasNearbyPin } from "../lib/supabase";
import type { MapFocus } from "./map";
import { Sheet } from "./sheet";

const PositionMap = dynamic(() => import("./map").then((module) => module.PositionMap), {
  ssr: false,
  loading: () => <div className="position-map grid place-items-center">地図を読み込み中…</div>,
});

function blockedForPublic(status: Status | null) {
  return status === "ng" || status === "no_ask";
}

function initialStatus(original: Toilet | null): Status | null {
  const value = original?.toilet_status;
  if (value === "conditional") return null;
  if (original?.facility_type === "public_toilet" && blockedForPublic(value ?? null)) return "ok";
  return value ?? "ok";
}

function Choices<K extends string>({ name, label, options, value, onChange, disabled }: {
  name: string;
  label: string;
  disabled?: (key: K) => boolean;
  options: Record<K, string>;
  value: K | null;
  onChange: (value: K) => void;
}) {
  const keys = Object.keys(options) as K[];

  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className={name === "facility" ? "segments facility-options" : "segments"}>
        {keys.map((key) => {
          const smoking = name === "facility" && key === "smoking_area";
          return (
            <label key={key} className="segment">
              <input type="radio" name={name} value={key} checked={key === value}
                aria-label={smoking ? "喫煙所" : undefined} title={smoking ? "喫煙所" : undefined}
                disabled={disabled?.(key)} required onChange={() => onChange(key)} />
              <span>{smoking ? <Cigarette size={20} stroke="currentColor" aria-hidden="true" /> : options[key]}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Editor({ original, gps, onFix, onClose, onSave, onDelete }: {
  original: Toilet | null;
  gps: GpsFix | null;
  onFix: (fix: GpsFix) => void;
  onClose: () => void;
  onDelete: (id: string) => Promise<void>;
  onSave: (survey: Survey) => Promise<void>;
}) {
  const [position, setPosition] = useState<Coordinates | null>(original ?? gps);
  const [start] = useState<Coordinates>(original ?? gps ?? tokyo);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [facility, setFacility] = useState<Toilet["facility_type"]>(original?.facility_type ?? "convenience");
  const smoking = facility === "smoking_area";
  const [name, setName] = useState(original?.name ?? "");
  const [chain, setChain] = useState(original?.chain_name?.trim() || null);
  const [toilet, setToilet] = useState(() => initialStatus(original));
  const [car, setCar] = useState(() => normalizeCar(original?.car_parking ?? null));
  const [truck, setTruck] = useState(() => normalizeTruck(original?.truck_parking ?? null));
  const [clean, setClean] = useState<keyof typeof cleanliness | null>(
    original?.toilet_status === "ng" || original?.cleanliness === "dirty" ? null : original?.cleanliness ?? null,
  );
  const [memo, setMemo] = useState(original?.memo ?? "");
  const [moving, setMoving] = useState(false);
  const [accuracyNote, setAccuracyNote] = useState("");
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [error, setError] = useState("");
  const pendingSave = useRef(false);
  const manualRevision = useRef(0);
  const manualPosition = useRef(Boolean(original));
  const id = useRef(original?.id);
  const nameInput = useRef<HTMLInputElement>(null);
  const positionPanel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (gps && !manualPosition.current) {
      setPosition(gps);
      setAccuracyNote(gpsWarning(gps));
      setFocus((previous) => ({ ...gps, revision: (previous?.revision ?? 0) + 1 }));
    }
  }, [gps]);

  function changePosition(next: Coordinates) {
    manualPosition.current = true;
    setAccuracyNote("");
    setPosition(next);
    setLocationError("");
  }

  async function refreshPosition() {
    const revision = manualRevision.current;
    setLocating(true);
    setLocationError("");
    try {
      const next = await getGps();
      if (revision !== manualRevision.current) return;
      changePosition(next);
      setAccuracyNote(gpsWarning(next));
      setFocus((previous) => ({ ...next, revision: (previous?.revision ?? 0) + 1 }));
      onFix(next);
    } catch (cause) {
      setLocationError(cause instanceof Error ? cause.message : "現在地を取得できませんでした。");
    } finally {
      setLocating(false);
    }
  }

  async function remove() {
    if (!original || pendingSave.current || locating) return;
    if (!window.confirm(`「${original.name}」のピンを削除しますか？`)) return;
    pendingSave.current = true;
    setSaving(true);
    try {
      await onDelete(original.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "削除できませんでした。");
    } finally {
      pendingSave.current = false;
      setSaving(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingSave.current || locating || moving) return;
    if (!name.trim()) {
      setError("店名・施設名を入力してください。");
      nameInput.current?.focus();
      return;
    }
    if (!position) {
      setLocationError("現在地を取得するか、地図を動かして登録位置を指定してください。");
      positionPanel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    if (!car || !truck || (!smoking && (!toilet || (toilet !== "ng" && !clean)))) {
      setError("評価をすべて選択してください。");
      return;
    }

    pendingSave.current = true;
    setSaving(true);
    setError("");
    try {
      id.current ??= crypto.randomUUID();
      if (!original && await hasNearbyPin({ id: id.current, lat: position.lat, lng: position.lng })
        && !window.confirm("近くに登録済みのピンがあります。本当に新規追加しますか？")) return;
      await onSave({
        id: id.current,
        name: name.trim(),
        lat: position.lat,
        lng: position.lng,
        facility_type: facility,
        toilet_status: smoking ? null : toilet,
        car_parking: car,
        truck_parking: truck,
        cleanliness: smoking || toilet === "ng" ? null : clean,
        chain_name: facility === "convenience" ? chain : null,
        is_anchor: true,
        updated_by: "カタルシス",
        memo: memo.trim(),
        is_surveyed: true,
        updated_at: new Date().toISOString(),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存できませんでした。");
    } finally {
      pendingSave.current = false;
      setSaving(false);
    }
  }

  return (
    <Sheet title={original ? "調査・編集" : "現場登録"} onClose={onClose} busy={saving || locating}
      footer={
        <>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button--primary w-full" form="survey-form" type="submit" disabled={saving || locating || moving}>
            <Save size={19} />{saving ? "保存中…" : "保存して完了"}
          </button>
          {original && (
            <button type="button" className="button button--delete" disabled={saving || locating} onClick={remove}>
              このピンを削除（閉店・誤データ）
            </button>
          )}
        </>
      }>
      <form id="survey-form" className="survey-form" inert={saving} onSubmit={submit}>
        <Choices name="facility" label="施設種別" options={facilities} value={facility} onChange={(next) => {
          setFacility(next);
          if (next === "public_toilet" && blockedForPublic(toilet)) setToilet("ok");
        }} />
        {facility === "convenience" && (
          <div className="segments chains" role="group" aria-label="コンビニチェーン">
            {chains.map((item) => (
              <button type="button" key={item} aria-pressed={chain === item}
                onClick={() => setChain(chain === item ? null : item)}>{item}</button>
            ))}
          </div>
        )}
        <input id="facility-name" ref={nameInput} className="text-input" required value={name}
          aria-label="店名・施設名" placeholder="店名・施設名" onChange={(event) => setName(event.target.value)} />
        {!smoking && (
          <>
            <Choices<Status> name="toilet" label="トイレ貸出" options={toiletStatuses} value={toilet}
              disabled={(status) => facility === "public_toilet" && blockedForPublic(status)}
              onChange={(next) => {
                setToilet(next);
                if (next === "ng") setClean(null);
              }} />
            {original?.toilet_status === "conditional" && !toilet &&
              <p className="field-help">旧評価は「条件付き」です。現在の貸出条件を選択してください。</p>}
          </>
        )}
        <Choices name="car" label={vehicleLabels.car} options={carParking} value={car} onChange={setCar} />
        <Choices name="truck" label={vehicleLabels.truck} options={truckParking} value={truck} onChange={setTruck} />
        {original?.truck_parking && !truck && (
          <p className="field-help">旧データの駐車環境は要確認です。4t以上の項目を選択してください。</p>
        )}
        {!smoking && <Choices name="clean" label="清潔度（設備状態）" disabled={() => toilet === "ng"} options={cleanliness} value={clean} onChange={setClean} />}
        <div className="field">
          <label htmlFor="memo">一言メモ <span className="optional">任意</span></label>
          <input id="memo" className="text-input" value={memo} placeholder="例：レジでひと声かける"
            onChange={(event) => setMemo(event.target.value)} />
        </div>
        <div className="field" ref={positionPanel}>
          <div className="position-heading"><span><MapPin size={16} /> 登録位置</span>
            <button type="button" className="button button--outline" onClick={refreshPosition} disabled={locating || saving || moving}>
              {!original && <LocateFixed size={17} />}
              {locating ? "取得中…" : original ? "📍 現在地にピンを移動" : "現在地を再取得"}
            </button>
          </div>
          <p className="field-help">地図を動かすかタップして、中央の照準を登録位置に合わせてください。</p>
          {accuracyNote && <p className="gps-warning" role="status">{accuracyNote}</p>}
          {locationError && <p className="form-error" role="alert">{locationError}</p>}
          <PositionMap position={position} start={start} focus={focus} onChange={changePosition}
            onMoving={(active) => {
              if (active) {
                manualPosition.current = true;
                manualRevision.current++;
              }
              setMoving(active);
            }} />
          <p className="coordinates">{position ? `${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}` : "位置未設定"}</p>
        </div>
      </form>
    </Sheet>
  );
}
