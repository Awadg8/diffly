"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { controlStyles } from "./field";
import { cn } from "@/lib/cn";

/** Short text values. Enter or comma adds one; Backspace removes the last. */
export function TagInput({
  value,
  onChange,
  placeholder,
  noun,
  id,
  ...aria
}: {
  value: string[];
  onChange: (value: string[]) => void;
  placeholder: string;
  noun: string;
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const [draft, setDraft] = useState("");
  const add = (text: string) => {
    const items = text.split(",").map((s) => s.trim()).filter(Boolean);
    const known = new Set(value.map((v) => v.toLowerCase()));
    const fresh = items.filter((item) => !known.has(item.toLowerCase()));
    if (fresh.length) onChange([...value, ...fresh]);
    setDraft("");
  };
  return (
    <div className={cn(controlStyles, "flex min-h-8 flex-wrap items-center gap-1 px-1.5 py-1 focus-within:border-accent")}>
      {value.map((item) => (
        <span key={item} className="flex h-6 items-center gap-0.5 rounded-sm border bg-subtle pl-1.5 text-xs">
          {item}
          <button
            type="button"
            aria-label={`Remove ${item}`}
            onClick={() => onChange(value.filter((v) => v !== item))}
            className="grid size-5 place-items-center text-muted hover:text-fg"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        {...aria}
        aria-label={id ? undefined : `Add ${noun}`}
        value={draft}
        onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => draft && add(draft)}
        placeholder={value.length ? "" : placeholder}
        className="h-6 min-w-24 flex-1 bg-transparent px-1 outline-none placeholder:text-muted/70"
      />
    </div>
  );
}
