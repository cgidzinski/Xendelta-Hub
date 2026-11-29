import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { callKeys } from "../calls/keys";
import { refreshVoiceCallNames } from "./useCommunityRealtime";

// A community changed (a nickname, say): the people of a voice channel's call are fetched again so its tiles show the
// new name, and other calls are left alone.
describe("refreshVoiceCallNames", () => {
  it("marks voice calls stale and leaves other calls and chats as they are", async () => {
    const queryClient = new QueryClient();
    const voice = callKeys.chat("voice1");
    const dm = callKeys.chat("dm1");
    const idle = callKeys.chat("empty1");
    queryClient.setQueryData(voice, { call: { kind: "voice", participants: [] }, people: [] });
    queryClient.setQueryData(dm, { call: { kind: "direct", participants: [] }, people: [] });
    queryClient.setQueryData(idle, { call: null, people: [] });
    queryClient.setQueryData(["chat", "conversations"], []);

    refreshVoiceCallNames(queryClient);

    const stale = (key: readonly unknown[]) => queryClient.getQueryState(key)?.isInvalidated;
    expect(stale(voice)).toBe(true);
    expect(stale(dm)).toBe(false);
    expect(stale(idle)).toBe(false);
    expect(stale(["chat", "conversations"])).toBe(false);
  });
});
