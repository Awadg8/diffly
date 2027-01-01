"use client";

import { Check, ChevronDown, X } from "lucide-react";
import { Popover } from "radix-ui";
import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import { controlStyles } from "./field";
import { popStyles } from "./menu";

export interface PickerOption {
  value: string;
  label: string;
  hint?: string;
}

interface PickerProps {
  options: PickerOption[];
  placeholder: string;
  emptyText?: string;
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "aria-label"?: string;
}

const MAX_SHOWN = 50;

/** Searchable list in a popover. Arrow keys move, Enter selects, Escape closes. */
function PickerBase({
  options,
  selected,
  onToggle,
  multiple,
  placeholder,
  emptyText = "No matches",
  ...ids
}: PickerProps & { selected: string[]; onToggle: (value: string) => void; multiple: boolean }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();

  const matches = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term ? options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(term)) : options;
  }, [options, search]);
  const shown = matches.slice(0, MAX_SHOWN);
  const chosen = selected.map((value) => options.find((o) => o.value === value)?.label ?? value);

  const choose = (value: string) => {
    onToggle(value);
    if (!multiple) setOpen(false);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = active + (event.key === "ArrowDown" ? 1 : -1);
      setActive(Math.max(0, Math.min(shown.length - 1, next)));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (shown[active]) choose(shown[active].value);
    }
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setSearch("");
        setActive(0);
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          {...ids}
          aria-haspopup="listbox"
          className={cn(controlStyles, "flex h-8 items-center justify-between gap-2 text-left max-sm:h-10")}
        >
          <span className={cn("truncate", !chosen.length && "text-muted/70")}>{chosen.length ? chosen.join(", ") : placeholder}</span>
          <ChevronDown aria-hidden className="size-3.5 shrink-0 text-muted" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className={cn(popStyles, "w-(--radix-popover-trigger-width) min-w-64 p-0")}
        >
          <input
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
            aria-label="Search options"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search…"
            className="h-9 w-full border-b bg-transparent px-3 text-sm outline-none max-sm:text-[16px]"
          />
          <ul id={listId} role="listbox" aria-multiselectable={multiple} className="max-h-64 overflow-y-auto p-1">
            {shown.map((option, index) => {
              const isSelected = selected.includes(option.value);
              return (
                <li
                  key={option.value}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  onPointerMove={() => setActive(index)}
                  onClick={() => choose(option.value)}
                  ref={(node) => {
                    if (index === active) node?.scrollIntoView({ block: "nearest" });
                  }}
                  className={cn("flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm", index === active && "bg-hover")}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{option.label}</span>
                    {option.hint && <span className="block truncate text-xs text-muted">{option.hint}</span>}
                  </span>
                  {isSelected && <Check aria-hidden className="size-4 shrink-0 text-accent" />}
                </li>
              );
            })}
            {!shown.length && <li className="px-2 py-3 text-center text-sm text-muted">{emptyText}</li>}
            {matches.length > MAX_SHOWN && (
              <li className="px-2 py-1.5 text-xs text-muted">{matches.length - MAX_SHOWN} more. Search to narrow the list.</li>
            )}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function Picker({ value, onChange, ...props }: PickerProps & { value: string | null; onChange: (value: string | null) => void }) {
  return (
    <div className="flex min-w-0 gap-1">
      <div className="min-w-0 flex-1">
        <PickerBase {...props} multiple={false} selected={value ? [value] : []} onToggle={onChange} />
      </div>
      {value && (
        <button
          type="button"
          aria-label="Clear selection"
          onClick={() => onChange(null)}
          className="grid size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-hover hover:text-fg max-sm:size-10"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

export const MultiPicker = ({ value, onChange, ...props }: PickerProps & { value: string[]; onChange: (value: string[]) => void }) => (
  <PickerBase
    {...props}
    multiple
    selected={value}
    onToggle={(item) => onChange(value.includes(item) ? value.filter((v) => v !== item) : [...value, item])}
  />
);
