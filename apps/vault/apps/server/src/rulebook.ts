// ---------- reading, searching and paging the Magic rules, shared by the server and the copy on the phone ----------

const SEARCH_LIMIT = 60;

export type Rule = { number: string; lines: string[] };
export type Chapter = { number: string; title: string; rules: Rule[] };
export type RuleSection = { number: string; title: string; chapters: Chapter[] };
export type Rulebook = {
  effective: string;
  introduction: string[];
  sections: RuleSection[];
  glossary: Array<{ term: string; lines: string[] }>;
  credits: string[];
};

/** Reads the text file: a contents list, then the numbered rules, the Glossary and the Credits. */
export function parseRules(text: string): Rulebook {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/).map((line) => line.trim());
  const contentsEnd = lines.indexOf("Credits");
  const glossaryAt = lines.indexOf("Glossary", contentsEnd + 1);
  const creditsAt = lines.lastIndexOf("Credits");
  if (contentsEnd < 0 || glossaryAt < 0 || creditsAt <= glossaryAt) throw new Error("The rules file is not laid out as expected");
  const introductionAt = lines.indexOf("Introduction");
  const contentsAt = lines.indexOf("Contents");
  const effective = lines.slice(0, 20).map((line) => /effective as of (.+?)\.?$/i.exec(line)?.[1]).find(Boolean) ?? "";
  const sections: RuleSection[] = [];
  let chapter: Chapter | undefined;
  let rule: Rule | undefined;
  for (const line of lines.slice(contentsEnd + 1, glossaryAt)) {
    if (!line) continue;
    const numbered = /^(\d{3}\.\d+[a-z]?)\.?\s+(.+)$/.exec(line);
    const chapterHead = /^(\d{3})\.\s+(.+)$/.exec(line);
    const sectionHead = /^(\d)\.\s+(.+)$/.exec(line);
    if (numbered && chapter && numbered[1]!.startsWith(`${chapter.number}.`)) {
      rule = { number: numbered[1]!, lines: [numbered[2]!] };
      chapter.rules.push(rule);
    } else if (chapterHead && sections.length && chapterHead[1]![0] === sections.at(-1)!.number) {
      chapter = { number: chapterHead[1]!, title: chapterHead[2]!, rules: [] };
      rule = undefined;
      sections.at(-1)!.chapters.push(chapter);
    } else if (sectionHead && Number(sectionHead[1]) === sections.length + 1) {
      sections.push({ number: sectionHead[1]!, title: sectionHead[2]!, chapters: [] });
      chapter = undefined;
      rule = undefined;
    } else if (rule) rule.lines.push(line);
  }
  const glossary: Rulebook["glossary"] = [];
  let entry: Rulebook["glossary"][number] | undefined;
  for (const line of lines.slice(glossaryAt + 1, creditsAt)) {
    if (!line) entry = undefined;
    else if (entry) entry.lines.push(line);
    else glossary.push(entry = { term: line, lines: [] });
  }
  return {
    effective, sections, glossary,
    introduction: introductionAt >= 0 && contentsAt > introductionAt ? lines.slice(introductionAt + 1, contentsAt).filter(Boolean) : [],
    credits: lines.slice(creditsAt + 1).filter(Boolean),
  };
}

export type RuleHit = { id: string; label: string; where: string; snippet: string };

const words = (text: string) => text.toLowerCase().replace(/[\u2018\u2019]/g, "'").split(/\s+/).filter(Boolean).slice(0, 8);
const folded = (text: string) => text.toLowerCase().replace(/[\u2018\u2019]/g, "'");

function snippetOf(text: string, first: string): string {
  const at = folded(text).indexOf(first);
  const from = Math.max(0, at - 60);
  return `${from ? "..." : ""}${text.slice(from, from + 180)}${text.length > from + 180 ? "..." : ""}`;
}

