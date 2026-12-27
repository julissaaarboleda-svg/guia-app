// Map tiles for every map in Guía. CARTO's free tiles now need an API key (they show an
// "API KEY" watermark instead of the map), so maps use OpenStreetMap's own tiles, softened
// with MAP_TILE_FILTER to sit with the linen and stone colors.
export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = "© OpenStreetMap";
export const TILE_MAX_ZOOM = 19;
export const tileUrl = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
// Calm and warm: mostly gray with a touch of sepia, low contrast and a little lighter, so streets
// and labels sit back and the charcoal pins stand out.
export const MAP_TILE_FILTER = "grayscale(.85) sepia(.14) contrast(.82) brightness(1.07)";
