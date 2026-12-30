// ---------- Options: a button that opens a small panel of view settings ----------
import { createContext, type ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp } from "../store";
import { Icon } from "../icons";
import type { CollectionLayout, GridSize } from "../types";
import { type Choice, Picker } from "./Picker";

/** The Options button: a count of active settings beside it, the panel under it (a sheet at the top on a phone), Done or Escape closes it.
 * `menu` shows three lines instead of the words, for a panel's own settings. */
export function OptionsButton({ label = "Options", title, count = 0, menu = false, children }: { label?: string; title: string; count?: number; menu?: boolean; children: ReactNode }) {
  const store = useApp();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event.target instanceof Node && (box.current?.contains(event.target) || button.current?.contains(event.target))) return;
      // a picker list opened from the panel is part of it
      if (event.target instanceof Element && event.target.closest(".pkpop")) return;
      setOpen(false);
    };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape" && !document.querySelector(".pkpop")) setOpen(false); };
    window.addEventListener("mousedown", close);
    window.addEventListener("touchstart", close);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("touchstart", close);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  const rect = button.current?.getBoundingClientRect();
  const style = store.phone || !rect ? undefined : { left: Math.max(4, Math.min(rect.left, window.innerWidth - 300)), top: rect.bottom + 2 };
  return (
    <>
      {menu
        ? <button ref={button} type="button" className={open ? "btn small icon-only on" : "btn small icon-only"} aria-haspopup="dialog" aria-expanded={open} aria-label={title} title={title}
          onClick={() => setOpen(!open)}><Icon name="menu" /></button>
        : <button ref={button} type="button" className={count ? "btn small on" : "btn small"} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
          {label}{count ? <span className="cbadge">{count}</span> : null} ▾</button>}
      {open && (
        <div ref={box} className={`optpop${store.phone ? " phone" : ""}${menu ? " panelset" : ""}`} style={style} role="dialog" aria-label={title}>
          {children}
          <div className="btnrow end"><button type="button" className="btn small" onClick={() => setOpen(false)}>Done</button></div>
        </div>
      )}
    </>
  );
}

/** True for options shown on a bar, false for options in a panel. */
const OnBar = createContext(false);

/**
 * A view's options, on the bar that holds them. On a phone, or when the bar is narrower than `min` pixels, they are
 * behind the Options button with its count. `row` gives them a line of their own under the rest of the bar.
 */
export function BarOptions({ title, count = 0, min = 640, row = false, children }: { title: string; count?: number; min?: number; row?: boolean; children: ReactNode }) {
  const store = useApp();
  const box = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const bar = box.current?.parentElement;
    if (!bar) return;
    const measure = () => setNarrow(bar.clientWidth > 0 && bar.clientWidth < min);
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    measure();
    return () => observer.disconnect();
  }, [min]);
  if (store.phone || narrow) return <div ref={box} className="baropts compact"><OptionsButton title={title} count={count}>{children}</OptionsButton></div>;
  return (
    <div ref={box} className={row ? "baropts ownrow" : "baropts"} role="group" aria-label={title}>
      <OnBar.Provider value={true}>{children}</OnBar.Provider>
    </div>
  );
}

/** One option with its name: a row in a panel, only the control on a bar. */
export function OptionRow({ label, children }: { label: string; children: ReactNode }) {
  return useContext(OnBar) ? <>{children}</> : <div className="prow"><label>{label}</label>{children}</div>;
}

/** An option chosen from a list. On a bar its name is on the button itself, unless the choices say it already (`plain`). */
export function OptionPicker({ id, name, label, value, options, onChange, plain = false }: {
  id: string; name: string; label: string; value: string; options: Choice[]; onChange: (value: string) => void; plain?: boolean;
}) {
  const onBar = useContext(OnBar);
  const picker = <Picker id={id} label={label} prefix={onBar && !plain ? `${name}: ` : undefined} value={value} options={options} onChange={onChange} />;
  return onBar ? picker : <div className="prow"><label htmlFor={id}>{name}</label>{picker}</div>;
}

/** A row of buttons where one is on, such as Grid, Binder, List. */
export function Segments<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (value: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([item, text]) => (
        <button key={item} type="button" className={value === item ? "on" : ""} aria-pressed={value === item} onClick={() => onChange(item)}>{text}</button>
      ))}
    </div>
  );
}

export const LAYOUTS: Array<[CollectionLayout, string]> = [["grid", "Grid"], ["binder", "Binder"], ["list", "List"]];
export const SIZES: Array<[GridSize, string]> = [["s", "Small"], ["m", "Medium"], ["l", "Large"]];

export function cardGridColumns(size: GridSize, phone: boolean): string {
  const widths: Record<GridSize, number> = { s: 120, m: 170, l: 240 };
  const columns: Record<GridSize, number> = { s: 4, m: 3, l: 2 };
  return phone ? `repeat(${columns[size]}, minmax(0, 1fr))` : `repeat(auto-fill, minmax(${widths[size]}px, 1fr))`;
}

/** Layout and card size, for an Options panel or a bar. */
export function LayoutRows({ layout, size, onLayout, onSize, name }: {
  layout: CollectionLayout; size: GridSize; onLayout: (value: CollectionLayout) => void; onSize: (value: GridSize) => void; name: string;
}) {
  return (
    <>
      <OptionRow label="Layout"><Segments label={`${name} layout`} value={layout} options={LAYOUTS} onChange={onLayout} /></OptionRow>
      {layout === "grid" && <OptionRow label="Card size"><Segments label="Card size" value={size} options={SIZES} onChange={onSize} /></OptionRow>}
    </>
  );
}
