import { ChevronRight, ListChecks } from "lucide-react";
import { IconTile } from "@/components/finance/TopCard";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";

const fmt = (n) => `$${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const SHADES = ["#A7773F", "#D2B48C", "#3B2F27", "#8B6B3E", "#E3CDA4", "#6B5A4A"];
const UNALLOCATED_COLOR = "hsl(var(--muted))";

export default function BudgetChart({ buckets, income = 0, onDetails }) {
  const grouped = {};
  buckets.forEach(b => {
    const key = b.category?.trim() || b.name || "Other";
    grouped[key] = (grouped[key] || 0) + (b.allocated_amount || 0);
  });

  const data = Object.entries(grouped)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const totalAllocated = data.reduce((s, d) => s + d.value, 0);
  const unallocated = income > 0 ? Math.max(0, income - totalAllocated) : 0;
  const base = income > 0 ? income : totalAllocated;

  const chartData = income > 0 && unallocated > 0
    ? [...data, { name: "Unallocated", value: unallocated }]
    : data;

  if (chartData.length === 0) return null;

  return (
    <div className="bg-card border border-border rounded-2xl p-4">
      <div className="mb-2">
        <h3 className="font-heading text-[21px] leading-tight text-foreground">Where your money goes</h3>
        <p className="text-[12px] text-muted-foreground">{fmt(totalAllocated)}{income > 0 ? ` of ${fmt(income)}` : ""}</p>
      </div>
      <div className="flex flex-row items-center gap-4">
        <div className="relative w-[120px] flex-shrink-0">
          <ResponsiveContainer width="100%" height={120}>
            <PieChart>
              <Pie data={chartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={36} outerRadius={56} paddingAngle={2} stroke="none">
                {chartData.map((d, i) => (
                  <Cell key={i} fill={d.name === "Unallocated" ? UNALLOCATED_COLOR : SHADES[i % SHADES.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "0.5rem", fontSize: "12px", color: "hsl(var(--foreground))" }}
                formatter={(v, n) => [fmt(v), n]}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="font-heading fin-serif text-[17px] text-foreground">{income > 0 ? Math.round((totalAllocated / income) * 100) : 100}%</span>
            <span className="text-[10px] text-muted-foreground">{income > 0 ? "allocated" : "of budget"}</span>
          </div>
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          {data.slice(0, 5).map((d, i) => {
            const pct = base > 0 ? Math.round((d.value / base) * 100) : 0;
            return (
              <div key={d.name} className="flex items-center gap-2 text-xs">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: SHADES[i % SHADES.length] }} />
                <span className="text-foreground flex-1 truncate">{d.name}</span>
                <span className="text-foreground">{pct}%</span>
              </div>
            );
          })}
          {unallocated > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 border border-dashed border-muted-foreground/50" />
              <span className="text-muted-foreground flex-1">Unallocated</span>
              <span className="text-muted-foreground">{Math.round((unallocated / income) * 100)}%</span>
            </div>
          )}
          {data.length > 5 && <p className="text-[11px] text-muted-foreground">+ {data.length - 5} more</p>}
        </div>
      </div>
      {onDetails && (
        <button type="button" onClick={onDetails} className="w-full flex items-center gap-3 mt-3 pt-3 border-t border-border/60 text-left">
          <IconTile icon={ListChecks} size={32} />
          <span className="flex-1 text-[14px] text-foreground">Budget details</span>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </button>
      )}
    </div>
  );
}