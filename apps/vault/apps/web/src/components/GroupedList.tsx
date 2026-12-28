// ---------- the list view every card list shares (0.17.0): group headings with counts that fold, groups set out in
// columns that fill a wide screen, mana costs as symbols, and a menu button on each entry ----------
import { type MouseEvent as ReactMouseEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { groupChoices, type ListGroup, type ListSection, LIST_SORTS, type ListSort } from "../list-groups";
import { useApp } from "../store";
import { rowMenu } from "./ContextMenu";
import { OptionPicker } from "./Options";
import { choices } from "./Picker";
import { SymbolText } from "./SymbolPicker";

/** A mana cost as symbol pictures. The text stays in the page (hidden) so it can still be copied and found. */
export function ManaCost({ cost }: { cost: string | null | undefined }) {
  if (!cost) return null;
  return <span className="mana symcost" aria-label={`Mana cost ${cost}`}>{cost.split(" // ").map((part, index) => (
    <span key={index}>{index > 0 && <span className="manasep"> // </span>}<SymbolText text={part} /></span>
  ))}</span>;
}

/** The button at the end of an entry that opens the same menu as a right-click or long press. */
export function EntryMenuButton({ menu, name }: { menu: ReturnType<typeof rowMenu>; name: string }) {
  return (
    <button type="button" className="btn small icon-only rowmenu" title="Menu" aria-label={`Menu of ${name}`} aria-haspopup="menu"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        const box = event.currentTarget.getBoundingClientRect();
        menu.onContextMenu({ preventDefault: () => undefined, clientX: box.left, clientY: box.bottom } as unknown as ReactMouseEvent);
      }}>
      <span aria-hidden="true">⋯</span>
    </button>
  );
}

/** Group by and Sort for a view's options. Without onSort, only Group by is offered (the view sorts elsewhere). */
export function ListOptionRows({ id, group, onGroup, sort, onSort, tags = false }: {
  id: string; group: ListGroup; onGroup: (group: ListGroup) => void; sort?: ListSort; onSort?: (sort: ListSort) => void; tags?: boolean;
}) {
  return (
    <>
      <OptionPicker id={`${id}-group`} name="Group" label="Group by" value={group} options={choices(groupChoices(tags))} onChange={(value) => onGroup(value as ListGroup)} />
      {onSort && sort && (
        <OptionPicker id={`${id}-sort`} name="Sort" label="Sort by" value={sort} options={choices(LIST_SORTS)} onChange={(value) => onSort(value as ListSort)} />
      )}
    </>
  );
}

/** How many cards a phone list starts with, and how many more it adds each time its end comes near. */
const STEP = 60;
/** How far each phone list was shown, so coming back to it can return to the same place. */
const reached = new Map<string, number>();

/**
 * On a phone, a list shows its cards a part at a time: thousands of rows at once take many seconds. `end` goes after
 * the last row and adds more rows as it comes near.
 */
function useParts(view: string, total: number, enabled: boolean) {
  const [state, setState] = useState({ view, count: reached.get(view) ?? STEP });
  const count = !enabled ? total : state.view === view ? state.count : reached.get(view) ?? STEP;
  const end = useRef<HTMLDivElement>(null);
  const more = count < total;
  useEffect(() => {
    const element = end.current;
    if (!element || !more) return;
    const observer = new IntersectionObserver((seen) => {
      if (!seen.some((item) => item.isIntersecting)) return;
      reached.set(view, count + STEP);
      setState({ view, count: count + STEP });
    }, { root: element.closest(".list"), rootMargin: "1200px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [view, count, more]);
  // a list left at its top starts short again
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const scroller = root.current?.closest(".list");
    return () => { if (!scroller || scroller.scrollTop < scroller.clientHeight) reached.delete(view); };
  }, [view]);
  return { count, more, end, root };
}

/**
 * Sections of cards with their headings. Headings show the count and fold the group shut (remembered per view). On a
 * wide screen the groups are set out in columns that fill the width; on a phone, one column.
 */
export function GroupedList<T>({ view, sections, headed, render, className = "", label, whole = false }: {
  /** The name of the view, for the folded groups it remembers. */
  view: string; sections: Array<ListSection<T>>; headed: boolean; render: (card: T) => ReactNode; className?: string; label?: string;
  /** The list itself loads in parts, such as search results. */
  whole?: boolean;
}) {
  const store = useApp();
  const folds = store.prefs.listFolds;
  const isFolded = (section: ListSection<T>) => headed && folds.includes(`${view}:${section.key}`);
  const total = sections.reduce((sum, section) => sum + (isFolded(section) ? 0 : section.cards.length), 0);
  const parts = useParts(view, total, store.phone && !whole);
  let left = parts.count;
  const part = (section: ListSection<T>) => {
    const cards = section.cards.slice(0, left);
    left -= cards.length;
    return cards.map(render);
  };
  const end = parts.more && <div ref={parts.end} className="gridmore">Loading more cards</div>;
  const toggle = (key: string) => {
    const id = `${view}:${key}`;
    store.setPrefs({ listFolds: folds.includes(id) ? folds.filter((item) => item !== id) : [...folds, id].slice(-300) });
  };
  if (!headed) return <div className={`glist flat ${className}`} aria-label={label} ref={parts.root}>{sections.flatMap(part)}{end}</div>;
  return (
    <div className={`glist ${className}`} aria-label={label} ref={parts.root}>
      {sections.map((section) => {
        const folded = isFolded(section);
        // headings below the part shown wait for the cards above them
        if (parts.more && left <= 0) return null;
        return (
          <div className="gsection" key={section.key}>
            <button type="button" className="grouphead gfold" aria-expanded={!folded} onClick={() => toggle(section.key)}
              title={folded ? `Show ${section.label}` : `Fold ${section.label}`}>
              {section.label} <span className="cnt">{section.count}</span>
            </button>
            {!folded && part(section)}
          </div>
        );
      })}
      {end}
    </div>
  );
}