/** Rules and glossary entries holding every word: a typed number first, then names that match, then the text in order. */
export function searchRules(book: Rulebook, query: string): RuleHit[] {
  const terms = words(query);
  if (!terms.length) return [];
  const phrase = terms.join(" ");
  const number = /^\d{1,3}(\.\d*[a-z]?)?$/.test(phrase) ? phrase : null;
  const hits: Array<RuleHit & { rank: number }> = [];
  const nameRank = (name: string) => (folded(name) === phrase ? 1 : folded(name).startsWith(phrase) ? 3 : 4);
  for (const section of book.sections) for (const chapter of section.chapters) {
    const where = `${chapter.number}. ${chapter.title}`;
    if (number ? chapter.number.startsWith(number) : terms.every((term) => folded(chapter.title).includes(term))) {
      hits.push({ id: chapter.number, label: where, where: section.title, snippet: "", rank: number ? (chapter.number === number ? 0 : 3) : nameRank(chapter.title) });
    }
    for (const rule of chapter.rules) {
      const text = rule.lines.join(" ");
      if (number) {
        if (rule.number.startsWith(number) && number.includes(".")) hits.push({ id: rule.number, label: rule.number, where, snippet: snippetOf(text, ""), rank: rule.number === number ? 0 : 3 });
        continue;
      }
      const plain = folded(text);
      if (!terms.every((term) => plain.includes(term))) continue;
      // a rule that is only a name, such as a keyword's, is a heading
      const heading = text.length < 60 && !/[.:]$/.test(text);
      hits.push({ id: rule.number, label: heading ? `${rule.number} ${text}` : rule.number, where, snippet: heading ? "" : snippetOf(text, plain.includes(phrase) ? phrase : terms[0]!), rank: heading ? nameRank(text) : plain.includes(phrase) ? 6 : 7 });
    }
  }
  if (!number) for (const { term, lines } of book.glossary) {
    const text = lines.join(" ");
    const plain = folded(`${term} ${text}`);
    if (!terms.every((word) => plain.includes(word))) continue;
    const named = terms.every((word) => folded(term).includes(word));
    hits.push({ id: `glossary:${term}`, label: term, where: "Glossary", snippet: snippetOf(text, named ? "" : terms[0]!), rank: named ? nameRank(term) + 1 : 8 });
  }
  return hits.sort((a, b) => a.rank - b.rank).slice(0, SEARCH_LIMIT).map(({ rank: _rank, ...hit }) => hit);
}

export type RulesContents = {
  ready: boolean; checking: boolean; error: string | null; effective: string | null; source: string | null; checkedAt: string | null;
  sections: Array<{ number: string; title: string; chapters: Array<{ number: string; title: string }> }>;
};
/** The whole rules as the server sends them to a phone. */
export type RulesCopy = { source: string; checkedAt: string; book: Rulebook };
export type RulesPage = { id: string; title: string; section: string | null; rules: Rule[] };

/** The sections and chapters, without their rules. */
export const chaptersOf = (book: Rulebook): RulesContents["sections"] => book.sections.map((section) => ({
  number: section.number, title: section.title,
  chapters: section.chapters.map((chapter) => ({ number: chapter.number, title: chapter.title })),
}));

/** One page of the rules: a chapter by its number, or the introduction, glossary or credits. Null when there is none. */
export function rulesPage(book: Rulebook, page: string): RulesPage | null {
  if (page === "introduction") return { id: page, title: "Introduction", section: null, rules: [{ number: "", lines: book.introduction }] };
  if (page === "credits") return { id: page, title: "Credits", section: null, rules: [{ number: "", lines: book.credits }] };
  if (page === "glossary") return { id: page, title: "Glossary", section: null, rules: book.glossary.map(({ term, lines }) => ({ number: term, lines })) };
  for (const section of book.sections) {
    const chapter = section.chapters.find((item) => item.number === page);
    if (chapter) return { id: page, title: `${chapter.number}. ${chapter.title}`, section: `${section.number}. ${section.title}`, rules: chapter.rules };
  }
  return null;
}
