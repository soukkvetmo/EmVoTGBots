export function Logo({ className = "", label }: { className?: string; label?: string }) {
  return (
    <svg
      viewBox="0 0 227 139"
      fill="currentColor"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d="M211.6 19.6 179.8 88.2 141.8 0 5.5 56.5 0 60.1 33.1 138.4H63.5L37.9 76.5 75.1 60.4 108.4 138.4H138.1L101.6 50.2 125.4 39.4 169.1 138.4H189.2L226.8 55.2Z" />
    </svg>
  );
}
