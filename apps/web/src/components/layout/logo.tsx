import { Link } from '@/i18n/routing';
import { cn } from '@/lib/utils';

/**
 * COLLABO mark: two overlapping rings. The smaller ring is the brand, the larger one the creator
 * and their audience; the gold overlap is the collaboration. "Better brands. Bigger collaborations."
 */
export function CollaboMark({ size = 30, onDark, className }: { size?: number; onDark?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className={className}>
      {!onDark && <rect width="64" height="64" rx="14" fill="#0B1B33" />}
      <path d="M29 20 A13 13 0 0 1 29 44 A15 15 0 0 1 29 20 Z" fill="#E9D7AE" />
      <circle cx="24" cy="32" r="13" fill="none" stroke="#FAF8F4" strokeWidth="4" />
      <circle cx="38" cy="32" r="15" fill="none" stroke="#C8A96A" strokeWidth="4" />
    </svg>
  );
}

export function Logo({ onDark, className }: { onDark?: boolean; className?: string }) {
  return (
    <Link href="/" className={cn('flex items-center gap-2.5', className)} aria-label="COLLABO">
      <CollaboMark onDark={onDark} size={onDark ? 34 : 30} />
      <span className={cn('font-display text-xl uppercase tracking-[0.16em]', onDark ? 'text-ivory' : 'text-navy-900')} dir="ltr">
        Collabo
      </span>
    </Link>
  );
}
