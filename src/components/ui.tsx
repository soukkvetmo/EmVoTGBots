import type { ButtonHTMLAttributes, ReactNode } from "react";

export const inputClass =
  "w-full rounded-[3px] border border-white/20 bg-ink px-2 py-1.5 text-sm text-paper placeholder:text-neutral-500 focus:border-paper focus:outline-none";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="caps text-[11px] text-neutral-400">{label}</span>
      {children}
    </label>
  );
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { label: string };

export function IconButton({ label, className = "", ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={`shrink-0 rounded-[3px] p-1.5 text-neutral-400 hover:bg-paper hover:text-ink focus-visible:outline-2 focus-visible:outline-paper ${className}`}
      {...props}
    />
  );
}

type TextButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { solid?: boolean };

export function TextButton({ solid, className = "", ...props }: TextButtonProps) {
  const look = solid
    ? "border-paper bg-paper text-ink hover:bg-neutral-300"
    : "border-white/45 text-paper hover:border-paper hover:bg-paper hover:text-ink";
  return (
    <button
      type="button"
      className={`caps inline-flex items-center gap-1.5 rounded-[3px] border px-3 py-1.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper ${look} ${className}`}
      {...props}
    />
  );
}
