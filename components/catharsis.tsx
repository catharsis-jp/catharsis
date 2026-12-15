"use client";

import dynamic from "next/dynamic";
import { AlertCircle, CarFront, Check, ClipboardPenLine, Crosshair, Navigation, Plus, RotateCw, Sparkles, Toilet as ToiletIcon, Trash2, Truck } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { deleteToilet, fetchToilets, saveToilet } from "../lib/supabase";
import {
  carParking, equipmentLabels, facilities, normalizeCar, normalizeTruck, filters, getGps, matchesFilter, statusLabels, truckParking,
  type Coordinates, type Filter, type GpsFix, type Survey, type Toilet,
} from "../lib/toilets";
import { Editor } from "./editor";
import type { MapFocus } from "./map";
import { Sheet } from "./sheet";

const MainMap = dynamic(() => import("./map").then((module) => module.MainMap), {
  ssr: false,
  loading: () => <div className="main-map grid place-items-center" role="status">地図を読み込み中…</div>,
});

function Detail({ toilet, onClose, onEdit, onDelete }: {
  toilet: Toilet;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const status = toilet.is_surveyed ? toilet.toilet_status : null;
  const chain = toilet.facility_type === "convenience" ? toilet.chain_name?.trim() : null;
  const date = toilet.updated_at ? new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Tokyo",
  }).format(new Date(toilet.updated_at)) : "記録なし";

  function rating<K extends string>(options: Record<K, string>, value: K | null) {
    return toilet.is_surveyed && value ? options[value] : "未調査";
  }

  const car = normalizeCar(toilet.car_parking);
  const truck = normalizeTruck(toilet.truck_parking);
  const rows: { label: string; icon: ReactNode; value: string; tone?: string }[] = [
    { label: "トイレ貸出", icon: <ToiletIcon size={19} />, value: rating(statusLabels, status), tone: status ?? "unknown" },
    { label: "乗用車の駐車環境", icon: <CarFront size={19} />, value: toilet.is_surveyed && toilet.car_parking && !car ? "要確認" : rating(carParking, car) },
    { label: "トラックの駐車環境", icon: <Truck size={19} />, value: toilet.is_surveyed && toilet.truck_parking && !truck ? "要確認" : rating(truckParking, truck) },
    ...(status === "ng" ? [] : [
      { label: "清潔度", icon: <Sparkles size={19} />, value: rating(equipmentLabels, toilet.cleanliness) },
    ]),
  ];

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await onDelete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "削除できませんでした。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet key={confirming ? "confirm" : "detail"} title={confirming ? "この施設を削除しますか？" : toilet.name}
      eyebrow={!confirming && (
        <div className="detail-heading">
          <span className="facility-badge">{facilities[toilet.facility_type]}</span>
          {chain && chain !== "その他" && <span>{chain}</span>}
        </div>
      )}
      onClose={confirming ? () => setConfirming(false) : onClose} busy={busy}
      footer={confirming ? (
        <div className="action-row">
          <button type="button" className="button button--outline" onClick={() => setConfirming(false)} disabled={busy}>キャンセル</button>
          <button type="button" className="button button--danger" onClick={() => void remove()} disabled={busy}>
            <Trash2 size={18} />{busy ? "削除中…" : "削除する"}
          </button>
        </div>
      ) : (
        <>
          <a className="button button--primary w-full"
            href={`https://www.google.com/maps/dir/?api=1&destination=${toilet.lat},${toilet.lng}`}
            target="_blank" rel="noopener noreferrer">
            <Navigation size={18} />Googleマップでナビ開始
          </a>
          <div className="action-row">
            <button className="button button--outline" type="button" onClick={onEdit}>
              <ClipboardPenLine size={18} />調査・編集する
            </button>
            <button className="button button--delete" type="button" onClick={() => { setError(""); setConfirming(true); }}>
              <Trash2 size={18} />削除
            </button>
          </div>
        </>
      )}>
      {confirming ? (
        <>
          <p className="confirmation-copy">「{toilet.name}」の調査情報と地図ピンが削除されます。</p>
          {error && <p role="alert" className="form-error">{error}</p>}
        </>
      ) : (
        <>
          <dl className="rating-list">
            {rows.map(({ label, icon, value, tone }) => (
              <div key={label}>
                <dt>{icon}{label}</dt>
                <dd className={tone ? `rating-badge rating-badge--${tone}` : ""}>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="detail-note"><h3>一言メモ</h3><p>{toilet.memo || "—"}</p></div>
          <p className="updated-at">最終更新 {date}</p>
        </>
      )}
    </Sheet>
  );
}

export default function Catharsis() {
  const [toilets, setToilets] = useState<Toilet[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [gps, setGps] = useState<GpsFix | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [locating, setLocating] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [fetchAttempt, setFetchAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ original: Toilet | null } | null>(null);
  const selected = toilets.find(({ id }) => id === selectedId);
  const visible = toilets.filter((toilet) => matchesFilter(toilet, filter));

  useEffect(() => {
    const controller = new AbortController();

    fetchToilets(controller.signal).then(
      (rows) => { if (!controller.signal.aborted) setToilets(rows); },
      (cause: unknown) => {
        if (!controller.signal.aborted) setLoadError(cause instanceof Error ? cause.message : "施設情報を取得できませんでした。");
      },
    ).finally(() => { if (!controller.signal.aborted) setLoading(false); });

    return () => controller.abort();
  }, [fetchAttempt]);

  useEffect(() => {
    let active = true;
    getGps().then(
      (fix) => {
        if (!active) return;
        setGps(fix);
        setFocus((previous) => previous ?? { lat: fix.lat, lng: fix.lng, revision: 1 });
      },
      (cause: Error) => { if (active) setNotice(cause.message); },
    ).finally(() => { if (active) setLocating(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 6500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
        console.warn("Service worker registration failed", error);
      });
    }
  }, []);

  function moveTo({ lat, lng }: Coordinates) {
    setFocus((previous) => ({ lat, lng, revision: (previous?.revision ?? 0) + 1 }));
  }

  async function locate() {
    setLocating(true);
    setNotice("");
    if (gps) moveTo(gps);
    try {
      const fix = await getGps(true);
      setGps(fix);
      moveTo(fix);
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "現在地を取得できませんでした。");
    } finally {
      setLocating(false);
    }
  }

  async function save(survey: Survey) {
    const row = await saveToilet(survey);
    setToilets((previous) => [...previous.filter(({ id }) => id !== row.id), row]);
    if (!matchesFilter(row, filter)) setFilter("all");
    moveTo(row);
    setEditor(null);
    setSelectedId(row.id);
    setNotice("調査を保存しました。");
  }

  async function remove(id: string) {
    await deleteToilet(id);
    setEditor(null);
    setToilets((previous) => previous.filter((row) => row.id !== id));
    setSelectedId(null);
    setNotice("施設を削除しました。");
  }

  return (
    <main className="app">
      <MainMap toilets={visible} gps={gps} focus={focus} onSelect={setSelectedId} />
      <div className="map-header">
        <nav className="filters" aria-label="地図の絞り込み">
          {(Object.keys(filters) as Filter[]).map((key) => (
            <button className="filter" type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {filter === key && <Check size={15} />}{filters[key]}
            </button>
          ))}
        </nav>
        <img className="map-logo" src="/icon-192.png" alt="かたるしす" width="40" height="40" />
        <div className="map-feedback">
          {loading ? <span className="map-count" role="status">施設を読み込み中…</span> : loadError ? (
            <div className="load-error" role="alert">
              <AlertCircle size={17} /><span>{loadError}</span>
              <button className="icon-button" type="button" aria-label="読み込みを再試行" onClick={() => {
                setLoadError("");
                setLoading(true);
                setFetchAttempt((attempt) => attempt + 1);
              }}><RotateCw size={17} /></button>
            </div>
          ) : <span className="map-count" aria-live="polite">{visible.length} 件</span>}
        </div>
      </div>
      <aside className="map-legend" aria-label="ピンの凡例">
        <span><i className="legend-dot legend-ok">✓</i>OK</span>
        <span><i className="legend-dot legend-no-ask">✓</i>声かけ不要</span>
        <span><i className="legend-dot legend-conditional">!</i>時間制限</span>
        <span><i className="legend-dot legend-ng">×</i>不可</span>
        <span><i className="legend-dot legend-unknown">?</i>未調査</span>
      </aside>
      <div className="map-actions">
        {notice && <p className="map-notice" role="status">{notice}</p>}
        <button className="icon-button locate-button" type="button" onClick={() => void locate()}
          aria-label="現在地へ戻る" title="現在地へ戻る" disabled={locating}>
          <Crosshair size={23} className={locating ? "animate-pulse" : undefined} />
        </button>
        <button className="button register-button" type="button" disabled={loading} onClick={() => setEditor({ original: null })}>
          <Plus size={23} />現場登録
        </button>
      </div>
      {editor && (
        <Editor original={editor.original} gps={gps} onFix={setGps} onSave={save} onDelete={remove} onClose={() => setEditor(null)} />
      )}
      {!editor && selected && (
        <Detail key={selected.id} toilet={selected} onClose={() => setSelectedId(null)}
          onEdit={() => setEditor({ original: selected })} onDelete={() => remove(selected.id)} />
      )}
    </main>
  );
}
