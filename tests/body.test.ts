import { describe, expect, it } from "vitest";
import { readLimitedText } from "../src/lib/server/body";

describe("request body limits", () => {
  it("reads a body within the byte limit", async () => {
    const request = new Request("https://example.test", {
      method: "POST",
      body: "12345",
    });
    await expect(readLimitedText(request, 5)).resolves.toBe("12345");
  });

  it("rejects a body over the byte limit without buffering it all", async () => {
    const request = new Request("https://example.test", {
      method: "POST",
      body: "123456",
    });
    await expect(readLimitedText(request, 5)).resolves.toBeNull();
  });

  it("counts UTF-8 bytes rather than JavaScript characters", async () => {
    const request = new Request("https://example.test", {
      method: "POST",
      body: "💩",
    });
    await expect(readLimitedText(request, 3)).resolves.toBeNull();
  });
});
