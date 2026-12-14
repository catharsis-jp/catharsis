"use client";

import dynamic from "next/dynamic";
import { LocateFixed, MapPin, Save } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  carParking, cleanliness, facilities, getGps, tokyo, toiletStatuses, truckParking,
  type Coordinates, type Survey, type Toilet,
} from "../lib/toilets";
import type { MapFocus } from "./map";
import { Sheet } from "./sheet";

const PositionMap = dynamic(() => import("./map").then((module) => module.PositionMap), {
  ssr: false,
  loading: () => <div className="position-map grid place-items-center">地図を読み込み中…</div>,
});

const nameChips = ["セブン-イレブン ", "ファミリーマート ", "ローソン ", "ミニストップ ", "デイリーヤマザキ ", "公衆トイレ"];

function Choices<K extends string>({ name, label, options, value, onChange }: {
  name: string;
  label: string;
  options: Record<K, string>;
  value: K | null;
  onChange: (value: K) => void;
}) {
  const keys = Object.keys(options) as K[];

  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className={keys.length === 4 ? "segments segments--four" : "segments"}>
        {keys.map((key) => (
          <label key={key} className="segment">
            <input type="radio" name={name} value={key} checked={key === value}
              required onChange={() => onChange(key)} />
            <span>{options[key]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Editor({ original, gps, onFix, onClose, onSave }: {
  original: Toilet | null;
  gps: Coordinates | null;
  onFix: (fix: Awaited<ReturnType<typeof getGps>>) => void;
  onClose: () => void;
  onSave: (survey: Survey) => Promise<void>;
}) {
  const [position, setPosition] = useState<Coordinates | null>(original ?? gps);
  const [start] = useState<Coordinates>(original ?? gps ?? tokyo);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [facility, setFacility] = useState<Toilet["facility_type"]>(original?.facility_type ?? "convenience");
  const [name, setName] = useState(original?.name ?? "");
  const [toilet, setToilet] = useState<Toilet["toilet_status"]>(original?.toilet_status
    ?? (original?.facility_type === "public_toilet" && !original.is_surveyed ? "ok" : null));
  const [car, setCar] = useState(original?.car_parking ?? null);
  const [truck, setTruck] = useState(original?.truck_parking ?? null);
  const [clean, setClean] = useState(original?.cleanliness ?? null);
  const [memo, setMemo] = useState(original?.memo ?? "");
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [error, setError] = useState("");
  const pendingSave = useRef(false);
  const manualPosition = useRef(Boolean(original));
  const id = useRef(original?.id);
  const nameInput = useRef<HTMLInputElement>(null);
  const positionPanel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (gps && !manualPosition.current) {
      setPosition(gps);
      setFocus((previous) => ({ ...gps, revision: (previous?.revision ?? 0) + 1 }));
    }
  }, [gps]);

  function changePosition(next: Coordinates) {
    manualPosition.current = true;
    setPosition(next);
    setLocationError("");
  }

  async function refreshPosition() {
    setLocating(true);
    setLocationError("");
    try {
      const next = await getGps(true);
      changePosition(next);
      setFocus((previous) => ({ ...next, revision: (previous?.revision ?? 0) + 1 }));
      onFix(next);
    } catch (cause) {
      setLocationError(cause instanceof Error ? cause.message : "現在地を取得できませんでした。");
    } finally {
      setLocating(false);
    }
  }

  function addName(text: string) {
    setName((previous) => {
      const separator = previous && !/\s$/.test(previous) ? " " : "";
      return previous + separator + text;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingSave.current) return;
    if (!name.trim()) {
      setError("店名・施設名を入力してください。");
      nameInput.current?.focus();
      return;
    }
    if (!position) {
      setLocationError("GPSを再取得するか、地図をタップして登録位置を指定してください。");
      positionPanel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    if (!toilet || !car || !truck || !clean) {
      setError("評価をすべて選択してください。");
      return;
    }

    pendingSave.current = true;
    setSaving(true);
    setError("");
    try {
      id.current ??= crypto.randomUUID();
      await onSave({
        id: id.current,
        name: name.trim(),
        lat: position.lat,
        lng: position.lng,
        facility_type: facility,
        toilet_status: toilet,
        car_parking: car,
        truck_parking: truck,
        cleanliness: clean,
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
          <button className="button button--primary w-full" form="survey-form" type="submit" disabled={saving || locating}>
            <Save size={19} />{saving ? "保存中…" : "保存して完了"}
          </button>
        </>
      }>
      <form id="survey-form" className="survey-form" onSubmit={submit}>
        <Choices name="facility" label="施設種別" options={facilities} value={facility} onChange={(next) => {
          setFacility(next);
          if (next === "public_toilet") setToilet("ok");
        }} />
        <div className="field">
          <label htmlFor="facility-name">店名・施設名</label>
          <input id="facility-name" ref={nameInput} className="text-input" required value={name}
            placeholder="例：ローソン 環七沿い店" onChange={(event) => setName(event.target.value)} />
          <div className="name-chips" aria-label="施設名の入力補助">
            {nameChips.map((chip) => <button key={chip} className="chip" type="button" onClick={() => addName(chip)}>{chip.trim()}</button>)}
          </div>
        </div>
        <Choices name="toilet" label="トイレ貸出" options={toiletStatuses} value={toilet} onChange={setToilet} />
        <Choices name="car" label="乗用車停車" options={carParking} value={car} onChange={setCar} />
        <Choices name="truck" label="トラック停車" options={truckParking} value={truck} onChange={setTruck} />
        <Choices name="clean" label="清潔度" options={cleanliness} value={clean} onChange={setClean} />
        <div className="field">
          <label htmlFor="memo">一言メモ <span className="optional">任意</span></label>
          <input id="memo" className="text-input" value={memo} placeholder="例：レジでひと声かける"
            onChange={(event) => setMemo(event.target.value)} />
        </div>
        <div className="field" ref={positionPanel}>
          <div className="position-heading"><span><MapPin size={16} /> 登録位置</span>
            <button type="button" className="button button--outline" onClick={refreshPosition} disabled={locating}>
              <LocateFixed size={17} />{locating ? "取得中…" : "現在地を再取得"}
            </button>
          </div>
          <p className="field-help">{position ? "ピンをドラッグして位置を微調整できます。" : "地図をタップするか、現在地を取得してください。"}</p>
          {locationError && <p className="form-error" role="alert">{locationError}</p>}
          <PositionMap position={position} start={start} focus={focus} onChange={changePosition} />
          <p className="coordinates">{position ? `${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}` : "位置未設定"}</p>
        </div>
      </form>
    </Sheet>
  );
}
