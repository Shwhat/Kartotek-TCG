import { isApp } from "../android/platform";
import { APP_NAME } from "../brand.js";
// ---------- menu bar and mode tabs: File, Edit, View and Help menus built from data, and the tabs that switch the program ----------
import { useEffect, useState } from "react";
import type { Action } from "../actions";
import { ACCOUNT_MENU, type Menu, MENUS, MODE_TABS } from "../menus";
import { appPath, type AppAddress } from "../navigation";
import { PRESET_NAMES } from "../dock";
import { useApp } from "../store";
import { Icon } from "../icons";
import { GuideSearch } from "./GuideSearch";

const FORGE_HOME = "/app/forge/projects";

type Open = { id: string; x: number; y: number; items: string[] } | null;

/** A list of commands under a menu. Commands that do not apply are left out, and so are separators with nothing between. */
export function DropDown({ open, actions, guide, onClose }: { open: NonNullable<Open>; actions: Record<string, Action>; guide: boolean; onClose: () => void }) {
  useEffect(() => {
    const close = () => onClose();
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    // a click inside the Forge editor frame only reaches this page as a loss of focus
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [onClose]);
  const shown = open.items.filter((item) => item === "-" || (actions[item] && !actions[item]!.disabled));
  const items = shown.filter((item, index) => item !== "-" || (index > 0 && index < shown.length - 1 && shown[index - 1] !== "-"));
  return (
    <div id="dropdown" role="menu" style={{ left: open.x, top: open.y }} onMouseDown={(event) => event.stopPropagation()}>
      {guide && open.id === "help" && <GuideSearch close={onClose} />}
      {items.map((item, index) => {
        if (item === "-") return <div className="ddsep" key={`sep-${index}`} />;
        const action = actions[item]!;
        return (
          <div key={item} role="menuitem" data-action={item} className="dd" onClick={() => { onClose(); action.run(); }}>
            <span className="ck">{action.on ? "✓" : ""}</span>
            <span className="dl">{action.label}</span>
            <span className="k">{action.key ?? ""}</span>
          </div>
        );
      })}
    </div>
  );
}

/** The workspaces as menu commands (ws:name), checked when in use; "workspaces" in a menu stands for all of them. */
export function useWorkspaceActions(actions: Record<string, Action>) {
  const store = useApp();
  const names = [...PRESET_NAMES, ...Object.keys(store.prefs.workspaces)];
  const extra: Record<string, Action> = {};
  for (const name of names) extra[`ws:${name}`] = { label: `${name} workspace`, icon: "panels", on: store.prefs.workspace === name, run: () => store.applyWorkspace(name) };
  const expand = (items: string[]) => items.flatMap((item) => (item === "workspaces" ? names.map((name) => `ws:${name}`) : [item]));
  return { all: { ...actions, ...extra }, expand };
}

/** What the top bar and the phone menu show. Vault and Forge each supply their own menus to the same components. */
export type Bar = {
  menus: Menu[];
  account: string[];
  all: Record<string, Action>;
  docname: string;
  /** The Help menu starts with a search of the Vault guide. */
  guide: boolean;
  undo: boolean;
  redo: boolean;
};

export function useVaultBar(actions: Record<string, Action>): Bar {
  const store = useApp();
  const { all, expand } = useWorkspaceActions(actions);
  return {
    menus: MENUS.map((menu) => ({ ...menu, items: expand(menu.items) })),
    account: expand(ACCOUNT_MENU.filter((id) => id !== "admin" || !!store.user.admin)),
    all, docname: store.deck ? `Deck: ${store.deck.name}` : "", guide: true,
    undo: store.undoStack.length > 0, redo: store.redoStack.length > 0,
  };
}

/**
 * The top bar on the desktop: the program name, the File, Edit, View and Help menus, the open deck, and the account menu.
 * A menu opens on click; while one is open, moving to another menu opens that one.
 */
export function TitleBar({ bar }: { bar: Bar }) {
  const store = useApp();
  const [open, setOpen] = useState<Omit<NonNullable<Open>, "items"> | null>(null);
  // read on every render, so an open menu follows a change such as a workspace just saved in Forge
  const items = open ? (open.id === "account" ? bar.account : bar.menus.find((menu) => menu.id === open.id)?.items ?? []) : [];
  const openMenu = (id: string, element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    setOpen({ id, x: rect.left, y: rect.bottom });
  };
  return (
    <div id="titlebar">
      <img className="brand" src="/kartotek/favicon.svg" alt="" />
      <span className="apptitle">{APP_NAME}</span>
      {store.serverName && <span className="servername">{store.serverName}</span>}
      <nav id="menubar" role="menubar" aria-label="Menus">
        {bar.menus.map((menu) => (
          <div key={menu.id} role="menuitem" aria-haspopup="menu" aria-expanded={open?.id === menu.id} data-menu={menu.name}
            className={open?.id === menu.id ? "mbtn open" : "mbtn"}
            onMouseDown={(event) => {
              event.stopPropagation();
              if (open?.id === menu.id) return setOpen(null);
              openMenu(menu.id, event.currentTarget);
            }}
            onMouseEnter={(event) => { if (open && open.id !== menu.id && open.id !== "account") openMenu(menu.id, event.currentTarget); }}>
            {menu.name}
          </div>
        ))}
      </nav>
      <UndoButtons bar={bar} />
      <div id="docname">{bar.docname}</div>
      <div
        id="acct"
        className={open?.id === "account" ? "menu open" : "menu"}
        role="button"
        tabIndex={-1}
        onMouseDown={(event) => {
          event.stopPropagation();
          if (open?.id === "account") return setOpen(null);
          const rect = event.currentTarget.getBoundingClientRect();
          setOpen({ id: "account", x: Math.max(4, rect.right - 230), y: rect.bottom });
        }}
      >
        {store.user.name}
        {store.offers.inbox.length > 0 && <span className="cbadge" title={`${store.offers.inbox.length} waiting in your Inbox`}>{store.offers.inbox.length}</span>}
      </div>
      {open && <DropDown open={{ ...open, items }} actions={bar.all} guide={bar.guide} onClose={() => setOpen(null)} />}
    </div>
  );
}

/**
 * The mode tabs: Home, Search, Collection, Decks, Trade and Proxies. A tab switches the program to that part.
 * Forge is a separate page, so it passes `leave`, which asks about unsaved edits before opening an address.
 */
export function ModeTabs({ actions, leave }: { actions: Record<string, Action>; leave?: (path: string) => void }) {
  const store = useApp();
  // a card page belongs to the tab it was opened from (0.21.0), so the tab stays marked
  const current = leave ? "forge" : store.view;
  return (
    <div id="modetabs" role="tablist" aria-label="Mode">
      {MODE_TABS.map((tab) => {
        const action = actions[tab.action];
        const on = current === tab.view;
        return (
          <div key={tab.action} role="tab" aria-selected={on} className={on ? "mtab active" : "mtab"} title={action?.key ? `${tab.name} (${action.key})` : tab.name}
            onClick={() => { if (leave) leave(appPath(tab.view as AppAddress["view"])); else if (action) store.pressTab(tab.view as Parameters<typeof store.pressTab>[0]); }}>
            {tab.name}
            {tab.view === "trade" && store.waitingTrades > 0 && <span className="cbadge">{store.waitingTrades}</span>}
          </div>
        );
      })}
      {!isApp() && <a role="tab" aria-selected={!!leave} className={leave ? "mtab active" : "mtab"} href={FORGE_HOME}
        onClick={(event) => { if (leave) { event.preventDefault(); leave(FORGE_HOME); } }}>Forge</a>}
    </div>
  );
}

/**
 * Undo and Redo as arrow buttons in the top bar (0.19.0), on the desktop after the Help menu and in the phone's top bar.
 * The tooltip names the change; a button with nothing to undo or redo is greyed out.
 */
export function UndoButtons({ bar, phone = false }: { bar: Pick<Bar, "all" | "undo" | "redo">; phone?: boolean }) {
  const button = (id: "undo" | "redo", can: boolean) => {
    const action = bar.all[id];
    const tip = `${action?.label ?? (id === "undo" ? "Undo" : "Redo")} (${id === "undo" ? "Ctrl+Z" : "Ctrl+Y"})`;
    return (
      <button key={id} type="button" className={phone ? "pbtn undobtn" : "tbicon"} data-action={id} title={tip} aria-label={tip} disabled={!can}
        onMouseDown={(event) => event.stopPropagation()} onClick={() => action?.run()}>
        <Icon name={id} />
      </button>
    );
  };
  return (
    <span className={phone ? "pundo" : "tbundo"} role="group" aria-label="Undo and redo">
      {button("undo", bar.undo)}
      {button("redo", bar.redo)}
    </span>
  );
}
