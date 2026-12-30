// ---------- sheet settings shared by proxies and drawer labels ----------
import { choices, type Choice } from "../components/Picker";

export const PAPER_CHOICES: Choice[] = choices([["letter", "Letter (8.5 x 11 in)"], ["a4", "A4 (210 x 297 mm)"], ["legal", "Legal (8.5 x 14 in)"], ["custom", "Custom size"]]);
export const MARK_CHOICES: Choice[] = choices([["lines", "Cut lines"], ["corners", "Corner marks"], ["none", "None"]]);

export function NumberField({ label, value, min, max, step = 0.5, unit, onChange }: { label: string; value: number; min: number; max: number; step?: number; unit: string; onChange: (value: number) => void }) {
  const id = `ps-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <div className="prow"><label htmlFor={id}>{label}</label>
      <span className="numfield"><input id={id} type="number" value={value} min={min} max={max} step={step}
        onChange={(event) => { const number = Number(event.target.value); if (Number.isFinite(number)) onChange(Math.min(max, Math.max(min, number))); }} /> {unit}</span>
    </div>
  );
}
