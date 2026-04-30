interface StatusBadgeProps {
  status: string;
  size?: "sm" | "md";
}

export function StatusBadge({ status, size = "md" }: StatusBadgeProps) {
  const normalizedStatus = status.toLowerCase().replace(/[_\s]/g, "-");

  let badgeClass = "badge-blue";
  if (["ready", "success", "pass", "active", "enabled", "verified", "mapped", "healthy"].includes(normalizedStatus)) {
    badgeClass = "badge-green";
  } else if (
    ["warning", "has-gaps", "partial", "needs-review", "pending", "candidate", "pulled", "changed"].includes(
      normalizedStatus
    )
  ) {
    badgeClass = "badge-amber";
  } else if (
    ["failed", "error", "high", "rejected", "not-pulled", "empty", "high-severity"].includes(normalizedStatus)
  ) {
    badgeClass = "badge-red";
  } else if (["low", "not-configured", "disabled", "paused", "ignored", "not-run"].includes(normalizedStatus)) {
    badgeClass = "badge-gray";
  }

  return (
    <span className={`status-badge ${badgeClass} ${size === "sm" ? "sm" : ""}`}>
      {status}
    </span>
  );
}
