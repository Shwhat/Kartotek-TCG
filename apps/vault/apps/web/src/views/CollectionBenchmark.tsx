import { useEffect, useMemo, useState } from "react";
import { downloadBlob, pickFile, request, fetchFile } from "../api";
import { appSettings, isApp, saveBlobAs } from "../android/platform";
import { useApp } from "../store";
import { listMisses } from "../scan-misses";
import type { PhysicalLibrary } from "../physical-library";
import { conditions, goals, inventory, plan, replacement, type PickRow, type Profile, type Visual } from "../benchmark";
import { batchSize, exportBatch, historyFor, persist, validateReport, type Session } from "../benchmark-store";
import { localRun } from "../benchmark-local";
import { BenchmarkCamera } from "./BenchmarkCamera";
import "./benchmark.css";

const finish = ["Regular", "Foil", "Etched"];
const sizeNames = ["Quick · 25", "Standard · 100", "Comprehensive · 500", "All eligible", "Custom"];

function Label({ card }: { card: PickRow }) {
  return (
    <div className="bm-label">
      {card.image && <img loading="lazy" alt="" src={card.image} />}
      <div>
        <strong>{card.name}</strong>
        <div>
          {card.symbol && <img width="16" height="16" src={card.symbol} alt="" />} {card.set.toUpperCase()} #{card.number} ·{" "}
          {finish[card.finish]} · {card.language.toUpperCase()}
        </div>
        <div>{card.places.join(" / ")}</div>
        <small>{card.tags.join(" · ") || "Collection sample"}</small>
      </div>
    </div>
  );
}

async function analyze(id: string): Promise<Visual> {
  const response = await fetchFile("/api/card-images/" + encodeURIComponent(id) + "?size=small");
  if (!response.ok) throw new Error("Missing picture");
  const img = await createImageBitmap(await response.blob());
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 4;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, img.width * 0.1, img.height * 0.13, img.width * 0.8, img.height * 0.41, 0, 0, 4, 4);
  img.close();
  const data = ctx.getImageData(0, 0, 4, 4).data;
  const values = Array.from({ length: 16 }, (_, i) => (data[i * 4]! + data[i * 4 + 1]! + data[i * 4 + 2]!) / 3);
  const light = values.reduce((a, b) => a + b) / 16;
  return { light, signature: values.map((x) => (x > light ? 1 : 0)).join("") };
}

