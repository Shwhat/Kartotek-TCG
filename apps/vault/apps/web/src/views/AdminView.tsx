// ---------- Administration: accounts, sign-up, cards and pictures (with first-run setup), storage, devices, security, server, activity ----------
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { request } from "../api";
import { bytes } from "../bytes";
import { type PictureStatus, picturesLeft, updateProgress } from "../downloads";
import { choiceDialog, closeDialog, confirmDialog, customDialog, dialog } from "../components/Dialog";
import { Picker } from "../components/Picker";
import { RulesStatus } from "../components/RulesPages";
import { useApp } from "../store";
import { usePolling } from "../polling";
import type { CatalogStatus } from "../types";

const SIZES = ["small", "normal", "large", "png", "art_crop", "border_crop"] as const;
type Size = (typeof SIZES)[number];
const SIZE_NAMES: Record<Size, [string, string]> = {
  small: ["Small", "Lists and the Deck list panel"], normal: ["Normal", "Grid, binder and search"], large: ["Large", "Card page and hover previews"],
  png: ["Full-size PNG", "Printing proxies"], art_crop: ["Art crop", "Card maker and picture search"], border_crop: ["Border crop", "Proxies without the black border"],
};
// rough average picture sizes until they are measured
const ROUGH_BYTES: Record<Size, number> = { small: 10_000, normal: 75_000, large: 180_000, png: 1_000_000, art_crop: 65_000, border_crop: 150_000 };

type Settings = {
  offline: boolean;
  signup: "open" | "closed" | "invite"; sessionDays: number; attemptLimit: number; minPasswordLength: number; serverName: string; updateIntervalHours: number;
  extraLanguages: boolean; cardLanguages: string[]; languagePictures: boolean; pictureSizes: Size[]; picturesDir: string; minFreeGb: number; backupIntervalHours: number; backupKeep: number; backupDir: string;
  setupDone: boolean; pictureEstimates: Partial<Record<Size, { bytes: number; at: string }>>;
};
type Space = { free: number; total: number } | null;
type PictureSummary = {
  folder: string; defaultFolder: string; available: boolean; locked: string | null; drive: Space; printings: number;
  sizes: Record<Size, { files: number; bytes: number }>; estimates: Settings["pictureEstimates"];
  status: PictureStatus;
  moving: { to: string; copied: boolean; error: string | null } | null;
};
type Overview = {
  settings: Settings; locks: Partial<Record<keyof Settings | "secureCookie", string>>; version: string; uptimeSeconds: number;
  storage: { dataFolder: string; databaseBytes: number; drive: Space; backupFolder: string; backups: Array<{ name: string; size: number; at: string }> };
  pictures: PictureSummary;
};
type Account = {
  id: number; name: string; createdAt: string; lastSignInAt: string | null; admin: boolean; disabled: boolean; mustChange: boolean;
  devices: number; collections: number; decks: number; cards: number; you: boolean;
};

const TABS = [
  ["accounts", "Accounts"], ["signup", "Sign-up"], ["cards", "Cards and pictures"],
  ["storage", "Storage and backups"], ["devices", "Devices"], ["security", "Security"], ["server", "Server"], ["activity", "Activity"],
] as const;
export type AdminTab = (typeof TABS)[number][0];

const when = (value: string | null | undefined) => (value ? new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`).toLocaleString() : "Never");
const duration = (seconds: number) => {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [days ? `${days} d` : "", hours ? `${hours} h` : "", `${minutes} min`].filter(Boolean).join(" ");
};

/** The estimated download of a picture size: printings times the measured (or rough) average picture. */
export function estimate(summary: Pick<PictureSummary, "printings" | "estimates">, size: Size): { bytes: number; measured: boolean } {
  const measured = summary.estimates[size]?.bytes;
  return { bytes: summary.printings * (measured ?? ROUGH_BYTES[size]), measured: !!measured };
}

function Locked({ by }: { by?: string }) {
  return by ? <p className="note">Set by {by} on the server and cannot be changed here.</p> : null;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="admsec"><h3>{title}</h3>{children}</section>;
}

/** A folder chooser for folders on the server (the picture and backup folders). */
export function chooseServerFolder(title: string, start: string, onChoose: (path: string) => void) {
  function Browser({ close }: { close: () => void }) {
    const [state, setState] = useState<{ path: string; parent: string | null; folders: string[]; space: Space } | null>(null);
    const [path, setPath] = useState(start);
    const [error, setError] = useState("");
    // counts what the person did, so a slow answer never replaces a newer path
    const latest = useRef(0);
    const open = useCallback((wanted: string) => {
      const turn = ++latest.current;
      request<{ path: string; parent: string | null; folders: string[]; space: Space }>(`/api/admin/folders?path=${encodeURIComponent(wanted)}`)
        .then((value) => {
          if (turn !== latest.current) return;
          setState(value);
          setPath(value.path);
          setError("");
        })
        .catch((reason) => { if (turn === latest.current) setError(reason instanceof Error ? reason.message : "That folder cannot be opened."); });
    }, []);
    useEffect(() => open(start), [open]);
    return (
      <div className="folderpick">
        <div className="prow"><label htmlFor="fp-path">Folder</label>
          <input id="fp-path" value={path} onChange={(event) => { latest.current++; setPath(event.target.value); }}
            onKeyDown={(event) => { if (event.key === "Enter") open((event.target as HTMLInputElement).value); }} /></div>
        {error && <p className="note err">{error}</p>}
        <div className="folderlist" role="listbox" aria-label="Folders">
          {state?.parent && <button type="button" className="row" onClick={() => open(state.parent!)}>.. (up one folder)</button>}
          {state?.folders.map((name) => (
            <button key={name} type="button" className="row" onClick={() => open(`${state.path.replace(/[\\/]$/, "")}/${name}`)}>{name}</button>
          ))}
          {state && !state.folders.length && <p className="note">No folders inside</p>}
        </div>
        {state?.space && <p className="note">{bytes(state.space.free)} free of {bytes(state.space.total)} on this drive</p>}
        <div className="choicerow">
          <button type="button" className="btn primary" disabled={!path.trim()} onClick={() => { close(); onChoose(path); }}>Use this folder</button>
        </div>
      </div>
    );
  }
  customDialog(title, (close) => <Browser close={close} />, 560, "Cancel");
}

export function AdminView() {
  const store = useApp();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const tab = store.adminTab as AdminTab;
  const load = useCallback(async () => {
    try {
      setOverview(await request<Overview>("/api/admin/overview"));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Administration could not be loaded.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const save = useCallback(async (changes: Partial<Settings>, message = "Settings saved") => {
    try {
      await request("/api/admin/settings", { method: "PUT", body: JSON.stringify(changes) });
      store.flash(message);
      await load();
    } catch (reason) {
      store.fail(reason, "Could not save the settings.");
    }
  }, [load, store]);
  return (
    <div className="view aboutview" id="view-admin">
      <div id="pagetabs">
        <span className="phname">Administration</span>
        {overview && <span className="phwhere">Version {overview.version}</span>}
        <button type="button" className="btn small closebtn" onClick={store.closeAdmin} aria-label="Close Administration">Close</button>
      </div>
      <div className="aboutwrap">
        <div className="about">
          <nav className="abtoc" aria-label="Administration pages">
            {TABS.map(([id, label]) => (
              <a key={id} href={`#${id}`} className={id === tab ? "on" : ""} onClick={(event) => { event.preventDefault(); store.setAdminTab(id); }}>{label}</a>
            ))}
          </nav>
          <Picker className="abselect" label="Administration page" value={tab} onChange={(value) => store.setAdminTab(value as AdminTab)}
            options={TABS.map(([id, label]) => ({ value: id, label }))} />
          <article className="abpage admpage">
            {error && <p className="note err">{error}</p>}
            {overview && tab === "accounts" && <AccountsTab />}
            {overview && tab === "signup" && <SignupTab overview={overview} save={save} />}
            {overview && tab === "cards" && <CardsTab overview={overview} save={save} reload={load} />}
            {overview && tab === "storage" && <StorageTab overview={overview} save={save} reload={load} />}
            {overview && tab === "devices" && <DevicesTab />}
            {overview && tab === "security" && <SecurityTab overview={overview} save={save} />}
            {overview && tab === "server" && <ServerTab overview={overview} save={save} />}
            {overview && tab === "activity" && <ActivityTab />}
          </article>
        </div>
      </div>
    </div>
  );
}

