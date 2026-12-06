// Store sections for grocery lists, and a starter list to pick from.
// Sorting uses this word list (no AI), so it's instant and free.

export const AISLES = [
  { id: "produce", label: "Produce", color: "#7D8A53" },
  { id: "dairy", label: "Dairy and eggs", color: "#A7773F" },
  { id: "meat", label: "Meat and seafood", color: "#A77C81" },
  { id: "bakery", label: "Bakery", color: "#B08A5B" },
  { id: "pantry", label: "Pantry", color: "#7A716A" },
  { id: "frozen", label: "Frozen", color: "#6F7D8C" },
  { id: "drinks", label: "Drinks", color: "#8C6F5A" },
  { id: "household", label: "Household", color: "#5A524B" },
  { id: "other", label: "Other", color: "#9A9088" },
];

const WORDS = {
  frozen: "frozen|ice cream|popsicle|frozen pizza|tater tots|frozen peas",
  produce: "apple|banana|avocado|onion|garlic|tomato|potato|sweet potato|lettuce|spinach|kale|arugula|cabbage|carrot|celery|cucumber|zucchini|squash|bell pepper|red pepper|green pepper|yellow pepper|jalape|chile|chili pepper|serrano|poblano|broccoli|cauliflower|mushroom|corn on|lemon|lime|orange|grapefruit|berr|strawberr|blueberr|raspberr|grape|melon|watermelon|pineapple|mango|papaya|peach|pear|plum|cherr|kiwi|cilantro|parsley|basil|mint|dill|rosemary|thyme|sage|chive|scallion|green onion|shallot|leek|ginger|herb|salad|greens|asparagus|green bean|eggplant|beet|radish|plantain|yuca|tomatillo|fruit|vegetable|veggie",
  dairy: "milk(?! chocolate)|evaporated milk|condensed milk|cream(?! of)|heavy cream|half.and.half|sour cream|cream cheese|cheese|cheddar|mozzarella|parmesan|parmigiano|gruy|colby|monterey|feta|ricotta|queso|brie|goat cheese|butter(?!nut|milk biscuit)|yogurt|yoghurt|egg(?!plant| noodle)|kefir|cottage",
  meat: "chicken|drumstick|thigh|breast|wing|beef|steak|ground beef|ground turkey|turkey|pork|bacon|ham|sausage|chorizo|salami|pepperoni|prosciutto|lamb|veal|ribs|brisket|meatball|hot dog|fish|salmon|tuna steak|tilapia|cod|shrimp|prawn|crab|lobster|scallop|mussel|clam|seafood|deli meat",
  bakery: "bread|baguette|bagel|bun|roll(?!ed oats)|tortilla|pita|naan|croissant|muffin|cake|pastry|english muffin|sourdough|brioche|arepa",
  drinks: "water|sparkling|soda|juice|coffee|tea(?!spoon)|kombucha|wine|beer|tequila|vodka|rum|whiskey|gatorade|lemonade|coconut water|almond milk|oat milk|soy milk",
  household: "paper towel|toilet paper|tissue|napkin|trash bag|garbage bag|foil|plastic wrap|ziploc|zip.?lock|sandwich bag|dish soap|detergent|laundry|bleach|sponge|cleaner|wipes|soap|shampoo|conditioner|toothpaste|toothbrush|deodorant|razor|lotion|diaper|battery|batteries|light bulb|candle|pet food|dog food|cat food|litter",
  pantry: "pasta|spaghetti|penne|cavatappi|macaroni|noodle|rice|quinoa|oat|cereal|granola|flour|sugar|salt|pepper|peppercorn|spice|paprika|cumin|oregano|cinnamon|powder|seasoning|adobo|sazon|bouillon|broth|stock|oil|olive oil|vinegar|soy sauce|sauce|ketchup|mustard|mayo|mayonnaise|salsa|honey|syrup|jam|peanut butter|nutella|beans|lentil|chickpea|canned|can of|tomato paste|tomato sauce|coconut milk|baking|yeast|vanilla|chocolate|chips|crackers|cookies|nuts|almond|walnut|pecan|raisin|dried|breadcrumb|panko|cornstarch|tortilla chips|popcorn|snack|bar",
};
const RX = Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, new RegExp(`\\b(${v})`, "i")]));
// Checked in this order: "frozen peas" is Frozen, "almond milk" is Drinks,
// "chicken broth" is Pantry, "cream cheese" is Dairy.
const ORDER = ["frozen", "household", "drinks", "pantryFirst", "meat", "dairy", "produce", "bakery", "pantry"];
const PANTRY_FIRST = /\b(peanut butter|almond butter|breadcrumbs?|panko|coconut milk|black pepper|white pepper|cayenne|broth|stock|bouillon|powder|seasoning|sauce|paste|canned|can of|dried|chips|crackers|oil|vinegar|spice|flakes|extract|soup)\b/i;

export function aisleOf(item) {
  if (item && typeof item === "object" && item.aisle) return item.aisle;
  const t = String((item && item.text) || item || "").toLowerCase();
  for (const k of ORDER) {
    if (k === "pantryFirst") { if (PANTRY_FIRST.test(t)) return "pantry"; continue; }
    if (RX[k].test(t)) return k;
  }
  return "other";
}

export const aisleInfo = (id) => AISLES.find((a) => a.id === id) || AISLES[AISLES.length - 1];

// Group items (with their index) by section, in store order; empty sections dropped.
export function byAisle(entries) {
  const m = new Map(AISLES.map((a) => [a.id, []]));
  for (const e of entries) m.get(aisleOf(e.item))?.push(e) || m.get("other").push(e);
  return AISLES.map((a) => ({ ...a, entries: m.get(a.id) })).filter((g) => g.entries.length);
}

export const isGroceryTitle = (t) => /grocer|shopping|super ?market|costco|h-?e-?b|kroger|walmart|target|trader joe|whole foods|aldi|mercado|compras/i.test(String(t || ""));

export const STARTER = {
  produce: ["Bananas", "Apples", "Avocados", "Onions", "Garlic", "Tomatoes", "Potatoes", "Spinach", "Lettuce", "Carrots", "Bell peppers", "Lemons", "Limes", "Cilantro", "Berries"],
  dairy: ["Eggs", "Milk", "Butter", "Greek yogurt", "Shredded cheese", "Sliced cheese", "Sour cream", "Cream cheese"],
  meat: ["Chicken breasts", "Chicken thighs", "Ground beef", "Ground turkey", "Salmon", "Shrimp", "Bacon", "Deli turkey"],
  bakery: ["Bread", "Tortillas", "Bagels", "Hamburger buns"],
  pantry: ["Rice", "Pasta", "Beans", "Oatmeal", "Cereal", "Olive oil", "Peanut butter", "Coffee", "Snacks", "Canned tomatoes", "Chicken broth"],
  frozen: ["Frozen vegetables", "Frozen fruit", "Ice cream", "Frozen pizza"],
  drinks: ["Water", "Sparkling water", "Juice", "Oat milk"],
  household: ["Paper towels", "Toilet paper", "Trash bags", "Dish soap", "Laundry detergent", "Sponges"],
};
