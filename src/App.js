// src/App.js
import React, { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.heat";
import "./index.css";

// (Optional) CRA marker icon fix
delete L.Icon.Default?.prototype?._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  iconUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

const API_URL = "https://5bp0eh5901.execute-api.us-west-2.amazonaws.com/top-intersections";
const DEFAULT_CENTER = [33.4484, -112.074];
const DEFAULT_ZOOM = 11;

function FitBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    const valid = (points || []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (valid.length === 0) return;
    const bounds = L.latLngBounds(valid.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds.pad(0.2), { animate: false });
  }, [points, map]);
  return null;
}

function HeatLayer({ points }) {
  const map = useMap();
  useEffect(() => {
    const heatPoints = (points || [])
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
      .map((p) => [p.lat, p.lng, 1.0]);
    const layer = L.heatLayer(heatPoints, { radius: 22, blur: 18, maxZoom: 18 });
    layer.addTo(map);
    return () => map.removeLayer(layer);
  }, [points, map]);
  return null;
}

export default function App() {
  const [city, setCity] = useState("Phoenix, AZ");
  const [mode, setMode] = useState("live");     // 'live' | 'history'
  const [category, setCategory] = useState("");  // "" (all) | "1" (accidents) | "8,9" (closures+work)
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [lastUrl, setLastUrl] = useState("");

  const [heatOn, setHeatOn] = useState(true);

  const url = useMemo(() => {
    const u = new URL(API_URL);
    u.searchParams.set("city", city);

    if (mode === "history") {
      u.searchParams.set("historyDays", "30");
      if (category) u.searchParams.set("categoryFilter", category); // e.g., '1' for accidents-only last 30d
    } else {
      u.searchParams.set("timeValidityFilter", "present,future");   // live/planned
      if (category) u.searchParams.set("categoryFilter", category); // allow live filter, too
    }

    u.searchParams.set("limit", "2000");
    u.searchParams.set("_ts", String(Date.now()));
    return u.toString();
  }, [city, mode, category]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLastUrl(url);
      try {
        const res = await fetch(url);
        const data = await res.json();
        if (!cancelled) {
          const items = Array.isArray(data?.items) ? data.items : [];
          const pts = items
            .map((d) => ({ lat: Number(d?.lat), lng: Number(d?.lng) }))
            .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
          setPoints(pts);
        }
      } catch {
        if (!cancelled) setPoints([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [url]);

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      <aside style={{ width: 360, padding: 16, borderRight: "1px solid #eee", background: "#fafafa" }}>
        <h2 style={{ marginTop: 0 }}>🚨 Accident / Incident Heatmap</h2>

        <label style={{ fontSize: 12, color: "#666" }}>City</label>
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="e.g., Phoenix, AZ"
          style={{ width: "100%", padding: 10, borderRadius: 8, border: "1px solid #ddd", marginBottom: 12 }}
        />

        {/* Mode */}
        <div style={{ marginBottom: 10 }}>
          <strong>Mode</strong>
          <div style={{ display: "flex", gap: 12, marginTop: 6 }}>
            <label><input type="radio" name="mode" checked={mode==="live"} onChange={()=>setMode("live")} /> Current</label>
            <label><input type="radio" name="mode" checked={mode==="history"} onChange={()=>setMode("history")} /> Last 30 Days</label>
          </div>
        </div>

        {/* Category (works in BOTH modes now) */}
        <div style={{ marginBottom: 10 }}>
          <strong>Category</strong>
          <div style={{ display: "flex", gap: 12, marginTop: 6, flexWrap: "wrap" }}>
            <label><input type="radio" name="cat" checked={category===""} onChange={()=>setCategory("")} /> All</label>
            <label><input type="radio" name="cat" checked={category==="1"} onChange={()=>setCategory("1")} /> Accidents</label>
            <label><input type="radio" name="cat" checked={category==="8,9"} onChange={()=>setCategory("8,9")} /> Closures+Work</label>
          </div>
        </div>

        {/* Heatmap */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input type="checkbox" checked={heatOn} onChange={(e)=>setHeatOn(e.target.checked)} />
            Heatmap
          </label>
        </div>

        <div style={{ fontSize: 12, color: "#333", background: "#f6f6f6", padding: 8, borderRadius: 6, border: "1px solid #eee" }}>
          <div><strong>Points:</strong> {points.length} {loading ? " (loading…)" : ""}</div>
          <div style={{ marginTop: 6 }}><strong>Last URL:</strong> <code style={{ wordBreak: "break-all" }}>{lastUrl}</code></div>
        </div>
      </aside>

      <main style={{ flex: 1 }}>
        <MapContainer center={DEFAULT_CENTER} zoom={DEFAULT_ZOOM} style={{ height: "100%", width: "100%" }}>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
          <FitBounds points={points} />
          {heatOn && <HeatLayer points={points} />}
        </MapContainer>
      </main>
    </div>
  );
}