function Results({ run }: { run: Session }) {
  const [condition, setCondition] = useState("");
  const indices = run.done.map((_, i) => i).filter((i) => !condition || conditions[i % 3] === condition);
  return (
    <>
      <label>
        Results by lighting{" "}
        <select value={condition} onChange={(e) => setCondition(e.target.value)}>
          <option value="">All captures</option>
          {conditions.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      {run.reports.map((report, index) => (
        <section key={report.digest}>
          <h4>
            {report.name} · {report.engine}
          </h4>
          {Object.entries(report.scores).map(([name, s]) => {
            const prior = run.reports
              .slice(0, index)
              .reverse()
              .find((r) => Object.hasOwn(r.scores, name))?.scores[name];
            const times = indices.map((i) => s.ms[i]!).sort((a, b) => a - b);
            const changed = indices.filter((i) => prior && prior.exact[i] !== s.exact[i]);
            const failed = indices.filter((i) => !s.exact[i]);
            return (
              <details key={name}>
                <summary>
                  {name} · First choice correct for {indices.filter((i) => s.ranks[i] === 1).length}/{indices.length} cards
                  and {indices.length - failed.length}/{indices.length} printings
                </summary>
                <p>
                  Top ten: {indices.filter((i) => s.ranks[i]! > 0 && s.ranks[i]! <= 10).length}/{indices.length} · 95th
                  percentile: {times[Math.ceil(times.length * 0.95) - 1]?.toFixed(1)} ms · {(s.bytes / 1048576).toFixed(2)}{" "}
                  MiB of reference vectors
                </p>
                {prior && <p>{changed.length} changed since the previous run.</p>}
                {[...new Set([...changed, ...failed])].slice(0, 50).map((i) => (
                  <div key={i}>
                    {run.cards[Math.floor(i / 3)]!.name} #{run.cards[Math.floor(i / 3)]!.number} · {conditions[i % 3]} ·{" "}
                    {s.exact[i] ? "Fixed" : prior?.exact[i] ? "Regressed" : "Missed printing"}
                  </div>
                ))}
                {new Set([...changed, ...failed]).size > 50 && <p>Showing the first 50 differences.</p>}
              </details>
            );
          })}
        </section>
      ))}
    </>
  );
}

export function CollectionBenchmark() {
  const { user } = useApp();
  const owner = JSON.stringify([appSettings().server, user.id]);
  const [library, setLibrary] = useState<PhysicalLibrary>();
  const [misses, setMisses] = useState(new Set<string>());
  const [skipped, setSkipped] = useState(new Set<string>());
  const [visuals, setVisuals] = useState(new Map<string, Visual>());
  const [sessions, setSessions] = useState<Session[]>([]);
  const [current, select] = useState("");
  const [scope, setScope] = useState("");
  const [profile, setProfile] = useState<Profile>("challenge");
  const [size, setSize] = useState(1),
    [custom, setCustom] = useState(50);
  const [seed, setSeed] = useState(42),
    [page, setPage] = useState(0);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [refresh, reload] = useState(0),
    [progress, setProgress] = useState("");
  const [confirmed, confirm] = useState(-1),
    [capture, setCapture] = useState(false);
  const [batch, setBatch] = useState(0);
  useEffect(() => {
    let live = true;
    setLibrary(undefined);
    setError("");
    Promise.all([
      request<PhysicalLibrary>("/api/physical-library?benchmark=1"),
      historyFor(owner),
      listMisses(user.id).catch(() => []),
    ])
      .then(([lib, runs, errors]) => {
        if (!live) return;
        const collections = lib.collections.filter((c) => c.ownerId === user.id);
        const ids = new Set(collections.map((c) => c.id));
        setLibrary({ collections, entries: lib.entries.filter((e) => ids.has(e.collection_id)) });
        setMisses(new Set(errors.flatMap((e) => (e.correct ? [e.correct.id] : []))));
        setSessions(runs.sort((a, b) => b.created.localeCompare(a.created)));
      })
      .catch(() => {
        if (live) setError("Could not load your collections and saved tests.");
      });
    return () => {
      live = false;
    };
  }, [owner, user.id, refresh]);

  const run = sessions.find((s) => s.id === current);
  const pool = useMemo(
    () =>
      inventory(
        (library?.entries ?? []).filter((e) => !scope || e.collection_id === scope),
        misses,
        visuals,
      ),
    [library, scope, misses, visuals],
  );
  const amount = [25, 100, 500, pool.rows.length, custom][size]!;
  const preview = useMemo(() => plan(pool, profile, amount, seed), [pool, profile, amount, seed]);
  const cards = run?.cards ?? preview;
  const companions = useMemo(() => {
    const grouped = new Map<string, PickRow[]>();
    for (const card of cards)
      for (const art of card.art) {
        if (!grouped.has(art)) grouped.set(art, []);
        grouped.get(art)!.push(card);
      }
    return cards.map((card) => card.art.flatMap((a) => grouped.get(a) ?? []).find((other) => other.set !== card.set));
  }, [cards]);
  const next = run?.done.indexOf(false) ?? -1;
  const cardIndex = Math.floor(next / conditions.length);
  const active = cards[cardIndex];
  const chunks = Math.ceil((run?.done.length ?? 0) / batchSize);
  const navigate = (id: string) => {
    select(id);
    setPage(0);
    setBatch(0);
    setCapture(false);
    confirm(-1);
    setError("");
  };
  async function work(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete that action.");
    } finally {
      setBusy(false);
    }
  }
  function save(data: Session, photo?: { index: number; blob: Blob }) {
    return work(async () => {
      const saved = await persist(owner, data, photo);
      setSessions((all) => [saved, ...all.filter((s) => s.id !== saved.id)]);
      if (saved.id !== current) navigate(saved.id);
      if (saved.done.every(Boolean)) setCapture(false);
    });
  }
  if (!library)
    return (
      <section className="admsec">
        <p role="status">{error || "Loading your collection…"}</p>
        {error && (
          <button className="btn" onClick={() => reload(refresh + 1)}>
            Retry
          </button>
        )}
      </section>
    );

  return (
    <section className="admsec bm">
      <h3>Scanner benchmark</h3>
      <p>
        Choose a test deck from cards you own. Your collection stays unchanged. Lists and photos stay on this device until
        you export or delete them.
      </p>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        <label>
          Saved tests{" "}
          <select value={current} onChange={(e) => navigate(e.target.value)}>
            <option value="">New test</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {new Date(s.created).toLocaleString()} · {s.profile} · {s.done.filter(Boolean).length}/{s.done.length}
              </option>
            ))}
          </select>
        </label>
        {!run ? (
          <>
            <label>
              Collection or binder{" "}
              <select
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">All my collections</option>
                {library.collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Selection{" "}
              <select value={profile} onChange={(e) => setProfile(e.target.value as Profile)}>
                <option value="challenge">Challenge · tricky cards first</option>
                <option value="representative">Representative · weighted by copies</option>
              </select>
            </label>
            <label>
              Size{" "}
              <select
                value={size}
                onChange={(e) => {
                  setSize(Number(e.target.value));
                  setPage(0);
                }}
              >
                {sizeNames.map((n, i) => (
                  <option value={i} key={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {size === 4 && (
              <label>
                Cards{" "}
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={custom || ""}
                  onChange={(e) => {
                    setCustom(Number(e.target.value));
                    setPage(0);
                  }}
                />
              </label>
            )}
            <p>
              {cards.length} selected from {pool.rows.length} eligible printing, finish and language combinations. Proxies,
              removed and custom cards are excluded.
            </p>
            {amount > pool.rows.length && (
              <p>There are {amount - pool.rows.length} fewer eligible choices than requested.</p>
            )}
            <button className="btn" onClick={() => setSeed(seed + 1)}>
              Reshuffle
            </button>{" "}
            <button
              className="btn"
              disabled={!cards.length}
              onClick={() =>
                void save({
                  id: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(
                    "",
                  ),
                  created: new Date().toISOString(),
                  cards,
                  scope,
                  profile,
                  done: Array(cards.length * 3).fill(false),
                  pulled: Array(cards.length).fill(false),
                  excluded: [],
                  revision: 0,
                  reports: [],
                })
              }
            >
              Save pull list
            </button>
            <details>
              <summary>Coverage and gaps</summary>
              <p>
                Cards may count toward several goals. Gaps leave room for other cards. Picture checks are optional and load
                reference images.
              </p>
              <button
                className="btn"
                onClick={() =>
                  void work(async () => {
                    const found = new Map(visuals);
                    const unavailable = new Set(skipped);
                    const subset = [...new Set(pool.rows.map((c) => c.id))]
                      .filter((id) => !found.has(id) && !unavailable.has(id))
                      .slice(0, 250);
                    let count = 0;
                    for (const card of subset) {
                      setProgress("Checking " + ++count + " of " + subset.length);
                      try {
                        found.set(card, await analyze(card));
                      } catch {
                        unavailable.add(card);
                      }
                    }
                    setSkipped(unavailable);
                    setVisuals(found);
                    setProgress(found.size + " pictures checked. " + unavailable.size + " unavailable.");
                  })
                }
              >
                Check up to 250 pictures
              </button>
              <p role="status">{progress}</p>
              <table>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Goal</th>
                    <th>Owned</th>
                    <th>Picked</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(goals).map(([key, percent]) => (
                    <tr key={key}>
                      <td>{key}</td>
                      <td>{profile === "challenge" ? Math.ceil((cards.length * percent) / 100) : "—"}</td>
                      <td>{pool.rows.filter((r) => r.tags.includes(key)).length}</td>
                      <td>{cards.filter((r) => r.tags.includes(key)).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        ) : (
          <>
            <p>
              {run.profile} · {run.pulled.filter(Boolean).length}/{cards.length} pulled · {run.done.filter(Boolean).length}/
              {run.done.length} photos saved
            </p>
            {next >= 0 && (
              <button
                className="btn"
                disabled={!run.pulled.every(Boolean)}
                onClick={() => {
                  setCapture(!capture);
                  confirm(-1);
                }}
              >
                {capture ? "Back to pull list" : "Start or resume photos"}
              </button>
            )}
            {!capture && (
              <button
                className="btn"
                onClick={() => {
                  if (window.confirm("Delete this test, all its photos and its results from this device?"))
                    void work(async () => {
                      await persist(owner, run, "delete");
                      setSessions(sessions.filter((s) => s.id !== run.id));
                      navigate("");
                    });
                }}
              >
                Delete test
              </button>
            )}
            {capture && active && (
              <>
                <Label card={active} />
                <h4>
                  Card {cardIndex + 1} · {conditions[next % 3]}
                </h4>
                {confirmed !== cardIndex ? (
                  <button className="btn" onClick={() => confirm(cardIndex)}>
                    I checked the printing, language and finish
                  </button>
                ) : (
                  <BenchmarkCamera
                    key={next}
                    busy={busy}
                    save={(blob) =>
                      void save({ ...run, done: run.done.map((b, i) => b || i === next) }, { index: next, blob })
                    }
                  />
                )}
              </>
            )}
            {next < 0 && (
              <>
                <h4>Capture set complete</h4>
                <p>
                  Compare your photos against just the pulled printings. This loads their reference images. Photos stay on
                  this device. A small deck makes matching easier.
                </p>
                <button
                  className="btn"
                  onClick={() =>
                    void work(async () => {
                      const report = await localRun(owner, run, setProgress);
                      const saved = await persist(owner, { ...run, reports: [...run.reports, report] });
                      setSessions((all) => [saved, ...all.filter((s) => s.id !== run.id)]);
                      setProgress("");
                    })
                  }
                >
                  Run pull-list comparison
                </button>
                <p role="status">{busy && progress}</p>
                <p>
                  Export every part to the same folder for Kartotek Scanner. Each part includes the card photos and labels.
                  Import the results here to compare runs.
                </p>
                <select aria-label="Export part" value={batch} onChange={(e) => setBatch(Number(e.target.value))}>
                  {Array.from({ length: chunks }, (_, i) => (
                    <option key={i} value={i}>
                      Part {i + 1} of {chunks}
                    </option>
                  ))}
                </select>
                <button
                  className="btn"
                  onClick={() =>
                    void work(async () => {
                      const blob = await exportBatch(owner, run, batch * batchSize);
                      const filename = "kartotek-" + run.id + "-" + (batch + 1) + ".zip";
                      if (isApp()) {
                        if (!(await saveBlobAs(filename, blob))) return;
                      } else downloadBlob(filename, blob);
                      setBatch(Math.min(chunks - 1, batch + 1));
                    })
                  }
                >
                  Export photos
                </button>
                <button
                  className="btn"
                  onClick={() =>
                    void work(async () => {
                      const file = await pickFile(".json");
                      if (!file) return;
                      const report = JSON.parse(await file.text());
                      validateReport(report, run);
                      const saved = await persist(owner, { ...run, reports: [...run.reports, report] });
                      setSessions((all) => [saved, ...all.filter((s) => s.id !== saved.id)]);
                    })
                  }
                >
                  Import results
                </button>
                {!!run.reports.length && <Results run={run} />}
              </>
            )}
          </>
        )}
        {!capture && (
          <>
            <h4>Pull list</h4>
            {cards.slice(page * 20, page * 20 + 20).map((card, j) => {
              const i = page * 20 + j;
              return (
                <div className="bm-item" key={card.key}>
                  <Label card={card} />
                  {companions[i] && (
                    <p>
                      Compare with {companions[i]!.name} · {companions[i]!.set.toUpperCase()} #{companions[i]!.number} (same
                      artwork).
                    </p>
                  )}
                  {run && next >= 0 && !run.done[i * 3] && (
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={run.pulled[i]}
                          onChange={() =>
                            void save({
                              ...run,
                              pulled: run.pulled.map((v, k) => (k === i ? !v : v)),
                            })
                          }
                        />{" "}
                        Pulled
                      </label>
                      <button
                        className="btn small"
                        onClick={() => {
                          const eligible = inventory(
                            library.entries.filter((e) => !run.scope || run.scope === e.collection_id),
                            misses,
                            visuals,
                          );
                          const other = replacement(cards, i, eligible.rows, run.excluded);
                          if (!other) return setError("No unused replacement in this collection.");
                          if (window.confirm("Replace with " + other.name + " (" + other.set + " #" + other.number + ")?")) {
                            void save({
                              ...run,
                              cards: cards.map((v, k) => (k === i ? other : v)),
                              pulled: run.pulled.map((v, k) => (k === i ? false : v)),
                              excluded: [...run.excluded, card.key],
                            });
                          }
                        }}
                      >
                        Replace
                      </button>
                    </>
                  )}
                </div>
              );
            })}
            {cards.length > 20 && (
              <div>
                <button className="btn" disabled={!page} onClick={() => setPage(page - 1)}>
                  Previous
                </button>
                {page + 1} / {Math.ceil(cards.length / 20)}
                <button className="btn" disabled={(page + 1) * 20 >= cards.length} onClick={() => setPage(page + 1)}>
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </fieldset>
    </section>
  );
}
