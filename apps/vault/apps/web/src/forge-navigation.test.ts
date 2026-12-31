import { describe, expect, it } from "vitest";
import { FORGE_LABELS_PAGE, forgeAddress, forgePath, loginPath } from "./navigation";

describe("Forge navigation", () => {
  it("keeps project links through authentication", () => {
    const pathname = "/app/forge/design/p_1-A";
    const login = new URL(loginPath({ pathname, search: "", hash: "" }), "https://example.test");
    expect(forgeAddress(login.searchParams.get("next")!)).toEqual({ page: "editor", id: "p_1-A" });
    expect(forgeAddress("/app/forge/new")).toEqual({ page: "editor", id: null });
    expect(forgeAddress("/app/forge/projects")).toEqual({ page: "projects" });
    expect(forgeAddress(forgePath(FORGE_LABELS_PAGE))).toEqual(FORGE_LABELS_PAGE);
    expect(forgeAddress(forgePath({ page: "set", id: "a1-b2" }))).toEqual({ page: "set", id: "a1-b2" });
    expect(forgeAddress("/app/forge/labels/a%2fb")).toBeNull();
  });
  it("rejects external, ambiguous and malformed paths", () => {
    for (const path of ["//host/app/forge/new", "/app/forge/design/../", "/app/forge/design/%2f", "/app/forge/design/constructor", "/app/forge/design/" + "a".repeat(129)]) {
      expect(forgeAddress(path)).toBeNull();
    }
  });
});
