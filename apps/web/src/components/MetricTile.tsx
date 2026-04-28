import type { LucideIcon } from "lucide-react";

interface MetricTileProps {
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
}

export function MetricTile({ icon: Icon, label, value, detail }: MetricTileProps) {
  return (
    <article className="metric-tile">
      <div className="metric-icon">
        <Icon size={19} aria-hidden />
      </div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
    </article>
  );
}
