import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({ prisma: {} }));

import { mergeMetaApp, type MetaAppField } from "@/lib/meta/app-settings";

describe("mergeMetaApp", () => {
  it("copies the saved values the server does not define", () => {
    expect(
      mergeMetaApp(new Set<MetaAppField>(), {
        META_APP_ID: "123456",
        FACEBOOK_APP_SECRET: "abcdef0123456789",
      }),
    ).toEqual({ META_APP_ID: "123456", FACEBOOK_APP_SECRET: "abcdef0123456789" });
  });

  it("lets the server's environment win over a saved value", () => {
    expect(
      mergeMetaApp(new Set<MetaAppField>(["INSTAGRAM_APP_ID"]), {
        INSTAGRAM_APP_ID: "999",
        INSTAGRAM_APP_SECRET: "abcdef0123456789",
      }),
    ).toEqual({ INSTAGRAM_APP_SECRET: "abcdef0123456789" });
  });

  it("ignores empty saved values", () => {
    expect(mergeMetaApp(new Set<MetaAppField>(), { META_APP_ID: "" })).toEqual({});
  });
});
