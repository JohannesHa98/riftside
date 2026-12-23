"use client";

import { useRef } from "react";

import { inputStyles } from "@/components/ui";

/**
 * A search box with one clear button.
 *
 * The browser draws its own clear button inside `type="search"`, and in
 * Chrome it is a small blue cross that ignores the theme. Ours replaces it
 * rather than sitting beside it, so there is one control and it matches.
 * Escape still clears, as it does in a native search box, which is also
 * why the button is skipped by Tab.
 */
export function SearchInput({
  value,
  onChange,
  label,
  placeholder,
  onEnter,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  /** Enter in the box, for picking the one result a search narrowed to. */
  onEnter?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value.length > 0) {
            event.preventDefault();
            onChange("");
          }
          if (event.key === "Enter" && onEnter !== undefined) {
            event.preventDefault();
            onEnter();
          }
        }}
        placeholder={placeholder}
        aria-label={label}
        className={`${inputStyles} pr-9 [&::-webkit-search-cancel-button]:appearance-none`}
      />

      {value.length > 0 ? (
        <button
          type="button"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          aria-label="Clear search"
          // Out of the tab order: Tab from the box should reach the results
          // under it, not stop here first. Escape clears from the keyboard.
          tabIndex={-1}
          className="absolute inset-y-0 right-1 flex w-8 items-center justify-center text-ink-dim hover:text-ink"
        >
          <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
            <path
              d="M4 4l8 8M12 4l-8 8"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>
        </button>
      ) : null}
    </div>
  );
}
