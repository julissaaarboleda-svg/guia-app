import { useRef } from "react";
import { Folder as FolderIcon, ChevronRight, ShoppingBag, Armchair, Film, Plane, ChefHat, Briefcase, BookOpen, Gift, Heart, Lightbulb, Music, Wallet, Shirt, Sparkles, Baby, PawPrint, Dumbbell, GraduationCap } from "lucide-react";
import { posStyle } from "@/lib/imagePos";
import { accentHex, COLLECTION_ACCENTS } from "./collectionAccents";

const isUrl = (v) => typeof v === "string" && /^https?:\/\//.test(v);

export const COLLECTION_CATEGORIES = ["Personal", "Home", "Work", "Travel", "Other"];

// A plain folder emoji says nothing, so those fall back to an icon picked from the name.
const PLAIN_EMOJI = new Set(["📁", "📂", "🗂", "🗂️", "🗃", "🗃️"]);
const NAME_ICONS = [
  [/shop|buy|wish/i, ShoppingBag], [/home|decor|house|room|furn/i, Armchair], [/movie|film|tv|show|watch/i, Film],
  [/travel|trip|vacation|flight/i, Plane], [/recipe|food|cook|meal|eat|restaurant/i, ChefHat], [/work|job|career|business|client/i, Briefcase],
  [/book|read/i, BookOpen], [/gift|present|birthday/i, Gift], [/health|well|self ?care/i, Heart], [/idea|inspo|inspiration/i, Lightbulb],
  [/music|song|playlist/i, Music], [/money|finance|budget|bill/i, Wallet], [/fashion|cloth|outfit|style|sew/i, Shirt], [/beauty|skin|hair|makeup/i, Sparkles],
  [/kid|baby|family/i, Baby], [/pet|dog|cat/i, PawPrint], [/gym|fitness|workout/i, Dumbbell], [/school|class|study|learn/i, GraduationCap],
];
const iconFor = (name) => (NAME_ICONS.find(([re]) => re.test(name || "")) || [null, FolderIcon])[1];
// No color chosen: a steady brand color from the id, so collections aren't all the same.
const SOFT = [COLLECTION_ACCENTS.mauve, COLLECTION_ACCENTS.sage, COLLECTION_ACCENTS.sand];
export const collectionColor = (folder) => folder.accent_color ? accentHex(folder.accent_color)
  : SOFT[[...String(folder.id || "")].reduce((t, c) => t + c.charCodeAt(0), 0) % SOFT.length];

// One size for every tile in the Collections row: four across on a phone.
export const TILE = "flex-shrink-0 w-[calc((100%-24px)/4)] min-w-[74px] max-w-[120px]";

export default function CollectionCard({ folder, count, onOpen, onLongPress, compact = false }) {
  const pressTimer = useRef(null);
  const pressed = useRef(false);
  const color = collectionColor(folder);
  const Icon = iconFor(folder.name);
  const emoji = folder.icon_type === "emoji" && folder.emoji && !PLAIN_EMOJI.has(folder.emoji) ? folder.emoji : null;

  const startPress = () => {
    pressed.current = false;
    pressTimer.current = setTimeout(() => {
      pressed.current = true;
      if (navigator.vibrate) navigator.vibrate(10);
      onLongPress(folder);
    }, 450);
  };
  const cancelPress = () => clearTimeout(pressTimer.current);

  const art = (size) => (
    <span className={`${size} rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden`} style={{ backgroundColor: `${color}22` }}>
      {folder.icon_type === "image" && isUrl(folder.emoji) ? (
        <img src={folder.emoji} alt="" className="w-full h-full object-cover" style={posStyle(folder.photo_pos)} />
      ) : emoji ? (
        <span className="text-[20px] leading-none">{emoji}</span>
      ) : (
        <Icon className="w-[19px] h-[19px]" style={{ color }} strokeWidth={1.6} />
      )}
    </span>
  );
  const press = {
    onClick: () => { if (pressed.current) { pressed.current = false; return; } onOpen(folder); },
    onTouchStart: startPress, onTouchEnd: cancelPress, onTouchMove: cancelPress,
    onContextMenu: (e) => { e.preventDefault(); onLongPress(folder); },
  };

  // Notes landing: a small square picture with the name and count underneath, like a photo album.
  if (compact) {
    return (
      <button {...press} aria-label={`${folder.name}, ${count} ${count === 1 ? "note" : "notes"}`} className={`group ${TILE} flex flex-col text-center select-none [-webkit-touch-callout:none]`}>
        <span className="relative block w-full aspect-square rounded-2xl overflow-hidden border border-border/40 transition-colors group-hover:border-[#A7773F]/50" style={{ backgroundColor: `${color}26` }}>
          {folder.icon_type === "image" && isUrl(folder.emoji) ? (
            <img src={folder.emoji} alt="" className="absolute inset-0 w-full h-full object-cover" style={posStyle(folder.photo_pos)} />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center">
              {emoji ? <span className="text-[24px] leading-none">{emoji}</span> : <Icon className="w-6 h-6" style={{ color }} strokeWidth={1.5} />}
            </span>
          )}
        </span>
        <span className="block pt-1.5 min-w-0">
          <span className="block font-body text-[12.5px] text-foreground leading-tight truncate">{folder.name}</span>
          <span className="block font-body text-[11px] text-muted-foreground mt-0.5">{count}</span>
        </span>
      </button>
    );
  }

  return (
    <button {...press} className="group relative w-full min-h-[76px] flex items-center gap-3 text-left bg-card border border-border/60 rounded-2xl px-3 py-3 transition-all hover:-translate-y-0.5 active:translate-y-0">
      {art("w-11 h-11")}
      <span className="flex-1 min-w-0">
        <p className="font-heading text-foreground leading-tight text-[15px] line-clamp-2 break-words">{folder.name}</p>
        <p className="font-body text-[11.5px] mt-0.5 truncate text-muted-foreground">
          {count} {count === 1 ? "note" : "notes"}
        </p>
      </span>
      <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" strokeWidth={1.6} />
    </button>
  );
}
