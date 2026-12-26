import { useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { loadLeaflet } from "@/components/travel/memories/TripRouteMap";
import { TILE_URL, TILE_ATTRIBUTION, TILE_MAX_ZOOM, MAP_TILE_FILTER } from "@/lib/mapTiles";
import { cityOf } from "@/lib/places";

// The map at the top of Saved Places.
// - Opens on the city with the most places; chips switch city, "All" shows everything.
// - Pins close together become a number; tap it to zoom in.
// - Places saved before the map existed (or with a bad 0,0 pin) are looked up once in
//   the background and the result is saved on the place through onCoords.
const asked = new Set(); // ids already looked up this session, found or not
// A pin counts only if it's a real spot and we know where the place is. A name alone
// (no address, no Google id) can match a same-named place on another continent.
const known = (p) => !!(p.place_id || String(p.address || "").trim());
const hasPin = (p) => {
  const lat = +p.lat, lng = +p.lng;
  return known(p) && p.lat != null && p.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && !(Math.abs(lat) < 0.5 && Math.abs(lng) < 0.5);
};
const km = (a, b) => {
  const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
// Drop pins that sit far away from the other places in the same city (a wrong match).
function goodPins(list) {
  const byCity = new Map();
  for (const p of list) { const c = cityOf(p.address); if (!c) continue; if (!byCity.has(c)) byCity.set(c, []); byCity.get(c).push(p); }
  const bad = new Set();
  for (const ps of byCity.values()) {
    if (ps.length < 3) continue;
    const mid = { lat: median(ps.map((p) => +p.lat)), lng: median(ps.map((p) => +p.lng)) };
    for (const p of ps) if (km(mid, { lat: +p.lat, lng: +p.lng }) > 150) bad.add(p.id);
  }
  return list.filter((p) => !bad.has(p.id));
}
const CLUSTER_PX = 38;

export default function SavedPlacesMap({ places, onOpen, onCoords, onCity }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const LRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const pinned = useMemo(() => goodPins(places.filter(hasPin)), [places]);

  // Cities, most places first. Places without a city go under "Other".
  const cities = useMemo(() => {
    const n = new Map();
    for (const p of pinned) { const c = cityOf(p.address) || "Other"; n.set(c, (n.get(c) || 0) + 1); }
    return [...n.entries()].sort((a, b) => (a[0] === "Other") - (b[0] === "Other") || b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [pinned]);
  const [city, setCity] = useState(null); // null = not chosen yet → top city
  const shown = city || (cities.length > 1 ? cities[0][0] : "All");
  const inView = useMemo(() => (shown === "All" ? pinned : pinned.filter((p) => (cityOf(p.address) || "Other") === shown)), [pinned, shown]);

  // Look up pins for places that don't have a good one yet.
  useEffect(() => {
    const need = places.filter((p) => known(p) && !hasPin(p) && !asked.has(p.id)).slice(0, 40);
    if (!need.length) return;
    need.forEach((p) => asked.add(p.id));
    base44.integrations.Core.PlacesGeo({ places: need.map((p) => ({ id: p.id, place_id: p.place_id || "", name: p.name || "", address: p.address || "" })) })
      .then(({ coords }) => { if (coords && Object.keys(coords).length) onCoords?.(coords); })
      .catch(() => {});
  }, [places, onCoords]);

  // Create the map once.
  useEffect(() => {
    let alive = true;
    loadLeaflet().then((L) => {
      if (!alive || !box.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(box.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false });
      L.tileLayer(TILE_URL, { maxZoom: TILE_MAX_ZOOM, attribution: TILE_ATTRIBUTION, detectRetina: true }).addTo(map);
      L.control.zoom({ position: "topright" }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setReady(true);
    }).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, []);
  useEffect(() => () => { mapRef.current?.remove(); mapRef.current = null; }, []);

  // Draw pins, grouping the ones that sit on top of each other at this zoom.
  const draw = () => {
    const L = LRef.current, map = mapRef.current, layer = layerRef.current;
    if (!L || !map || !layer) return;
    layer.clearLayers();
    const groups = [];
    for (const p of pinned) {
      const pt = map.latLngToLayerPoint([+p.lat, +p.lng]);
      const g = groups.find((x) => Math.abs(x.pt.x - pt.x) < CLUSTER_PX && Math.abs(x.pt.y - pt.y) < CLUSTER_PX);
      if (g) g.list.push(p); else groups.push({ pt, list: [p] });
    }
    for (const g of groups) {
      if (g.list.length === 1) {
        const p = g.list[0];
        const m = L.circleMarker([+p.lat, +p.lng], { radius: 7, color: "#FFFFFF", weight: 2.5, fillColor: p.visited ? "#8F7E74" : "#A7773F", fillOpacity: 1 });
        const tip = document.createElement("button");
        tip.type = "button";
        tip.textContent = p.name || "Place";
        tip.style.cssText = "font:500 12.5px Inter,sans-serif;color:#3A352F;background:none;border:0;padding:0;cursor:pointer";
        tip.onclick = () => onOpen?.(p);
        m.bindPopup(tip, { closeButton: false, offset: [0, -4] });
        m.addTo(layer);
      } else {
        const lat = g.list.reduce((s, p) => s + +p.lat, 0) / g.list.length;
        const lng = g.list.reduce((s, p) => s + +p.lng, 0) / g.list.length;
        const size = g.list.length > 9 ? 34 : 30;
        const icon = L.divIcon({
          className: "",
          iconSize: [size, size],
          html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:#3A352F;border:2.5px solid #fff;color:#FAF9F6;font:500 13px Inter,sans-serif;display:flex;align-items:center;justify-content:center;box-sizing:border-box">${g.list.length}</div>`,
        });
        const m = L.marker([lat, lng], { icon, keyboard: true, title: `${g.list.length} places` });
        m.on("click", () => {
          const b = L.latLngBounds(g.list.map((p) => [+p.lat, +p.lng]));
          if (b.getNorthEast().equals(b.getSouthWest())) map.setView(b.getCenter(), Math.min(map.getZoom() + 3, 18));
          else map.fitBounds(b, { padding: [36, 36], maxZoom: 18 });
        });
        m.addTo(layer);
      }
    }
  };
  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    const on = () => drawRef.current();
    map.on("zoomend", on);
    return () => { map.off("zoomend", on); };
  }, [ready]);

  // Fit the chosen city (or everything), then draw.
  const viewKey = inView.map((p) => `${p.id}:${p.lat},${p.lng}`).join("|");
  const pinKey = pinned.map((p) => `${p.id}:${p.lat},${p.lng},${p.visited ? 1 : 0}`).join("|");
  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    const pts = inView.map((p) => [+p.lat, +p.lng]);
    if (pts.length === 1) map.setView(pts[0], 14, { animate: false });
    else if (pts.length > 1) map.fitBounds(pts, { padding: [28, 28], maxZoom: 15, animate: false });
    setTimeout(() => { map.invalidateSize(); drawRef.current(); }, 0);
  }, [ready, viewKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready) drawRef.current(); }, [ready, pinKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed || places.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {cities.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
          {[...cities, ["All", pinned.length]].map(([c, n]) => (
            <button key={c} type="button" onClick={() => { setCity(c); onCity?.(c); }} aria-pressed={shown === c}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-[12px] border ${shown === c ? "bg-[#3A352F] border-[#3A352F] text-[#FAF9F6]" : "border-border text-muted-foreground bg-card"}`}>
              {c === "All" ? "All" : `${c} · ${n}`}
            </button>
          ))}
        </div>
      )}
      <div data-tour="places-map" className="guia-places-map relative isolate rounded-2xl overflow-hidden border border-border/60 bg-[#EFEBE6]" style={{ height: 230 }}>
        <style>{`.guia-places-map .leaflet-tile-pane{filter:${MAP_TILE_FILTER}}.guia-places-map .leaflet-control-attribution{font-size:9px;background:rgba(250,249,246,.85);color:#8F7E74}.guia-places-map .leaflet-control-attribution a{color:#8F7E74}.guia-places-map .leaflet-control-zoom{border:0;box-shadow:0 1px 4px rgba(58,53,47,.12);border-radius:10px;overflow:hidden;margin:8px}.guia-places-map .leaflet-control-zoom a{width:26px;height:26px;line-height:26px;font-size:15px;color:#3A352F;background:#FAF9F6;border-color:#E8E2DA}`}</style>
        <div ref={box} className="absolute inset-0 z-0" aria-label={`Map of ${inView.length} saved ${inView.length === 1 ? "place" : "places"}${shown !== "All" ? ` in ${shown}` : ""}`} role="img" />
        {pinned.length === 0 && (
          <p className="absolute inset-0 flex items-center justify-center text-[12px] text-muted-foreground z-[1] pointer-events-none">Finding your places on the map…</p>
        )}
      </div>
    </div>
  );
}
