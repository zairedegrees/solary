// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { sanitizeReturnPath } from "@/lib/accessGate";
import { TtlCache } from "@/lib/cache";
import { fetchLiveIntelFeed, parseRssXml } from "@/services/intel/feed";
import { middleware } from "@/middleware";

vi.mock("@/services/solana/aggregator", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/aggregator")>()),
  fetchAggregatedPortfolio: vi.fn(async () => ({ snapshot: {}, warnings: [] })),
}));

const ORIGIN = "https://solary.test";

describe("sanitizeReturnPath (security-2)", () => {
  const fromQuery = (qs: string) => new URLSearchParams(qs).get("next");

  it("rejects backslash, control-character and encoded off-origin payloads", () => {
    const payloads = [
      "/\\example.com",
      "/\t/example.com",
      "/\\/example.com",
      "/\\\\example.com",
      "\\\\example.com",
      "/\n/example.com",
      "/\r\n/example.com",
      "/.//example.com",
      "/./\\example.com",
      "/\\[::1",
      "/\\exa mple.com",
      "//example.com",
      "https://example.com",
      "javascript:alert(1)",
      fromQuery("next=%2F%5Cexample.com"),
      fromQuery("next=%2F%09%2Fexample.com"),
      fromQuery("next=%2F%5C%2Fexample.com"),
      fromQuery("next=%2F%0A%2Fexample.com"),
      fromQuery("next=%252F%255Cexample.com"),
    ];
    for (const payload of payloads) {
      expect(sanitizeReturnPath(payload), JSON.stringify(payload)).toBe("/");
    }
  });

  it("only ever returns a path that stays on the same origin", () => {
    const payloads = [
      "/%5Cexample.com",
      "/%2F%2Fexample.com",
      "/\u0000/example.com",
      "/\u000b/example.com",
      "/a\\..\\..\\b",
    ];
    for (const payload of payloads) {
      const out = sanitizeReturnPath(payload);
      expect(new URL(out, ORIGIN).origin, JSON.stringify(payload)).toBe(ORIGIN);
      expect(out.startsWith("//")).toBe(false);
      expect(out).not.toContain("\\");
    }
  });

  it("keeps ordinary internal paths", () => {
    expect(sanitizeReturnPath("/")).toBe("/");
    expect(sanitizeReturnPath("/?tab=simulate")).toBe("/?tab=simulate");
    expect(sanitizeReturnPath("/portfolio")).toBe("/portfolio");
    expect(sanitizeReturnPath("/hedge?asset=SOL&side=SHORT#plan")).toBe(
      "/hedge?asset=SOL&side=SHORT#plan"
    );
    expect(sanitizeReturnPath("/unlock?next=/")).toBe("/");
  });
});

describe("API rate limit in middleware (security-1, security-5)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const hit = (path: string, ip: string, method = "GET") =>
    middleware(
      new NextRequest(`http://localhost${path}`, {
        method,
        headers: { "x-forwarded-for": `${ip}, 10.0.0.1` },
      })
    );

  async function statuses(path: string, ip: string, count: number, method = "GET") {
    const out: number[] = [];
    for (let i = 0; i < count; i += 1) out.push((await hit(path, ip, method)).status);
    return out;
  }

  it("answers 429 with Retry-After past 60 requests per minute on /api/*", async () => {
    const codes = await statuses("/api/portfolio?preset=hybrid", "198.51.100.1", 60);
    expect(codes.includes(429)).toBe(false);

    const limited = await hit("/api/intel", "198.51.100.1");
    expect(limited.status).toBe(429);
    const retryAfter = Number(limited.headers.get("Retry-After"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);

    expect((await hit("/api/portfolio?preset=hybrid", "198.51.100.2")).status).not.toBe(429);
    expect((await statuses("/", "198.51.100.1", 5)).includes(429)).toBe(false);
  });

  it("limits /api/hedge/build to 30 and /api/hedge/submit to 10 per minute", async () => {
    const codes = await statuses("/api/hedge/build", "198.51.100.3", 30, "POST");
    expect(codes.includes(429)).toBe(false);
    expect((await hit("/api/hedge/build", "198.51.100.3", "POST")).status).toBe(429);
    expect((await hit("/api/rates", "198.51.100.3")).status).not.toBe(429);

    // Builds must not use up the budget of the submit that follows a wallet signature.
    const submits = await statuses("/api/hedge/submit", "198.51.100.3", 10, "POST");
    expect(submits.includes(429)).toBe(false);
    expect((await hit("/api/hedge/submit", "198.51.100.3", "POST")).status).toBe(429);
  });

  it("limits unlock attempts to 5 per minute and resets after the window", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-08T10:00:00Z"));
    const codes = await statuses("/api/auth/unlock", "198.51.100.4", 5, "POST");
    expect(codes.includes(429)).toBe(false);
    expect((await hit("/api/auth/unlock", "198.51.100.4", "POST")).status).toBe(429);

    vi.setSystemTime(new Date("2026-12-08T10:01:01Z"));
    expect((await hit("/api/auth/unlock", "198.51.100.4", "POST")).status).not.toBe(429);
  });
});

