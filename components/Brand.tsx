/* eslint-disable @next/next/no-img-element */
import type { EventInfo } from '@/lib/settings';

export function Ecg({ flip = false }: { flip?: boolean }) {
  return (
    <svg className="ecg" viewBox="0 0 600 130" preserveAspectRatio={flip ? 'xMinYMid slice' : 'xMaxYMid slice'} aria-hidden="true">
      <path pathLength={1} d="M0,78 H60 Q71,62 82,78 H98 L106,92 L119,6 L132,128 L142,78 H190 Q204,54 218,78 H300 Q311,62 322,78 H338 L346,92 L359,6 L372,128 L382,78 H430 Q444,54 458,78 H600" />
    </svg>
  );
}

export function Logos() {
  return (
    <div className="logos">
      <img src="/brand/mic.png" alt="Microsoft Innovations Club" />
      <img src="/brand/tedx_dark.png" alt="TEDxVITChennai" />
      <img src="/brand/mlh_dark.png" alt="Major League Hacking" />
    </div>
  );
}

/** The event's logo, or its name when no logo is set. */
export const Mark = ({ event, className = '' }: { event: EventInfo; className?: string }) => (event.logoUrl
  ? <img className={className} src={event.logoUrl} alt={event.name} />
  : <strong className={`wordmark ${className}`}>{event.name}</strong>);
