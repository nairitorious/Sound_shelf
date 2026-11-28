import { formatPaise } from '../../lib/format';

export function PriceTag({ paise, className }: { paise: number; className?: string }) {
  return <span className={className}>{formatPaise(paise)}</span>;
}