type TabProps = { overview: Overview; save: (changes: Partial<Settings>, message?: string) => Promise<void>; reload?: () => Promise<void> };

function useCatalog(): [CatalogStatus | null, () => void] {
  const { catalog, refreshCatalogStatus } = useApp();
  useEffect(refreshCatalogStatus, [refreshCatalogStatus]);
  return [catalog, refreshCatalogStatus];
}

function SizeChecks({ summary, chosen, onChange }: { summary: PictureSummary; chosen: Size[]; onChange: (sizes: Size[]) => void }) {
  const total = chosen.reduce((sum, size) => sum + estimate(summary, size).bytes, 0);
  return (
    <>
      <div className="admscroll"><table className="admtable">
        <thead><tr><th /><th>Picture size</th><th>Used for</th><th>Estimated download</th><th>Saved now</th></tr></thead>
        <tbody>
          {SIZES.map((size) => {
            const guess = estimate(summary, size);
            return (
              <tr key={size}>
                <td><input type="checkbox" aria-label={SIZE_NAMES[size][0]} checked={chosen.includes(size)}
                  onChange={(event) => onChange(event.target.checked ? [...chosen, size] : chosen.filter((item) => item !== size))} /></td>
                <td>{SIZE_NAMES[size][0]}</td>
                <td className="sub">{SIZE_NAMES[size][1]}</td>
                <td>{!summary.printings ? <span className="sub">Known after the card download</span> : <>{guess.measured ? "" : "About "}{bytes(guess.bytes)}</>}</td>
                <td className="sub">{summary.sizes[size]?.files ? `${summary.sizes[size].files.toLocaleString()} pictures, ${bytes(summary.sizes[size].bytes)}` : "None"}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      <p className="note">{summary.printings ? `Selected: about ${bytes(total)} for ${summary.printings.toLocaleString()} pictures per size.` : ""}
        {summary.drive ? ` ${bytes(summary.drive.free)} free on the picture drive.` : ""}</p>
    </>
  );
}

function FolderRow({ summary, onChoose }: { summary: PictureSummary; onChoose: (path: string) => void }) {
  return (
    <>
      <div className="prow"><label>Picture folder</label><span className="pathtext">{summary.folder}</span></div>
      {!summary.available && <p className="note err">Picture folder not available. Reconnect the drive to see installed pictures.</p>}
      <Locked by={summary.locked ?? undefined} />
      {!summary.locked && (
        <div className="btnrow">
          <button type="button" className="btn" onClick={() => chooseServerFolder("Picture folder", summary.folder, onChoose)}>Choose folder...</button>
        </div>
      )}
    </>
  );
}

function AccountsTab() {
  const store = useApp();
  const { fail } = store;
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const load = useCallback(() => request<Account[]>("/api/admin/accounts").then(setAccounts).catch((reason) => fail(reason, "Could not load the accounts.")), [fail]);
  usePolling(load, 60_000);
  const act = async (run: () => Promise<unknown>, message: string) => {
    try {
      await run();
      store.flash(message);
      load();
    } catch (reason) {
      store.fail(reason, "That did not work.");
    }
  };
  const showPassword = (name: string, password: string) => customDialog(`Password for ${name}`, () => (
    <>
      <p>Give this temporary password to {name}. They choose their own password the first time they sign in.</p>
      <p className="bigcode" aria-label="Temporary password">{password}</p>
    </>
  ), 420, "Done");
  const create = () => dialog("New account", [["name", "User name", "", "text"], ["admin", "Make this account an admin", false, "check"]], async (values) => {
    try {
      const made = await request<{ name: string; password: string }>("/api/admin/accounts", { method: "POST", body: JSON.stringify({ name: values.name, admin: values.admin === true }) });
      load();
      showPassword(made.name, made.password);
    } catch (reason) {
      store.fail(reason, "Could not create the account.");
      return false;
    }
  }, "Create");
  const remove = async (account: Account) => {
    const others = (accounts ?? []).filter((item) => item.id !== account.id);
    const answer = await choiceDialog(`Delete ${account.name}`, <>Delete the account {account.name}? Its {account.collections} collections and {account.decks} decks can move to another account first.</>, [
      ["move", "Move them, then delete", true], ["all", "Delete everything"],
    ]);
    if (answer === "all") {
      if (await confirmDialog(`Delete ${account.name}`, `Delete ${account.name} with every collection, deck and trade? This cannot be undone.`, "Delete")) {
        await act(() => request(`/api/admin/accounts/${account.id}`, { method: "DELETE" }), `${account.name} deleted`);
      }
    } else if (answer === "move") {
      dialog(`Move ${account.name}'s collections and decks`, [["to", "Move them to", String(others[0]?.id ?? ""), "select", others.map((item) => [String(item.id), item.name])]], async (values) => {
        await act(() => request(`/api/admin/accounts/${account.id}?transferTo=${values.to}`, { method: "DELETE" }), `${account.name} deleted, collections and decks moved`);
      }, "Move and delete");
    }
  };
  return (
    <>
      <h1>Accounts</h1>
      <div className="btnrow"><button type="button" className="btn primary" onClick={create}>New account...</button></div>
      {!accounts ? <p className="note">Loading</p> : (
        <table className="admtable">
          <thead><tr><th>Account</th><th>Created</th><th>Last sign-in</th><th>Devices</th><th>Collections</th><th>Decks</th><th>Cards</th><th /></tr></thead>
          <tbody>
            {accounts.map((account) => (
              <tr key={account.id} className={account.disabled ? "off" : ""}>
                <td><b>{account.name}</b>{account.you && <span className="badge">You</span>}{account.admin && <span className="badge">Admin</span>}
                  {account.disabled && <span className="badge miss">Turned off</span>}{account.mustChange && <span className="badge">New password needed</span>}</td>
                <td className="sub">{when(account.createdAt)}</td>
                <td className="sub">{when(account.lastSignInAt)}</td>
                <td>{account.devices}</td><td>{account.collections}</td><td>{account.decks}</td><td>{account.cards.toLocaleString()}</td>
                <td className="admacts">
                  <button type="button" className="btn small" onClick={() => void act(async () => {
                    const answer = await request<{ password: string }>(`/api/admin/accounts/${account.id}/password`, { method: "POST" });
                    showPassword(account.name, answer.password);
                  }, `Password of ${account.name} reset`)}>Reset password</button>
                  {!account.you && <button type="button" className="btn small" onClick={() => void act(() => request(`/api/admin/accounts/${account.id}`, { method: "PUT", body: JSON.stringify({ disabled: !account.disabled }) }),
                    account.disabled ? `${account.name} turned on` : `${account.name} turned off`)}>{account.disabled ? "Turn on" : "Turn off"}</button>}
                  <button type="button" className="btn small" onClick={() => void act(() => request(`/api/admin/accounts/${account.id}`, { method: "PUT", body: JSON.stringify({ admin: !account.admin }) }),
                    account.admin ? `${account.name} is no longer an admin` : `${account.name} is an admin`)}>{account.admin ? "Remove admin" : "Make admin"}</button>
                  <button type="button" className="btn small" onClick={() => void act(() => request(`/api/admin/accounts/${account.id}/signout`, { method: "POST" }), `${account.name} signed out everywhere`)}>Sign out everywhere</button>
                  {!account.you && <button type="button" className="btn small" onClick={() => void remove(account)}>Delete...</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function SignupTab({ overview, save }: TabProps) {
  const store = useApp();
  const [invites, setInvites] = useState<Array<{ code: string; note: string; createdBy: string; createdAt: string; usedBy: string | null; usedAt: string | null }> | null>(null);
  const load = useCallback(() => { void request<typeof invites>("/api/admin/invites").then(setInvites).catch(() => setInvites([])); }, []);
  useEffect(load, [load]);
  const mode = overview.settings.signup;
  return (
    <>
      <h1>Sign-up</h1>
      <div className="seg" role="group" aria-label="Who can create an account">
        {([["open", "Open"], ["invite", "Invite codes"], ["closed", "Closed"]] as const).map(([value, label]) => (
          <button key={value} type="button" className={mode === value ? "on" : ""} aria-pressed={mode === value} disabled={!!overview.locks.signup}
            onClick={() => void save({ signup: value }, `Sign-up is ${label.toLowerCase()}`)}>{label}</button>
        ))}
      </div>
      <p className="note">{mode === "open" ? "Anyone who can reach this server can create an account." : mode === "invite" ? "New accounts need a one-time invite code." : "Only admins can create accounts, in Accounts."}</p>
      <Locked by={overview.locks.signup} />
      <Section title="Invite codes">
        <div className="btnrow"><button type="button" className="btn" onClick={() => dialog("New invite code", [["note", "Who it is for (optional)", "", "text"]], async (values) => {
          try {
            const made = await request<{ code: string }>("/api/admin/invites", { method: "POST", body: JSON.stringify({ note: values.note }) });
            load();
            customDialog("Invite code", () => <><p>Give this code to the person. It works once.</p><p className="bigcode">{made.code}</p></>, 380, "Done");
          } catch (reason) {
            store.fail(reason, "Could not create the code.");
          }
        }, "Create")}>New invite code...</button></div>
        {!invites?.length ? <p className="note">No invite codes</p> : (
          <table className="admtable">
            <thead><tr><th>Code</th><th>For</th><th>Made</th><th>Used by</th><th /></tr></thead>
            <tbody>{invites.map((invite) => (
              <tr key={invite.code}>
                <td className="mono">{invite.code}</td><td>{invite.note}</td><td className="sub">{when(invite.createdAt)} by {invite.createdBy}</td>
                <td>{invite.usedBy ? `${invite.usedBy}, ${when(invite.usedAt)}` : <span className="sub">Not used</span>}</td>
                <td><button type="button" className="btn small" onClick={() => void request(`/api/admin/invites/${invite.code}`, { method: "DELETE" }).then(load)}>Remove</button></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </Section>
    </>
  );
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English", es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", ja: "Japanese", ko: "Korean", ru: "Russian",
  zhs: "Simplified Chinese", zht: "Traditional Chinese", ph: "Phyrexian", qya: "Quenya", he: "Hebrew", la: "Latin", grc: "Ancient Greek", ar: "Arabic", sa: "Sanskrit",
};
/** The printed languages Scryfall has besides English, in the order Card languages lists them. */
const OFFICIAL_LANGUAGES = ["es", "fr", "de", "it", "pt", "ja", "ko", "ru", "zhs", "zht"];
type LanguageMode = "default" | "all" | "chosen";
type Estimate = { printings: number; growthBytes: number; downloadBytes: number | null; picturesBytes: number };
type Part = { part: string; count: number; at: string | null };

type MtgjsonStatus = { precons?: { catalog: number; installed: number; resolved: number; unresolved: number }; parts: Array<Part & { bytes: number | null; result: string }>; unmatched: number; history: "downloaded" | "skipped" | "ask"; updating: string[] };

/**
 * Everything else the card database holds, from Scryfall and MTGJSON in one table: each part with its count and date,
 * and for MTGJSON its size on disk and the result of its last run. Below it, the MTGJSON updates and the one-time
 * question about the 90-day price history.
 */
function OtherCardData({ catalog }: { catalog: CatalogStatus | null }) {
  const store = useApp();
  const [saved, setSaved] = useState<{ parts: Part[]; removedHeld: number } | null>(null);
  const [status, setStatus] = useState<MtgjsonStatus | null>(null);
  const [size, setSize] = useState<number | null | undefined>(undefined);
  const updatedAt = catalog?.updatedAt ?? null;
  const updating = !!catalog?.update.isUpdating;
  useEffect(() => { void request<typeof saved>("/api/admin/card-database").then(setSaved).catch(() => setSaved(null)); }, [updatedAt, updating]);
  const load = useCallback(() => request<MtgjsonStatus>("/api/admin/mtgjson").then(setStatus).catch((reason) => console.error("Could not refresh MTGJSON status", reason)), []);
  useEffect(() => { void load(); }, [load, updatedAt, updating]);
  // while an update runs, the parts are read again every few seconds
  usePolling(load, 4000, !!status?.updating.length, false);
  if (!saved && !status) return null;
  const run = (what: "data" | "prices" | "history") => void request<{ waiting: boolean }>("/api/admin/mtgjson/update", { method: "POST", body: JSON.stringify({ what }) })
    .then(({ waiting }) => { store.refreshDownloads(); store.flash(waiting ? "This update starts after the current update" : what === "history" ? "Downloading the 90-day price history" : what === "prices" ? "Updating today's prices" : "Updating the MTGJSON data"); void load(); })
    .catch((reason: unknown) => store.fail(reason, "Could not start the update."));
  return (
    <Section title="Other card data">
      {status?.precons && <p role="status">Precons — {status.precons.catalog} listed, {status.precons.installed} installed, {status.precons.resolved} verified, {status.precons.unresolved} unresolved lines.
        {status.precons.resolved < status.precons.catalog && <button className="btn small" disabled={status.updating.includes("data")} onClick={() => run("data")}>Repair precons</button>}</p>}
      <div className="admscroll"><table className="admtable">
        <thead><tr><th>Part</th><th>Count</th><th>Size</th><th>Updated</th><th>Last run</th></tr></thead>
        {saved && (
          <tbody>
            <tr className="group"><th colSpan={5} scope="rowgroup">Scryfall</th></tr>
            {saved.parts.filter((part) => part.part !== "Card printings").map((part) => (
              <tr key={part.part}><td>{part.part}</td>
                <td>{part.count.toLocaleString()}{part.part === "Price history" && catalog?.priceHistoryDays ? ` (${catalog.priceHistoryDays} ${catalog.priceHistoryDays === 1 ? "day" : "days"})` : ""}</td>
                <td /><td>{part.at && part.at === updatedAt ? <span className="sub">With the card database</span> : when(part.at)}</td><td /></tr>
            ))}
          </tbody>
        )}
        {status && (
          <tbody>
            <tr className="group"><th colSpan={5} scope="rowgroup">MTGJSON</th></tr>
            {status.parts.map((part) => (
              <tr key={part.part}><td>{part.part}</td><td>{part.count.toLocaleString()}</td><td>{part.bytes === null ? "" : bytes(part.bytes)}</td><td>{when(part.at)}</td>
                <td className={part.result === "Failed" ? "err" : part.result === "Kept previous copy" ? "warn" : ""}>{part.result || "Not run yet"}</td></tr>
            ))}
          </tbody>
        )}
      </table></div>
      {!!saved?.removedHeld && <p className="note">{saved.removedHeld} removed {saved.removedHeld === 1 ? "printing is" : "printings are"} still held in collections or decks.</p>}
      {status && status.unmatched > 0 && <p className="note">{status.unmatched.toLocaleString()} MTGJSON printings match no card in the database. Their records are kept.</p>}
      {status && (
        <div className="btnrow">
          <button type="button" className="btn small" disabled={status.updating.includes("data")} onClick={() => run("data")}>Update MTGJSON data now</button>
          <button type="button" className="btn small" disabled={status.updating.includes("prices")} onClick={() => run("prices")}>Update prices now</button>
        </div>
      )}
      {status?.history === "ask" && (
        <div className="admbox">
          <p><b>90-day price history.</b> Every store's prices for the last 90 days, so the price charts start with history. The download is {size ? bytes(size) : size === null ? "of unknown size" : "optional"}.</p>
          <div className="btnrow">
            <button type="button" className="btn small primary" disabled={status.updating.includes("history")} onClick={() => run("history")}>Download price history</button>
            <button className="btn small" onClick={() => void request<{bytes:number|null}>("/api/admin/mtgjson/history-size").then(v => setSize(v.bytes)).catch(() => setSize(null))}>Check download size</button>
            <button type="button" className="btn small" onClick={() => void request("/api/admin/mtgjson/history/skip", { method: "POST" }).then(load)}>Skip</button>
          </div>
          <p className="note">If you skip this, price charts start from today.</p>
        </div>
      )}
      {status && status.history !== "ask" && <p className="note">90-day price history: {status.history === "downloaded" ? "downloaded" : "skipped"}. <button type="button" className="lnk" disabled={status.updating.includes("history")} onClick={() => run("history")}>Download it now</button></p>}
    </Section>
  );
}

/** Card languages: English and unofficial languages, all languages, or chosen ones, with the size shown before saving. */
function CardLanguages({ overview, save, catalog }: TabProps & { catalog: CatalogStatus | null }) {
  const settings = overview.settings;
  const startMode: LanguageMode = !settings.cardLanguages.length ? (settings.extraLanguages ? "default" : "chosen")
    : settings.cardLanguages.length === OFFICIAL_LANGUAGES.length && settings.extraLanguages ? "all" : "chosen";
  const [mode, setMode] = useState<LanguageMode>(startMode);
  const [chosen, setChosen] = useState<string[]>(settings.cardLanguages);
  const [extra, setExtra] = useState(settings.extraLanguages);
  const [pictures, setPictures] = useState(settings.languagePictures);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const languages = mode === "all" ? OFFICIAL_LANGUAGES : mode === "default" ? [] : chosen;
  const unofficial = mode === "chosen" ? extra : true;
  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      void request<Estimate>("/api/admin/card-languages/estimate", { method: "POST", body: JSON.stringify({ cardLanguages: languages, extraLanguages: unofficial, languagePictures: pictures }) })
        .then((value) => { if (live) setEstimate(value); }).catch(() => { if (live) setEstimate(null); });
    }, 250);
    return () => { live = false; window.clearTimeout(timer); };
  }, [languages.join(","), unofficial, pictures]); // eslint-disable-line react-hooks/exhaustive-deps
  const changed = languages.join(",") !== settings.cardLanguages.join(",") || unofficial !== settings.extraLanguages || pictures !== settings.languagePictures;
  const locked = overview.locks.extraLanguages ?? overview.locks.cardLanguages;
  return (
    <Section title="Card languages">
      {!!catalog?.languages?.length && <p className="note">Printings saved now: {catalog.languages.map((item) => `${LANGUAGE_NAMES[item.lang] ?? item.lang} ${item.count.toLocaleString()}`).join(", ")}</p>}
      <div className="radios" role="radiogroup" aria-label="Card languages">
        <label className="check"><input type="radio" name="langmode" checked={mode === "default"} disabled={!!locked} onChange={() => setMode("default")} /> English and unofficial languages</label>
        <label className="check"><input type="radio" name="langmode" checked={mode === "all"} disabled={!!locked} onChange={() => setMode("all")} /> All languages</label>
        <label className="check"><input type="radio" name="langmode" checked={mode === "chosen"} disabled={!!locked} onChange={() => setMode("chosen")} /> Chosen languages</label>
      </div>
      {mode === "chosen" && (
        <div className="langgrid">
          {OFFICIAL_LANGUAGES.map((lang) => (
            <label key={lang} className="check"><input type="checkbox" checked={chosen.includes(lang)} disabled={!!locked}
              onChange={(event) => setChosen(event.target.checked ? OFFICIAL_LANGUAGES.filter((item) => item === lang || chosen.includes(item)) : chosen.filter((item) => item !== lang))} /> {LANGUAGE_NAMES[lang]}</label>
          ))}
          <label className="check"><input type="checkbox" checked={extra} disabled={!!locked} onChange={(event) => setExtra(event.target.checked)} /> Unofficial languages (Phyrexian, Quenya and others)</label>
        </div>
      )}
      <label className="check"><input type="checkbox" checked={pictures} disabled={!!locked} onChange={(event) => setPictures(event.target.checked)} /> Pictures of other languages</label>
      {estimate && (
        <table className="admtable kv"><tbody>
          <tr><th>Printings kept</th><td>About {estimate.printings.toLocaleString()} besides English</td></tr>
          <tr><th>Download</th><td>{estimate.downloadBytes === null ? (languages.length || unofficial ? "Scryfall's All Cards file" : "None") : `${bytes(estimate.downloadBytes)} (Scryfall's All Cards file) with each update`}</td></tr>
          <tr><th>Database growth</th><td>About {bytes(estimate.growthBytes)}</td></tr>
          {pictures && <tr><th>Pictures</th><td>About {bytes(estimate.picturesBytes)} in the picture sizes chosen</td></tr>}
        </tbody></table>
      )}
      <p className="note">Languages taken out are removed at the next update, except printings that copies, deck cards or trades use.</p>
      <Locked by={locked} />
      <div className="btnrow"><button type="button" className="btn primary" disabled={!changed || !!locked}
        onClick={() => void save({ cardLanguages: languages, extraLanguages: unofficial, languagePictures: pictures }, "Card languages saved. The next card database update applies them")}>Save languages</button></div>
    </Section>
  );
}

function NumberSetting({ id, label, value, locked, min, max, unit, onSave }: { id: string; label: string; value: number; locked?: string; min: number; max: number; unit: string; onSave: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <div className="prow"><label htmlFor={id}>{label}</label>
      <span className="rangebox">
        <input id={id} type="number" min={min} max={max} value={text} disabled={!!locked} onChange={(event) => setText(event.target.value)} />
        <span className="sub">{unit}</span>
        <button type="button" className="btn small" disabled={!!locked || text === String(value)} onClick={() => onSave(Number(text))}>Save</button>
      </span>
    </div>
  );
}

/** Everything about card data and pictures on one page. On a new server it opens by itself, with the setup note on top. */
function DataManager({overview,save,reload}: TabProps) {
  const {settings, pictures, storage} = overview;
  const store = useApp();
  const [preset,setPreset] = useState(settings.setupDone || settings.pictureSizes.length ? "Custom" : "Essential");
  const [history,setHistory] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  type Scanner = { source: string | null; local: boolean; installed: {rows:number; bytes:number} | null };
  const [scanner,setScanner] = useState<Scanner>();
  useEffect(() => {
    void request<Scanner>("/api/admin/scanner-pack").then(setScanner).catch(() => setMessage("Could not check scanner availability."));
  },[]);
  const sizes: Size[] = preset === "Essential" ? ["small"] : preset === "Recommended" ? ["small","normal"] :
    preset === "Complete" ? [...SIZES] : settings.pictureSizes;
  const faces = pictures.printings || 125000;
  const media = sizes.reduce((total,size) => total + faces * (pictures.estimates[size]?.bytes ?? ROUGH_BYTES[size]),0);
  const installed = Object.values(pictures.sizes).reduce((total,size) => total + size.bytes,0);
  const start = async () => {
    setBusy(true);
    try {
      await request("/api/admin/settings",{method:"PUT",body:JSON.stringify({
        pictureSizes:sizes, ...(preset === "Complete" ? {languagePictures:true} : {}),
      })});
      await reload?.();
      await request("/api/catalog/update",{method:"POST"});
      setMessage("Updating the catalog and rules. Follow progress below.");
      store.refreshDownloads();
      if (history) await request("/api/admin/mtgjson/update",{method:"POST",body:JSON.stringify({what:"history"})});
    } catch (error) { setMessage(error instanceof Error ? error.message : "Check available space and retry."); }
    finally { setBusy(false); }
  };
  return <Section title="Data Manager">
    <p>Downloads are shared by everyone on this server. Phones need a separate download.</p>
    <label><input type="checkbox" checked={settings.offline} onChange={e => void save({offline:e.target.checked})}/> Server offline mode</label>
    <p className="note">Suspend external requests and scheduled downloads. You can still use installed data over your local network.</p>
    <label>Download preset <select value={preset} onChange={e => setPreset(e.target.value)}>
      {["Essential","Recommended","Complete","Custom"].map(name => <option key={name}>{name}</option>)}
    </select></label>
    <p>Cards, sets, rulings, tags, symbols, card backs, rules, prices, boosters, products and precons.
      Pictures — {sizes.map(size => SIZE_NAMES[size][0]).join(", ") || "none"}. Use Card languages and Pictures below to customize.</p>
    <label><input type="checkbox" checked={history} onChange={e => setHistory(e.target.checked)}/> Include 90 days of price history</label>
    <p>Estimated picture transfer and storage {bytes(media)} for about {faces.toLocaleString()} faces per size.
      Allow roughly 1 GB for temporary catalog files and 1.5 GB for the core catalog. History and extra languages need additional space.</p>
    <p>Current database {bytes(storage.databaseBytes)} · Pictures {bytes(installed)} · Free on data drive {storage.drive ? bytes(storage.drive.free) : "unknown"} · Free on picture drive {pictures.drive ? bytes(pictures.drive.free) : "unknown"}</p>
    <button type="button" className="btn primary" disabled={busy || settings.offline} onClick={() => void start()}>Install or repair selected data</button>
    <p>Visual scanner — {scanner ? scanner.source ?? "No source configured" : "Checking"} · {scanner?.installed ? scanner.installed.rows.toLocaleString()+" faces installed" : "Use text recognition without an index"}</p>
    {scanner?.source && <button type="button" className="btn" disabled={busy || (settings.offline && !scanner.local)} onClick={() => {
      setBusy(true);
      void request<Scanner>("/api/admin/scanner-pack",{method:"POST"}).then(next => {setScanner(next);setMessage("Visual index installed.");})
        .catch(e => setMessage(String(e))).finally(() => setBusy(false));
    }}>Install or update visual index</button>}
    <button type="button" className="btn" disabled={busy} onClick={async () => {
      setBusy(true);
      setMessage("Checking both faces of each selected printing…");
      try {
        const data = await request<{results:Array<{size:string;verified:number;expected:number;missing:number}>;symbols:number;backs:number}>("/api/admin/pictures/verify",{method:"POST"});
        const counts = data.results.map(r => r.size+" "+r.verified+"/"+r.expected+" ("+r.missing+" missing)").join(" · ");
        setMessage((counts || "No picture sizes selected") + " · " + data.symbols + " symbols · " + data.backs + " card backs. Use PNG for full-quality printing.");
      } catch (error) { setMessage(String(error)); } finally { setBusy(false); }
    }}>Verify installed pictures</button>
    <p role="status">{message}</p>
  </Section>;
}

function CardsTab({ overview, save, reload }: TabProps) {
  const store = useApp();
  const [catalog, load] = useCatalog();
  const update = () => void request<{ update?: CatalogStatus["update"] }>("/api/catalog/update", { method: "POST" })
    .then(({ update: next }) => {
      store.flash(next?.waiting ? "The card database update starts after the current update" : "Card database update started");
      load();
      store.refreshDownloads();
    })
    .catch((reason) => store.fail(reason, "Could not start the update."));
  const changes = catalog?.migrations;
  return (
    <>
      <h1>Cards and pictures</h1>
      {!overview.settings.setupDone && (
        <div className="admbox" role="region" aria-label="Set up this server">
          <p><b>Set up this server.</b> Download the card database, tick the picture sizes to keep, and choose the picture folder. You can skip any of these and change them here later.</p>
          <div className="btnrow"><button type="button" className="btn primary" onClick={() => void save({ setupDone: true }, "Setup finished")}>Finish setup</button></div>
        </div>
      )}
      <DataManager overview={overview} save={save} reload={reload} />
      <DownloadsNow />
      <Section title="Card database">
        {!catalog ? <p className="note">Loading</p> : (
          <table className="admtable kv"><tbody>
            <tr><th>Printings</th><td>{catalog.printingCount.toLocaleString()}</td></tr>
            <tr><th>Last update</th><td>{when(catalog.updatedAt)}{changes && (changes.merged || changes.removed) ? `, ${changes.merged} printings merged, ${changes.removed} removed` : ""}{catalog.update.waiting ? ". An update is waiting" : catalog.update.isUpdating ? ". Updating now" : ""}</td></tr>
            {catalog.update.lastError && <tr><th>Last error</th><td className="err">{catalog.update.lastError}</td></tr>}
            {!!catalog.skipped?.count && <tr><th>Skipped cards</th><td>{catalog.skipped.count}: {catalog.skipped.names.join(", ")}</td></tr>}
          </tbody></table>
        )}
        {catalog && !catalog.updatedAt && <p className="note">Card data, rulings, tags and prices, about 400 MB to download.</p>}
        <div className="btnrow">
          <button type="button" className="btn primary" disabled={catalog?.update.isUpdating} onClick={update}>{catalog && !catalog.updatedAt ? "Download the card database" : "Update now"}</button>
        </div>
        <NumberSetting id="adm-interval" label="Update every" value={overview.settings.updateIntervalHours} locked={overview.locks.updateIntervalHours} min={0} max={8760} unit="hours (0 is off)"
          onSave={(updateIntervalHours) => void save({ updateIntervalHours }, updateIntervalHours ? `Card database updates every ${updateIntervalHours} hours` : "Scheduled updates turned off")} />
        <Locked by={overview.locks.updateIntervalHours} />
      </Section>
      <Section title="Magic rules"><RulesStatus /></Section>
      <Pictures overview={overview} save={save} reload={reload} empty={!catalog?.printingCount} />
      <CardLanguages overview={overview} save={save} catalog={catalog} />
      <OtherCardData catalog={catalog} />
    </>
  );
}

/** What runs now, what waits for its turn and how far it is, with the updates that start by themselves. */
function DownloadsNow() {
  const { downloads } = useApp();
  if (!downloads) return null;
  const { running, waiting, pictures } = downloads;
  const name = (label: string, automatic: boolean) => <td>{label}{automatic && <div className="sub">Automatic</div>}</td>;
  const bar = (label: string, done: number | null, total: number | null) => done !== null && !!total && (
    <span className="meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(done, total)}>
      <span className="meterfill" style={{ width: `${Math.min(100, (done / total) * 100)}%` }} />
    </span>
  );
  const left = picturesLeft(pictures);
  // pictures yield to a running update even before the download has noticed it
  const held = left && !pictures.paused && !!running;
  const state = !left ? "" : pictures.paused ? "Paused" : held ? "Waiting" : "Running";
  return (
    <Section title="Downloads and updates">
      {!running && !waiting.length && !left ? <p className="note" role="status">Nothing is downloading or updating.</p> : (
        <table className="admtable downloads">
          <thead><tr><th>Status</th><th>Download</th><th>Progress</th></tr></thead>
          <tbody>
            {running && <tr><td>Running</td>{name(running.label, running.automatic)}<td>{updateProgress(running)}{bar(running.label, running.done, running.total)}</td></tr>}
            {waiting.map((update) => <tr key={update.id}><td>Waiting</td>{name(update.label, update.automatic)}<td className="sub">Starts after the updates above</td></tr>)}
            {left && (
              <tr>
                <td>{state}</td>
                <td>{pictures.size ? `${SIZE_NAMES[pictures.size][0]} pictures` : "Pictures"}</td>
                <td>
                  {pictures.total ? `${pictures.done.toLocaleString()} of ${pictures.total.toLocaleString()}${pictures.failed ? `, ${pictures.failed.toLocaleString()} failed` : ""}` : pictures.paused ? "" : "Starting"}
                  {bar("Pictures", pictures.done, pictures.total)}
                  {held ? <div className="sub">Continues when the updates end</div> : pictures.waitingFor === "browsing" && <div className="sub">Slower while someone is browsing cards</div>}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      <p className="note">Updates run one at a time. Pictures wait for them, and slow down while someone is browsing cards. Prices update by themselves once a day.</p>
    </Section>
  );
}

/** The picture sizes kept on the server, their downloads and their folder. */
function Pictures({ overview, save, reload, empty }: TabProps & { empty: boolean }) {
  const store = useApp();
  const [summary, setSummary] = useState(overview.pictures);
  useEffect(() => setSummary(overview.pictures), [overview.pictures]);
  usePolling(() => request<PictureSummary>("/api/admin/pictures").then(setSummary).catch((reason) => store.fail(reason, "Could not refresh pictures.")), 15000, true, false);
  const call = async (url: string, method: string, message: string, body?: unknown) => {
    try {
      setSummary(await request<PictureSummary>(url, { method, ...(body ? { body: JSON.stringify(body) } : {}) }));
      store.flash(message);
      store.refreshDownloads();
      await reload?.();
    } catch (reason) {
      store.fail(reason, "That did not work.");
    }
  };
  const changeSizes = async (sizes: Size[]) => {
    const removed = overview.settings.pictureSizes.filter((size) => !sizes.includes(size));
    await save({ pictureSizes: sizes }, "Picture sizes saved");
    for (const size of removed) {
      if (!summary.sizes[size]?.files) continue;
      const answer = await choiceDialog("Picture size removed", <>Delete the {summary.sizes[size].files.toLocaleString()} {SIZE_NAMES[size][0].toLowerCase()} pictures already saved ({bytes(summary.sizes[size].bytes)})?</>, [
        ["delete", "Delete them", true], ["keep", "Keep them"],
      ]);
      if (answer === "delete") await call(`/api/admin/pictures/${size}`, "DELETE", `${SIZE_NAMES[size][0]} pictures deleted`);
    }
  };
  const status = store.downloads?.pictures ?? summary.status;
  return (
    <Section title="Pictures">
      <SizeChecks summary={summary} chosen={overview.settings.pictureSizes} onChange={(sizes) => void changeSizes(sizes)} />
      <p role="status">{status.running ? "Pictures are downloading"
        : status.paused ? "Downloads paused" : !overview.settings.pictureSizes.length ? "No picture sizes chosen" : empty ? "Pictures download after the card database" : "Pictures are up to date"}</p>
      {status.lastError && <p className="note err">{status.lastError}</p>}
      <div className="btnrow">
        {status.paused
          ? <button type="button" className="btn" onClick={() => void call("/api/admin/pictures/resume", "POST", "Picture downloads resumed")}>Resume downloads</button>
          : <button type="button" className="btn" onClick={() => void call("/api/admin/pictures/pause", "POST", "Picture downloads paused")}>Pause downloads</button>}
        <button type="button" className="btn" onClick={() => void call("/api/admin/pictures/estimate", "POST", "Picture sizes measured")}>Measure sizes</button>
      </div>
      <NumberSetting id="adm-minfree" label="Minimum free space" value={overview.settings.minFreeGb} min={1} max={10000} unit="GB"
        onSave={(minFreeGb) => void save({ minFreeGb }, `Downloads stop below ${minFreeGb} GB free`)} />
      <FolderRow summary={summary} onChoose={(path) => void call("/api/admin/pictures/move", "POST", "Moving pictures. The old folder is left for you to delete.", { path })} />
      {summary.moving && <p className="note">{summary.moving.error ? `Move failed: ${summary.moving.error}` : summary.moving.copied ? "Pictures moved. The old folder can be deleted." : `Copying pictures to ${summary.moving.to}`}</p>}
    </Section>
  );
}

function StorageTab({ overview, save, reload }: TabProps) {
  const store = useApp();
  const storage = overview.storage;
  const pictureBytes = Object.values(overview.pictures.sizes).reduce((sum, size) => sum + size.bytes, 0);
  const backupNow = async () => {
    try {
      await request("/api/admin/backups", { method: "POST" });
      store.flash("Server backup written");
      await reload?.();
    } catch (reason) {
      store.fail(reason, "Could not write the backup.");
    }
  };
  const restore = async (from?: string, file?: File) => {
    const ok = await confirmDialog("Restore server backup", "Restore this backup? Every account, collection and deck goes back to the backup, and the server restarts. The current data is kept beside it.", "Restore");
    if (!ok) return;
    try {
      if (from) await request(`/api/admin/restore?from=${encodeURIComponent(from)}`, { method: "POST" });
      else await request("/api/admin/restore", { method: "POST", body: file, headers: { "content-type": "application/vnd.sqlite3" } });
      customDialog("Restoring", () => <p>The server is restarting on the restored data. Reload the page in a minute.</p>, 380, "Close");
    } catch (reason) {
      store.fail(reason, "Could not restore the backup.");
    }
  };
  return (
    <>
      <h1>Storage and backups</h1>
      <table className="admtable kv"><tbody>
        <tr><th>Data folder</th><td className="pathtext">{storage.dataFolder}</td></tr>
        <tr><th>Database</th><td>{bytes(storage.databaseBytes)}</td></tr>
        <tr><th>Pictures</th><td>{bytes(pictureBytes)} in {overview.pictures.folder}</td></tr>
        <tr><th>Free space</th><td>{storage.drive ? `${bytes(storage.drive.free)} of ${bytes(storage.drive.total)}` : "Unknown"}</td></tr>
      </tbody></table>
      <Section title="Whole-server backups">
        <p className="note">A server backup holds every account, collection, deck, trade, setting and the card database. Pictures are not included.</p>
        <NumberSetting id="adm-backup" label="Back up every" value={overview.settings.backupIntervalHours} min={0} max={8760} unit="hours (0 is off)"
          onSave={(backupIntervalHours) => void save({ backupIntervalHours })} />
        <NumberSetting id="adm-keep" label="Backups to keep" value={overview.settings.backupKeep} min={1} max={365} unit="newest"
          onSave={(backupKeep) => void save({ backupKeep })} />
        <div className="prow"><label>Backup folder</label><span className="pathtext">{storage.backupFolder}</span></div>
        <Locked by={overview.locks.backupDir} />
        <div className="btnrow">
          {!overview.locks.backupDir && <button type="button" className="btn" onClick={() => chooseServerFolder("Backup folder", storage.backupFolder, (backupDir) => void save({ backupDir }, "Backup folder saved"))}>Choose folder...</button>}
          <button type="button" className="btn primary" onClick={() => void backupNow()}>Back up now</button>
          <label className="btn">Restore from a file...<input type="file" accept=".sqlite" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void restore(undefined, file); }} /></label>
        </div>
        {!storage.backups.length ? <p className="note">No server backups yet</p> : (
          <table className="admtable">
            <thead><tr><th>Backup</th><th>Size</th><th /></tr></thead>
            <tbody>{storage.backups.map((backup) => (
              <tr key={backup.name}>
                <td>{when(backup.at)}</td><td>{bytes(backup.size)}</td>
                <td className="admacts">
                  <a className="btn small" href={`/api/admin/backups/${backup.name}`} download>Download</a>
                  <button type="button" className="btn small" onClick={() => void restore(backup.name)}>Restore...</button>
                  <button type="button" className="btn small" onClick={() => void request(`/api/admin/backups/${backup.name}`, { method: "DELETE" }).then(() => reload?.())}>Delete</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </Section>
    </>
  );
}

function DevicesTab() {
  const store = useApp();
  const [devices, setDevices] = useState<Array<{ id: string; name: string; account: string; createdAt: string; lastSeen: string }> | null>(null);
  const load = useCallback(() => { void request<typeof devices>("/api/admin/devices").then(setDevices).catch(() => setDevices([])); }, []);
  useEffect(load, [load]);
  return (
    <>
      <h1>Devices</h1>
      <p className="note">Phones signed in with the Android app, on every account.</p>
      {!devices?.length ? <p className="note">{devices ? "No devices are signed in" : "Loading"}</p> : (
        <table className="admtable">
          <thead><tr><th>Device</th><th>Account</th><th>Signed in</th><th>Last seen</th><th /></tr></thead>
          <tbody>{devices.map((device) => (
            <tr key={device.id}>
              <td>{device.name}</td><td>{device.account}</td><td className="sub">{when(device.createdAt)}</td><td className="sub">{when(device.lastSeen)}</td>
              <td><button type="button" className="btn small" onClick={() => void request(`/api/admin/devices/${device.id}`, { method: "DELETE" })
                .then(() => { store.flash(`${device.name} signed out`); load(); }).catch((reason) => store.fail(reason, "Could not remove the device."))}>Remove</button></td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </>
  );
}

function SecurityTab({ overview, save }: TabProps) {
  const settings = overview.settings;
  return (
    <>
      <h1>Security</h1>
      <NumberSetting id="adm-session" label="Stay signed in for" value={settings.sessionDays} min={1} max={365} unit="days" onSave={(sessionDays) => void save({ sessionDays })} />
      <NumberSetting id="adm-attempts" label="Sign-in attempts" value={settings.attemptLimit} locked={overview.locks.attemptLimit} min={3} max={1000} unit="per address in 15 minutes"
        onSave={(attemptLimit) => void save({ attemptLimit })} />
      <NumberSetting id="adm-minpass" label="Minimum password length" value={settings.minPasswordLength} min={8} max={64} unit="characters"
        onSave={(minPasswordLength) => void save({ minPasswordLength })} />
      <p className="note">Secure cookies: {overview.locks.secureCookie ? `set by ${overview.locks.secureCookie}` : "automatic (secure when the page is opened over HTTPS)"}.</p>
    </>
  );
}

function ServerTab({ overview, save }: TabProps) {
  const [info, setInfo] = useState<{ version: string; uptimeSeconds: number; scryfall: boolean | null; update: { error: string }; log: string[] } | null>(null);
  const [name, setName] = useState(overview.settings.serverName);
  const load = useCallback(() => { void request<typeof info>("/api/admin/server").then(setInfo).catch(() => setInfo(null)); }, []);
  useEffect(load, [load]);
  return (
    <>
      <h1>Server</h1>
      <table className="admtable kv"><tbody>
        <tr><th>Version</th><td>{overview.version}</td></tr>
        <tr><th>Updates</th><td>{info ? info.update.error : "Checking"}</td></tr>
        <tr><th>Running for</th><td>{duration(info?.uptimeSeconds ?? overview.uptimeSeconds)}</td></tr>
        <tr><th>Scryfall</th><td>{!info ? "Checking" : info.scryfall === null ? "No live check" : info.scryfall ? "Reachable" : "Not reachable"}</td></tr>
      </tbody></table>
      <div className="prow"><label htmlFor="adm-name">Server name</label>
        <span className="rangebox"><input id="adm-name" value={name} maxLength={60} placeholder="Shown in the title bar" onChange={(event) => setName(event.target.value)} />
          <button type="button" className="btn small" disabled={name === overview.settings.serverName} onClick={() => void save({ serverName: name }, "Server name saved")}>Save</button></span></div>
      <Section title="Recent server log">
        <div className="btnrow"><button type="button" className="btn small" onClick={load}>Refresh</button></div>
        <pre className="admlog" aria-label="Server log">{info?.log.slice(-200).join("\n") || "No log lines"}</pre>
      </Section>
    </>
  );
}

function ActivityTab() {
  const [rows, setRows] = useState<Array<{ at: string; account: string; kind: string; detail: string; address: string }> | null>(null);
  useEffect(() => { void request<typeof rows>("/api/admin/activity").then(setRows).catch(() => setRows([])); }, []);
  return (
    <>
      <h1>Activity</h1>
      {!rows?.length ? <p className="note">{rows ? "Nothing yet" : "Loading"}</p> : (
        <table className="admtable">
          <thead><tr><th>When</th><th>Account</th><th>What</th><th>Details</th><th>Address</th></tr></thead>
          <tbody>{rows.map((row, index) => (
            <tr key={index} className={row.kind === "Failed sign-in" ? "warn" : ""}>
              <td className="sub">{when(row.at)}</td><td>{row.account}</td><td>{row.kind}</td><td>{row.detail}</td><td className="sub">{row.address}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </>
  );
}

/** For an account with a temporary password: asks for a new one before anything else. */
export function forcePasswordChange() {
  dialog("Choose a new password", [["old", "Temporary password", "", "password"], ["new", "New password", "", "password"]], async (values) => {
    try {
      await request("/api/password", { method: "POST", body: JSON.stringify({ old: values.old, new: values.new }) });
      closeDialog();
      window.location.reload();
    } catch (reason) {
      window.alert(reason instanceof Error ? reason.message : "Could not change the password.");
      return false;
    }
  }, "Save");
}
