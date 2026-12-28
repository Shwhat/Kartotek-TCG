// A made-up rulebook laid out like the Comprehensive Rules file, for tests. It holds none of Wizards' text.
const SECTIONS = ["Basics", "Pieces", "Turns", "Actions", "Extras"];

export function sampleRules(effective: string): string {
  const chapters = SECTIONS.map((_, index) => [`${index + 1}00. ${index ? "General" : "Setup"}`, `${index + 1}01. Widgets`]);
  const contents = SECTIONS.flatMap((title, index) => [`${index + 1}. ${title}`, ...chapters[index]!, ""]);
  const body = SECTIONS.flatMap((title, index) => [
    `${index + 1}. ${title}`, "",
    ...chapters[index]!.flatMap((heading) => {
      const number = heading.slice(0, 3);
      const own = number === "100" ? [
        "100.1. Widgets are placed first. See rule 200.2a.", "",
        "100.1a A widget may be blue.", "Example: Ann places a blue widget.", "",
        "100.1b. This one ends its number with a period.", "",
      ] : [];
      return [heading, "", ...own, ...Array.from({ length: 60 }, (_, at) => [`${number}.${at + 2}. Made-up rule ${at + 2} about gears.`, "", `${number}.${at + 2}a More about it. See rule 101.3 and rules 500.4-500.5.`, ""]).flat()];
    }),
  ]);
  const glossary = ["Gizmo", "1. A small widget.", "2. A large widget. See rule 100.1.", "",
    ...Array.from({ length: 60 }, (_, at) => [`Term ${at + 1}`, `Meaning ${at + 1}.`, ""]).flat()];
  return ["Made-up Rules", "", `These rules are effective as of ${effective}.`, "", "Introduction", "", "Made-up introduction.", "",
    "Contents", "", ...contents, "Glossary", "", "Credits", "", ...body, "Glossary", "", ...glossary, "Credits", "", "Made-up credits.", ""].join("\n");
}
