import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface PanelProps {
  id?: string;
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}

export function Panel({ id, title, icon: Icon, children }: PanelProps) {
  return (
    <section className="panel" id={id}>
      <header className="panel-header">
        <div>
          <Icon size={19} aria-hidden />
          <h2>{title}</h2>
        </div>
      </header>
      {children}
    </section>
  );
}
