import { APP_NAME } from "../brand.js";
// ---------- About guide: Markdown pages bundled with each build ----------
// The About guide is a set of Markdown files in src/about, bundled with each build. A file named
// "NN-slug.md" becomes the page /about/slug, ordered by NN, titled by its first "# " heading.
import { Picker } from "./Picker";
import { useEffect, useRef, useState } from "react";
import { APP_VERSION } from "../api";
import { useApp } from "../store";

export type AboutPage = { slug: string; title: string; body: string };

const files = import.meta.glob("../about/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

export const aboutPages: AboutPage[] = Object.keys(files)
  .sort()
  .map((path) => {
    const original = files[path] ?? "";
    const body = /release-notes|forge-history/.test(path) ? original : original.replace(/ManaWorks Vault/g, APP_NAME);
    const slug = path.replace(/^.*\/\d+-/, "").replace(/\.md$/, "");
    const title = body.match(/^# (.+)$/m)?.[1]?.trim() || slug;
    return { slug, title, body };
  });

import { renderMarkdown } from "../guide-markdown";
export { renderMarkdown } from "../guide-markdown";

function Guide({ slug, open, target }: { slug: string; open: (slug: string) => void; target?: { section: string } | null }) {
  const article = useRef<HTMLElement>(null);
  const current = aboutPages.find((page) => page.slug === slug) ?? (slug ? null : aboutPages[0]);
  const index = current ? aboutPages.indexOf(current) : -1;
  const previous = index > 0 ? aboutPages[index - 1] : undefined;
  const next = index >= 0 && index < aboutPages.length - 1 ? aboutPages[index + 1] : undefined;
  useEffect(() => {
    if (target?.section && /^guide-section-\d+$/.test(target.section)) article.current?.querySelector(`[id="${target.section}"]`)?.scrollIntoView({ block: "start" });
  }, [slug, target]);

  const onClick = (event: React.MouseEvent) => {
    const link = (event.target as HTMLElement).closest("a");
    const href = link?.getAttribute("href") ?? "";
    if (href.startsWith("/about")) {
      event.preventDefault();
      open(href.replace(/^\/about\/?/, ""));
      event.currentTarget.closest(".aboutwrap")?.scrollTo(0, 0);
    }
  };

  return (
      <div className="aboutwrap">
        <div className="about">
          <nav className="abtoc" aria-label="Guide pages">
            {aboutPages.map((page) => (
              <a key={page.slug} href={`/about/${page.slug}`} className={page === current ? "on" : ""} onClick={(event) => { event.preventDefault(); open(page.slug); }}>{page.title}</a>
            ))}
          </nav>
          <Picker className="abselect" label="Guide page" value={current?.slug ?? ""} onChange={open}
            options={aboutPages.map((page) => ({ value: page.slug, label: page.title }))} />
          <article className="abpage" ref={article} onClick={onClick}>
            {current ? (
              <>
                <div dangerouslySetInnerHTML={{ __html: renderMarkdown(current.body) }} />
                {current.slug === "overview" && <section aria-label="Font licenses">
                  <h2>Interface font licenses</h2>
                  <a href="/kartotek/OFL-libre-caslon-display.txt" target="_blank" rel="noreferrer">Libre Caslon Display</a> ·{" "}
                  <a href="/kartotek/OFL-libre-caslon-text.txt" target="_blank" rel="noreferrer">Libre Caslon Text</a> ·{" "}
                  <a href="/kartotek/OFL-courier-prime.txt" target="_blank" rel="noreferrer">Courier Prime</a>
                </section>}
                <div className="abpager">
                  {previous ? <a href={`/about/${previous.slug}`}>Previous: {previous.title}</a> : <span />}
                  {next ? <a className="nx" href={`/about/${next.slug}`}>Next: {next.title}</a> : <span />}
                </div>
              </>
            ) : (
              <div className="empty"><b>Page not found</b><span>There is no guide page at this address.</span>
                <button type="button" className="btn primary" onClick={() => open("")}>Go to Overview</button></div>
            )}
          </article>
        </div>
      </div>
  );
}

export function WikiGuide() {
  const [slug, setSlug] = useState("");
  return <Guide slug={slug} open={setSlug} />;
}

export function About() {
  const store = useApp();
  return (
    <div className="view aboutview" id="view-about">
      <div id="pagetabs">
        <span className="phname">About {APP_NAME}</span>
        <span className="phwhere">Version {APP_VERSION}</span>
        <button type="button" className="btn small closebtn" onClick={store.closeAbout} aria-label="Close the About guide">Close</button>
      </div>
      <Guide slug={store.aboutSlug} open={store.openAbout} target={store.aboutTarget} />
    </div>
  );
}
