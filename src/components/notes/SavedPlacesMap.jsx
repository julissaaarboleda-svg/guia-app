import { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { loadLeaflet } from "@/components/travel/memories/TripRouteMap";
import { TILE_URL, TILE_ATTRIBUTION, TILE_MAX_ZOOM, MAP_TILE_FILTER } from "@/lib/mapTiles";

// A small map of saved places at the top of Saved Places. Places saved before
// the map existed have no pin yet: they're looked up once (in the background)
// and the result is saved on the place through onCoords.
const asked = new Set(); // ids already looked up this session, found or not

export default function SavedPlacesMap({ places, onOpen, onCoords }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const pinned = places.filter((p) => Number.isFinite(+p.lat) && Number.isFinite(+p.lng));

  // Look up pins for places that don't have one yet.
  useEffect(() => {
    const need = places.filter((p) => !(Number.isFinite(+p.lat) && Number.isFinite(+p.lng)) && !asked.has(p.id) && (p.place_id || p.address || p.name)).slice(0, 40);
    if (!need.length) return;
    need.forEach((p) => asked.add(p.id));
    base44.integrations.Core.PlacesGeo({ places: need.map((p) => ({ id: p.id, place_id: p.place_id || "", name: p.name || "", address: p.address || "" })) })
      .then(({ coords }) => { if (coords && Object.keys(coords).length) onCoords?.(coords); })
      .catch(() => {});
  }, [places, onCoords]);

  // Draw the map and pins.
  useEffect(() => {
    let alive = true;
    loadLeaflet().then((L) => {
      if (!alive || !box.current) return;
      if (!mapRef.current) {
        mapRef.current = L.map(box.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false });
        L.tileLayer(TILE_URL, { maxZoom: TILE_MAX_ZOOM, attribution: TILE_ATTRIBUTION }).addTo(mapRef.current);
        L.control.zoom({ position: "topright" }).addTo(mapRef.current);
        layerRef.current = L.layerGroup().addTo(mapRef.current);
      }
      const layer = layerRef.current;
      layer.clearLayers();
      const pts = pinned.map((p) => {
        const m = L.circleMarker([+p.lat, +p.lng], { radius: 7, color: "#FFFFFF", weight: 2.5, fillColor: p.visited ? "#8F7E74" : "#A7773F", fillOpacity: 1 });
        const tip = document.createElement("button");
        tip.type = "button";
        tip.textContent = p.name || "Place";
        tip.style.cssText = "font:500 12.5px Inter,sans-serif;color:#3A352F;background:none;border:0;padding:0;cursor:pointer";
        tip.onclick = () => onOpen?.(p);
        m.bindPopup(tip, { closeButton: false, offset: [0, -4] });
        m.addTo(layer);
        return [+p.lat, +p.lng];
      });
      if (pts.length === 1) mapRef.current.setView(pts[0], 14);
      else if (pts.length > 1) mapRef.current.fitBounds(pts, { padding: [22, 22], maxZoom: 14 });
      setTimeout(() => mapRef.current?.invalidateSize(), 0);
    }).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [pinned.map((p) => `${p.id}:${p.lat},${p.lng},${p.visited ? 1 : 0}`).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { mapRef.current?.remove(); mapRef.current = null; }, []);

  if (failed || places.length === 0) return null;
  return (
    <div data-tour="places-map" className="guia-places-map relative isolate rounded-2xl overflow-hidden border border-border/60 bg-[#EFEBE6]" style={{ height: 200 }}>
      {/* Softer map colors, closer to Guía's ivory. */}
      <style>{`.guia-places-map .leaflet-tile-pane{filter:${MAP_TILE_FILTER}}.guia-places-map .leaflet-control-attribution{font-size:9px;background:rgba(250,249,246,.85);color:#8F7E74}.guia-places-map .leaflet-control-attribution a{color:#8F7E74}.guia-places-map .leaflet-control-zoom{border:0;box-shadow:0 1px 4px rgba(58,53,47,.12);border-radius:10px;overflow:hidden;margin:8px}.guia-places-map .leaflet-control-zoom a{width:26px;height:26px;line-height:26px;font-size:15px;color:#3A352F;background:#FAF9F6;border-color:#E8E2DA}`}</style>
      <div ref={box} className="absolute inset-0 z-0" aria-label={`Map of ${pinned.length} saved ${pinned.length === 1 ? "place" : "places"}`} role="img" />
      {pinned.length === 0 && (
        <p className="absolute inset-0 flex items-center justify-center text-[12px] text-muted-foreground z-[1] pointer-events-none">Finding your places on the map…</p>
      )}
    </div>
  );
}
