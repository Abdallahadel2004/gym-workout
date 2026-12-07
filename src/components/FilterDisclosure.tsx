import type { ReactNode } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';

export function FilterDisclosure({ count, children }: { count: number; children: ReactNode }) {
  return (
    <details className="filter-disclosure">
      <summary>
        <SlidersHorizontal size={16} strokeWidth={1.6} />
        Filters{count > 0 && <span className="filter-count">{count}</span>}
        <ChevronDown size={16} strokeWidth={1.6} className="filter-chevron" />
      </summary>
      <div className="filter-options">{children}</div>
    </details>
  );
}
