import { Logo } from "@/components/layout/Logo";

/**
 * A calm, branded loading screen: the Fieldnotes mark breathing over a soft,
 * pulsing accent glow. Rendered by the route-level `loading.tsx` files, so it
 * appears the instant you navigate — filling the wait while a page renders on
 * the server — and animates purely in CSS (no JS, respects reduced motion).
 */
export function Loader({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="loader" role="status" aria-live="polite">
      <div className="loader__mark">
        <span className="loader__glow" aria-hidden="true" />
        <Logo size={52} className="loader__logo" />
      </div>
      <span className="loader__label">{label}</span>
    </div>
  );
}