describe("portfolio cache key (security-1)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("ignores a client demo=true flag on wallet requests", async () => {
    vi.stubEnv("ORBITFLARE_RPC_URL", "https://rpc.test");
    vi.stubEnv("JUPITER_API_KEY", "test-key");
    const { GET } = await import("@/app/api/portfolio/route");
    const { fetchAggregatedPortfolio } = await import("@/services/solana/aggregator");
    const wallet = "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6";

    await GET(new NextRequest(`http://localhost/api/portfolio?wallets=${wallet}&demo=true`));
    expect(fetchAggregatedPortfolio).toHaveBeenLastCalledWith([wallet], false);

    await GET(new NextRequest("http://localhost/api/portfolio?preset=hybrid"));
    expect(vi.mocked(fetchAggregatedPortfolio).mock.lastCall?.[1]).toBe(true);
  });
});

describe("TtlCache bounds (security-6)", () => {
  it("drops expired entries", async () => {
    const cache = new TtlCache<number>(1);
    for (const key of ["a", "b", "c"]) await cache.getOrSet(key, async () => 1);
    await new Promise((r) => setTimeout(r, 5));
    await cache.getOrSet("d", async () => 1);
    expect(cache.size).toBe(1);
  });

  it("stays bounded when fed many distinct fresh keys", async () => {
    const cache = new TtlCache<number>(60_000);
    for (let i = 0; i < 2_000; i += 1) await cache.getOrSet(`k${i}`, async () => i);
    expect(cache.size).toBeLessThanOrEqual(500);
    expect(await cache.getOrSet("k1999", async () => -1)).toBe(1999);
  });
});

describe("RSS hardening (security-7)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const MB = 1024 * 1024;
  const fill = (unit: string) => unit.repeat(Math.ceil(MB / unit.length));

  it("parses 1 MB hostile inputs with unclosed tags in well under a second", () => {
    const hostile: Record<string, string> = {
      unclosedItems: fill("<item><title>x"),
      unclosedFields: `<item>${fill("<title><description><link><pubDate>")}</item>`,
      unclosedOpenTags: `<item>${fill("<title ")}</item>`,
      unclosedHtml: `<item><title>Solana ${fill("<a ")}</title></item>`,
      unclosedCdata: `<item><title>Solana ${fill("<![CDATA[")}</title></item>`,
    };
    for (const [name, xml] of Object.entries(hostile)) {
      const started = performance.now();
      parseRssXml(xml, "Hostile", 7);
      const elapsed = performance.now() - started;
      console.log(`RSS_HOSTILE ${name} bytes=${xml.length} ${elapsed.toFixed(1)}ms`);
      expect(elapsed, name).toBeLessThan(300);
    }
  });

  it("still parses CDATA titles and HTML descriptions", () => {
    const [item] = parseRssXml(
      `<rss><channel><item><title><![CDATA[Solana ETF inflows surge &amp; rally]]></title><description><![CDATA[<p>Big <b>day</b></p>]]></description><link>https://example.com/a</link></item></channel></rss>`,
      "Test"
    );
    expect(item?.title).toBe("Solana ETF inflows surge & rally");
    expect(item?.summary).toBe("Big day");
    expect(item?.url).toBe("https://example.com/a");
  });

  it("stops reading an RSS body past the size cap", async () => {
    let pulledBytes = 0;
    const chunk = new TextEncoder().encode("x".repeat(64 * 1024));
    vi.stubGlobal("fetch", async (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input);
      if (!/coindesk|decrypt|cointelegraph/.test(url)) throw new Error("offline");
      let sent = 0;
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (sent >= 20 * MB) return controller.close();
          sent += chunk.byteLength;
          pulledBytes += chunk.byteLength;
          controller.enqueue(chunk);
        },
      });
      return new Response(body, { status: 200 });
    });

    await fetchLiveIntelFeed([]);
    expect(pulledBytes).toBeLessThanOrEqual(3 * (512 * 1024 + 2 * chunk.byteLength));
  });
});
