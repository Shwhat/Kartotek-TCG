// ---------- sheet settings shared by proxies and drawer labels ----------
import { useState } from "react";
import { choices, type Choice } from "../components/Picker";

export const PAPER_CHOICES: Choice[] = choices([["letter", "Letter (8.5 x 11 in)"], ["a4", "A4 (210 x 297 mm)"], ["legal", "Legal (8.5 x 14 in)"], ["custom", "Custom size"]]);
export const MARK_CHOICES: Choice[] = choices([["lines", "Cut lines"], ["corners", "Corner marks"], ["none", "None"]]);

export function NumberField({ label, value, min, max, step = 0.5, unit, onChange }: { label: string; value: number; min: number; max: number; step?: number; unit: string; onChange: (value: number) => void }) {
  const id = `ps-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  // what is typed stays as it is until the field is left, so "120" can be typed where 1 and 12 are too small
  const [typing, setTyping] = useState<string | null>(null);
  const read = (text: string) => (text.trim() && Number.isFinite(Number(text)) ? Number(text) : null);
  return (
    <div className="prow"><label htmlFor={id}>{label}</label>
      <span className="numfield"><input id={id} type="number" value={typing ?? value} min={min} max={max} step={step}
        onChange={(event) => {
          setTyping(event.target.value);
          const number = read(event.target.value);
          if (number !== null && number >= min && number <= max) onChange(number);
        }}
        onBlur={() => {
          const number = typing === null ? null : read(typing);
          setTyping(null);
          if (number !== null && (number < min || number > max)) onChange(Math.min(max, Math.max(min, number)));
        }} /> {unit}</span>
    </div>
  );
}
