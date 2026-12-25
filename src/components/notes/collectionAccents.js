export const COLLECTION_ACCENTS = {
  sage: "#7D8A53",
  mauve: "#A77C81",
  sand: "#A7773F",
  charcoal: "#3A352F",
};

export const accentHex = (key) => COLLECTION_ACCENTS[key] || COLLECTION_ACCENTS.sand;