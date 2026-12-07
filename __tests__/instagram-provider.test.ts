import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/meta/oauth", () => ({
  decryptToken: (value: string) => `decrypted:${value}`,
}));
import {
  createInstagramContext,
  getUserFollowStatus,
  getUserMedia,
  sendPrivateReply,
} from "@/lib/instagram/provider";
const fetchMock = vi.fn();
function respond(body: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), { status })
  );
}
describe("Instagram provider boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
  });
  it.each([
    ["INSTAGRAM", false],
    ["UNIFIED", true],
  ] as const)("carries a %s account's login into its Meta context", async (metaLogin, unifiedLogin) => {
    expect(
      await createInstagramContext({
        metaLogin,
        instagramId: "ig1",
        accessToken: "token",
      })
    ).toEqual({
      provider: "META",
      accessToken: "decrypted:token",
      instagramId: "ig1",
      unifiedLogin,
    });
  });
  const instagramLogin = {
    provider: "META",
    accessToken: "meta",
    instagramId: "ig1",
    unifiedLogin: false,
  } as const;
  const unifiedLogin = { ...instagramLogin, unifiedLogin: true } as const;

  it("preserves direct Meta requests", async () => {
    respond({ data: [{ id: "media" }] });
    expect(
      await getUserMedia({ context: instagramLogin, limit: 3 })
    ).toEqual([{ id: "media" }]);
    expect(fetchMock.mock.calls[0][0]).toContain("graph.instagram.com/v");
    expect(fetchMock.mock.calls[0][0]).toContain("/me/media");
  });
  it("keeps Instagram Login accounts on graph.instagram.com when Unified login is configured", async () => {
    vi.stubEnv("META_LOGIN_CONFIG_ID", "cfg");
    respond({ data: [{ id: "media" }] });
    await getUserMedia({ context: instagramLogin, limit: 3 });
    respond({ success: true });
    await sendPrivateReply({
      context: instagramLogin,
      instagramAccountId: "ig1",
      commentId: "comment",
      message: "hi",
    });
    expect(fetchMock.mock.calls[0][0]).toContain("graph.instagram.com/v");
    expect(fetchMock.mock.calls[0][0]).toContain("/me/media");
    expect(fetchMock.mock.calls[1][0]).toMatch(
      /^https:\/\/graph\.instagram\.com\/v[\d.]+\/ig1\/messages$/
    );
    vi.unstubAllEnvs();
  });
  it("addresses Unified login accounts by ID on graph.facebook.com", async () => {
    respond({ data: [{ id: "media" }] });
    await getUserMedia({ context: unifiedLogin, limit: 3 });
    respond({ success: true });
    await sendPrivateReply({
      context: unifiedLogin,
      instagramAccountId: "ig1",
      commentId: "comment",
      message: "hi",
    });
    respond({ is_user_follow_business: true });
    await getUserFollowStatus({ context: unifiedLogin, recipientId: "person" });
    expect(fetchMock.mock.calls[0][0]).toContain("graph.facebook.com/v");
    expect(fetchMock.mock.calls[0][0]).toContain("/ig1/media");
    expect(fetchMock.mock.calls[1][0]).toMatch(
      /^https:\/\/graph\.facebook\.com\/v[\d.]+\/ig1\/messages$/
    );
    expect(fetchMock.mock.calls[2][0]).toMatch(
      /^https:\/\/graph\.facebook\.com\/v[\d.]+\/person\?/
    );
  });
});
