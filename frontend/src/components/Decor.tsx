/** The magenta circle with a dotted ring that marks the app's plum panels. */
export function Orbit({ className = "-top-8 -right-8 size-40" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 120" className={`pointer-events-none absolute ${className}`}>
      <circle cx="60" cy="60" r="58" fill="#c8137a" />
      <circle
        cx="60"
        cy="60"
        r="42"
        fill="none"
        stroke="#ff8fcb"
        strokeWidth="1.5"
        strokeDasharray="2 5"
      />
    </svg>
  );
}

/** Small flat shapes scattered over a plum header. */
export function Confetti({ className = "right-3 bottom-3 size-28" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" className={`pointer-events-none absolute ${className}`}>
      <circle cx="18" cy="14" r="4" fill="#ff8fcb" />
      <rect x="60" y="8" width="12" height="12" rx="2" fill="#c8137a" transform="rotate(20 66 14)" />
      <circle cx="84" cy="46" r="6" fill="#ff8fcb" />
      <rect x="22" y="50" width="22" height="7" rx="3.5" fill="#dccbf7" transform="rotate(-35 33 53)" />
      <circle cx="62" cy="80" r="4" fill="#c8137a" />
      <path d="M84 72l8 14H76z" fill="#6d28d9" />
    </svg>
  );
}
