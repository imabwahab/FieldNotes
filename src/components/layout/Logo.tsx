/**
 * The Fieldnotes brand mark: an "F" monogram on an indigo→violet tile.
 *
 * Rendered inline (rather than pointing at the favicon file) so it stays crisp
 * at any size and can animate on hover in the header. It echoes the ghost-
 * monogram motif used on topic cards and folder headers, so the logo and the
 * UI read as one family. The gradient ids are unique to this mark, so a single
 * instance in the header won't collide with anything else on the page.
 */
export function Logo({ size = 26, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      role="img"
      aria-label="Fieldnotes"
    >
      <defs>
        <linearGradient id="fnLogoTile" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="0.55" stopColor="#7857f0" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
        <linearGradient id="fnLogoGloss" x1="0" y1="0" x2="0" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="0.55" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="7.5" fill="url(#fnLogoTile)" />
      <rect width="32" height="32" rx="7.5" fill="url(#fnLogoGloss)" />
      <g fill="#ffffff">
        <rect x="10.5" y="8.6" width="3.6" height="14.8" rx="1.8" />
        <rect x="10.5" y="8.6" width="10.8" height="3.6" rx="1.8" />
        <rect x="10.5" y="14.4" width="8" height="3.3" rx="1.65" />
      </g>
    </svg>
  );
}
