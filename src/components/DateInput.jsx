import { Calendar } from "lucide-react";
import DateField from "@/components/DateField";

// Consistent date-picker treatment across the whole app: a calendar icon in the
// field, and Guía's own picker (not the phone's). Same props as <input type="date">.
export default function DateInput({ className = "", ...props }) {
  return (
    <div className="relative w-full min-w-0">
      <Calendar className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none z-[1]" />
      <DateField
        className={`block w-full min-w-0 h-10 bg-muted border border-input rounded-lg pl-8 pr-2.5 text-sm text-foreground outline-none focus:border-ring ${className}`}
        {...props}
      />
    </div>
  );
}
