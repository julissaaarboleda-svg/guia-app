// Map tiles for every map in Guía. CARTO's free tiles now need an API key (they show an
// "API KEY" watermark instead of the map), so maps use OpenStreetMap's own tiles, softened
// with MAP_TILE_FILTER to sit with the linen and stone colors.
export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = "© OpenStreetMap";
export const TILE_MAX_ZOOM = 19;
export const tileUrl = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
// Muted, warm: less color, a little sepia. Kept light so the map stays crisp on phones.
export const MAP_TILE_FILTER = "grayscale(.4) sepia(.16) saturate(.95) contrast(.98)";
