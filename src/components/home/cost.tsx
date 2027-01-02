"use client";

import { useState } from "react";

const MAX = { changes: 40, hours: 8 };
const START = { changes: 12, hours: 3 };
const WEEK = 40;
/** The example's own height at the numbers it starts with. Grows slower than the numbers, so large ones still fit. */
const scale = (changes: number, hours: number) =>
  Math.min(1.2, Math.max(0.14, ((changes * hours) / (START.changes * START.hours)) ** 0.5));

/** What repeated changes cost the reader. The blue bar of the chart follows it. */
export function Cost({ onChange }: { onChange: (scale: number) => void }) {
  const [changes, setChanges] = useState(START.changes);
  const [hours, setHours] = useState(START.hours);
  const year = changes * hours * 12;
  const weeks = year / WEEK;

  return (
    <div className="mt-6 max-w-[30rem] sm:mt-8">
      <Slider
        label="Repeated changes a month"
        value={changes}
        min={1}
        max={MAX.changes}
        step={1}
        text={String(changes)}
        onChange={(value) => {
          setChanges(value);
          onChange(scale(value, hours));
        }}
      />
      <Slider
        label="Hours for each"
        value={hours}
        min={0.5}
        max={MAX.hours}
        step={0.5}
        text={`${hours} h`}
        onChange={(value) => {
          setHours(value);
          onChange(scale(changes, value));
        }}
      />
      <p className="mt-4 text-base text-muted" aria-live="polite">
        <span className="tabular text-[1.75rem] leading-none font-semibold tracking-tight text-fg">{year.toLocaleString("en")} hours</span> a year,
        or {weeks < 1 ? "less than one working week" : `${Math.round(weeks)} working ${Math.round(weeks) === 1 ? "week" : "weeks"}`}
      </p>
    </div>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  text: string;
  onChange: (value: number) => void;
}

const Slider = ({ label, value, min, max, step, text, onChange }: SliderProps) => (
  <label className="mt-3 block text-base">
    <span className="flex justify-between">
      {label}
      <span className="tabular font-medium">{text}</span>
    </span>
    <input
      type="range"
      value={value}
      min={min}
      max={max}
      step={step}
      aria-valuetext={text}
      onChange={(event) => onChange(event.target.valueAsNumber)}
      className="mt-1 block h-6 w-full cursor-pointer accent-accent"
    />
  </label>
);
