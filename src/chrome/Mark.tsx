export function Mark({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="112 112 800 800" aria-hidden className={className}>
      <g fill="var(--fg-2)">
        <path d="M232 135l100 58v115l-100 58l-100-58v-115z" />
        <path d="M791.5 656.5l100 58v115l-100 58l-100-58v-115z" />
      </g>
      <g fill="var(--ground)">
        <circle cx="232" cy="250.5" r="72" />
        <circle cx="791.5" cy="772.5" r="72" />
      </g>
      <path
        d="M232 205H755a12 12 0 0 1 12 12V302L407 727H791.5a45.5 45.5 0 0 1 0 91H268a12 12 0 0 1-12-12V721L616 296H232a45.5 45.5 0 0 1 0-91z"
        fill="var(--accent)"
      />
    </svg>
  );
}
