import { PhoneData } from "../android/PhoneData";
import { useVisualScanner } from "../visual-scanner";
// ---------- Settings: everything that belongs to the signed-in account. What applies to the whole server is in Administration ----------
import { lazy, Suspense, type ReactNode } from "react";
import { type Action, PRICE_SOURCE_NOTE, PRICE_SOURCES, setPriceSource } from "../actions";
import { DeviceList } from "../android/AppScreens";
import { isApp } from "../android/platform";
import { choices, Picker } from "../components/Picker";
import type { Prefs } from "../prefs";
import { useApp } from "../store";

const CollectionBenchmark = lazy(() => import("./CollectionBenchmark").then(m => ({ default: m.CollectionBenchmark })));

type Actions = Record<string, Action>;

const TABS = [
  ["account", "Account"], ["appearance", "Appearance"], ["prices", "Prices"], ["benchmark", "Advanced"],
] as const;
type SettingsTab = (typeof TABS)[number][0];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="admsec"><h3>{title}</h3>{children}</section>;
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="optcheck"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /> {label}</label>;
}

/** The account's own settings that apply everywhere. What only one tab uses is in that tab. The View menu changes the same values. */
export function SettingsView({ actions }: { actions: Actions }) {
  const store = useApp();
  const tab = TABS.find(([id]) => id === store.settingsTab)?.[0] ?? "account";
  return (
    <div className="view aboutview" id="view-settings">
      <div id="pagetabs">
        <span className="phname">Settings</span>
        <span className="phwhere">For {store.user.name}</span>
        <button type="button" className="btn small closebtn" onClick={store.closeSettings} aria-label="Close Settings">Close</button>
      </div>
      <div className="aboutwrap">
        <div className="about">
          <nav className="abtoc" aria-label="Settings pages">
            {TABS.map(([id, label]) => (
              <a key={id} href={`#${id}`} className={id === tab ? "on" : ""} aria-current={id === tab ? "page" : undefined}
                onClick={(event) => { event.preventDefault(); store.setSettingsTab(id); }}>{label}</a>
            ))}
          </nav>
          <Picker className="abselect" label="Settings page" value={tab} onChange={store.setSettingsTab} options={choices(TABS.map(([id, label]): [string, string] => [id, label]))} />
          <article className="abpage admpage setpage">
            <h1>{TABS.find(([id]) => id === tab)![1]}</h1>
            <TabBody tab={tab} actions={actions} />
          </article>
        </div>
      </div>
    </div>
  );
}

function TabBody({ tab, actions }: { tab: SettingsTab; actions: Actions }) {
  switch (tab) {
    case "account": return <AccountTab actions={actions} />;
    case "appearance": return <AppearanceTab actions={actions} />;
    case "prices": return <PricesTab />;
    case "benchmark": return <><ScannerSettings /><Suspense fallback={<p>Loading scanner benchmark…</p>}><CollectionBenchmark /></Suspense></>;
  }
}

function AccountTab({ actions }: { actions: Actions }) {
  const store = useApp();
  return (
    <>
      <p>These settings are saved for your account and do not change anything for other accounts on this server.</p>
      <Section title="Sign-in">
        <div className="prow"><label>User name</label><span>{store.user.name}</span></div>
        <div className="prow"><label>Password</label><span><button type="button" className="btn" onClick={actions.password?.run}>Change password...</button></span></div>
      </Section>
      <Section title="Your phones"><DeviceList /></Section>
      {isApp() && <PhoneData />}
      {isApp() && (
        <Section title="Notifications on this phone">
          <button type="button" className="btn" onClick={actions["app.notifications"]?.run}>Notifications...</button>
        </Section>
      )}
    </>
  );
}

// the same actions as the View menu, so both always say the same
const THEMES = ["theme.light", "theme.dark", "theme.system"];

function AppearanceTab({ actions }: { actions: Actions }) {
  const store = useApp();
  return (
    <>
      <Section title="Theme">
        <div className="prow"><label htmlFor="set-theme">Theme</label>
          <Picker id="set-theme" label="Theme" value={THEMES.find((id) => actions[id]?.on) ?? ""} onChange={(id) => actions[id]?.run()}
            options={choices(THEMES.map((id): [string, string] => [id, actions[id]?.label ?? id]))} /></div>
        <Check label="Kartotek colors" checked={!!actions["theme.kartotek"]?.on} onChange={() => actions["theme.kartotek"]?.run()} />
        <p className="note">Theme and colors are kept on this device. Your other devices keep their own.</p>
      </Section>
      <Section title="Card pictures">
        <Check label="Prices on pictures" checked={store.prefs.pricesOnPictures} onChange={(pricesOnPictures) => store.setPrefs({ pricesOnPictures })} />
        <div className="prow"><label>Card layout</label><span><button type="button" className="btn" onClick={actions.cardLayout?.run}>Card layout...</button></span></div>
        <p className="note">Card layout sets where the count, price, marks and buttons sit around card pictures.</p>
      </Section>
    </>
  );
}

function PricesTab() {
  const store = useApp();
  return (
    <Section title="Prices you see">
      <div className="prow"><label htmlFor="set-source">Main price source</label>
        <Picker id="set-source" label="Main price source" value={store.prefs.mainPriceSource} options={choices(PRICE_SOURCES)}
          onChange={(value) => void setPriceSource(store, value as Prefs["mainPriceSource"]).catch((reason) => store.fail(reason, "Could not change the price source."))} /></div>
      <p className="note">{PRICE_SOURCE_NOTE}</p>
      <Check label="Buylist prices in lists" checked={store.prefs.showBuylist} onChange={(showBuylist) => store.setPrefs({ showBuylist })} />
    </Section>
  );
}

function ScannerSettings() {
  const store = useApp();
  const mode = store.prefs.scanEngine;
  const { status } = useVisualScanner(store.user.id, mode !== "legacy");
  return <Section title="Card recognition">
    <div className="prow"><label htmlFor="scan-engine">Scanner mode</label>
      <Picker id="scan-engine" label="Scanner mode" value={mode}
        options={choices([["hybrid", "Hybrid"], ["visual", "Visual only"], ["legacy", "Legacy"]])}
        onChange={value => store.setPrefs({ scanEngine: value === "legacy" || value === "visual" ? value : "hybrid" })} />
    </div>
    <p className="note">{mode === "legacy" ? "Read the text first and compare pictures to choose the printing." :
      mode === "visual" ? "Match the card and artwork without reading text. Choose the printing when several look alike." :
      "Check pictures against the text. If the visual index is unavailable, use text recognition."}</p>
    {mode !== "legacy" && <p className="note" role="status">{status}</p>}
  </Section>;
}
