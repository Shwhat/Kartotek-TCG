// Run inside the standard Kartotek image with a new, disposable data volume.
import { buildApp } from "./apps/server/dist/app.js";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";

const invite = randomBytes(32).toString("hex");
const database = new DatabaseSync(":memory:");
const app = await buildApp(database, undefined, undefined, undefined, {
  signup: true, bootstrapToken: invite, pictureDownloads: false, mtgjsonSchedule: false,
});
const signup = async name => {
  const response = await app.inject({ method: "POST", url: "/api/signup", headers: { "x-mana-vault": "1" },
    payload: { name, password: randomBytes(24).toString("hex"), invite } });
  assert.equal(response.statusCode, 200, response.body);
  const cookie = response.headers["set-cookie"].split(";")[0];
  return async (url, payload, expected = 200) => {
    const res = await app.inject({ url, method: payload ? "POST" : "GET", payload, headers: { cookie, "x-mana-vault": "1" } });
    assert.equal(res.statusCode, expected, url + " " + res.body.slice(0, 140));
    return res;
  };
};
try {
  const admin = await signup("adminTest");
  const maker = await signup("makerTest");
  const list = async account => (await account("/api/mse/styles")).json();
  assert.equal((await list(admin)).canSync, true);
  assert.equal((await list(maker)).canSync, false);
  await maker("/api/mse/sync", {}, 403);
  await admin("/api/mse/sync", {}, 202);
  for (let n = 0; n < 300 && (await list(maker)).syncing; n++) await delay(1000);
  const { styles, failed } = await list(maker);
  assert.equal(failed, false);
  assert.equal(Object.keys(styles).length, 370);
  assert.ok(Object.values(styles).every(style => style.preview.startsWith("data:image/png;base64,")));
  assert.deepEqual((await list(admin)).styles, styles);
  console.log("370 shared previews available to both accounts");
  const style = "magic-old.mse-style";
  const front = { name: "Daybreak", typeLine: "Land" };
  const { picture } = (await maker("/api/mse/render", { style, face: front })).json();
  assert.ok(picture.startsWith("data:image/png;base64,"));
  const changed = (await maker("/api/mse/render", { style, face: { ...front, name: "Evening" } })).json();
  assert.ok(changed.picture.startsWith("data:image/png;base64,"));
  assert.notEqual(changed.picture, picture);
  await maker("/api/custom/sets", { code: "sun", name: "Sunrise" }, 201);
  const card = { setCode: "sun", collectorNumber: "1", front, rarity: "rare", finishes: ["nonfoil"] };
  const design = { front: { ...front, mseStyle: style } };
  const { id } = (await maker("/api/custom/cards", { card, design, picture }, 201)).json();
  const saved = await admin("/api/custom/cards/" + id + "/picture");
  assert.equal(saved.rawPayload.toString("base64"), picture.split(",")[1]);
  console.log("Second account created a card and first account retrieved identical saved pixels");
} finally {
  await app.close();
  database.close();
}
