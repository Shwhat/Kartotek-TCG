// ---------- the Wiki's pages about using Kartotek day to day: Markdown files in src/wiki, bundled with each build ----------
// A file named "NN-slug.md" is the page "guide:slug", ordered by NN and titled by its "# " heading. How everything works in
// full is in the About guide (src/about), and each page links to its part there.
import { defaultTaxonomy } from "../../server/src/physical-library-model";
import { type GuideResult, searchGuide } from "./guide-search";

export type WikiGuidePage = { slug: string; title: string; body: string };

/** The Library's default classes, one row for each main class. */
function libraryClasses(): string {
  const nodes = defaultTaxonomy();
  const rows = nodes.filter((node) => node.parentId === null).map((main) =>
    `| ${main.code} | ${main.label} | ${nodes.filter((node) => node.parentId === main.id).map((node) => `${node.code}\u00a0${node.label}`).join(", ")} |`);
  return ["| Class | Main class | Classes in it |", "|---|---|---|", ...rows].join("\n");
}

const files = import.meta.glob("./wiki/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

export const WIKI_GUIDES: WikiGuidePage[] = Object.keys(files).sort().map((path) => {
  const body = files[path]!.replace("{{classes}}", libraryClasses);
  const slug = path.replace(/^.*\/\d+-/, "").replace(/\.md$/, "");
  return { slug, title: /^# (.+)$/m.exec(body)?.[1]?.trim() ?? slug, body };
});

/** The guide sections that hold every word typed, at most one for each page. */
export function findGuides(term: string): GuideResult[] {
  const seen = new Set<string>();
  return searchGuide(WIKI_GUIDES, term).filter((hit) => !seen.has(hit.slug) && seen.add(hit.slug));
}
