import { ArrowRight, GitBranch, ShieldCheck } from "lucide-react";
import type { MaropostProduct } from "@maropost/core";

interface ProductCardProps {
  product: MaropostProduct;
}

export function ProductCard({ product }: ProductCardProps) {
  const configuredBranches = product.branches.filter((branch) => branch.configured).length;
  const warningBranches = product.branches.filter((branch) => branch.health === "warning").length;

  return (
    <article className="product-card">
      <header>
        <div>
          <span className="status-pill">{product.status}</span>
          <h2>{product.label}</h2>
        </div>
        <ArrowRight size={20} aria-hidden />
      </header>

      <p>{product.description}</p>

      <div className="product-meta">
        <span>
          <GitBranch size={16} aria-hidden />
          {configuredBranches}/{product.branches.length} branches configured
        </span>
        <span>
          <ShieldCheck size={16} aria-hidden />
          {warningBranches} review flags
        </span>
      </div>

      <div className="module-strip">
        {product.modules.map((module) => (
          <div className="module-chip" key={module.id}>
            <strong>{module.label}</strong>
            <span>{module.featureCount} features</span>
          </div>
        ))}
      </div>
    </article>
  );
}
