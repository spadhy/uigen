import { describe, it, expect, vi, beforeEach } from "vitest";
import { SignJWT, jwtVerify } from "jose";

// Mock server-only so it doesn't throw in test environment
vi.mock("server-only", () => ({}));

// Mock next/headers cookies
const mockSet = vi.fn();
const mockCookieStore = { set: mockSet, get: vi.fn(), delete: vi.fn() };
vi.mock("next/headers", () => ({
  cookies: vi.fn(() => Promise.resolve(mockCookieStore)),
}));

const JWT_SECRET = new TextEncoder().encode("development-secret-key");

describe("createSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("sets a cookie named auth-token", async () => {
    const { createSession } = await import("@/lib/auth");
    await createSession("user-123", "test@example.com");

    expect(mockSet).toHaveBeenCalledOnce();
    expect(mockSet.mock.calls[0][0]).toBe("auth-token");
  });

  it("sets a valid JWT token as the cookie value", async () => {
    const { createSession } = await import("@/lib/auth");
    await createSession("user-123", "test@example.com");

    const token = mockSet.mock.calls[0][1];
    const { payload } = await jwtVerify(token, JWT_SECRET);

    expect(payload.userId).toBe("user-123");
    expect(payload.email).toBe("test@example.com");
    expect(payload.expiresAt).toBeDefined();
  });

  it("sets cookie with correct security options", async () => {
    const { createSession } = await import("@/lib/auth");
    await createSession("user-123", "test@example.com");

    const options = mockSet.mock.calls[0][2];

    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");
  });

  it("cookie is not secure in non-production environment", async () => {
    vi.stubEnv("NODE_ENV", "test");
    const { createSession } = await import("@/lib/auth");
    await createSession("user-123", "test@example.com");

    const options = mockSet.mock.calls[0][2];
    expect(options.secure).toBe(false);
  });

  it("cookie is secure in production environment", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { createSession } = await import("@/lib/auth");
    await createSession("user-123", "test@example.com");

    const options = mockSet.mock.calls[0][2];
    expect(options.secure).toBe(true);
  });

  it("cookie expires in approximately 7 days", async () => {
    const before = Date.now();
    const { createSession } = await import("@/lib/auth");
    await createSession("user-123", "test@example.com");
    const after = Date.now();

    const options = mockSet.mock.calls[0][2];
    const expiresAt: Date = options.expires;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    expect(expiresAt.getTime()).toBeGreaterThanOrEqual(before + sevenDaysMs - 1000);
    expect(expiresAt.getTime()).toBeLessThanOrEqual(after + sevenDaysMs + 1000);
  });

  it("uses the provided userId and email in the session payload", async () => {
    const { createSession } = await import("@/lib/auth");
    await createSession("abc-456", "another@example.com");

    const token = mockSet.mock.calls[0][1];
    const { payload } = await jwtVerify(token, JWT_SECRET);

    expect(payload.userId).toBe("abc-456");
    expect(payload.email).toBe("another@example.com");
  });
});

describe("getSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("returns null when no auth-token cookie is present", async () => {
    mockCookieStore.get.mockReturnValue(undefined);
    const { getSession } = await import("@/lib/auth");
    const session = await getSession();
    expect(session).toBeNull();
  });

  it("returns the session payload for a valid token", async () => {
    const payload = {
      userId: "user-123",
      email: "test@example.com",
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    };
    const token = await new SignJWT({ ...payload })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("7d")
      .sign(JWT_SECRET);

    mockCookieStore.get.mockReturnValue({ value: token });
    const { getSession } = await import("@/lib/auth");
    const session = await getSession();

    expect(session?.userId).toBe("user-123");
    expect(session?.email).toBe("test@example.com");
  });

  it("returns null for an invalid/tampered token", async () => {
    mockCookieStore.get.mockReturnValue({ value: "invalid.jwt.token" });
    const { getSession } = await import("@/lib/auth");
    const session = await getSession();
    expect(session).toBeNull();
  });

  it("returns null for an expired token", async () => {
    const expiredAt = Math.floor(Date.now() / 1000) - 60; // 1 minute ago
    const token = await new SignJWT({ userId: "user-123", email: "test@example.com" })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime(expiredAt)
      .sign(JWT_SECRET);

    mockCookieStore.get.mockReturnValue({ value: token });
    const { getSession } = await import("@/lib/auth");
    const session = await getSession();
    expect(session).toBeNull();
  });
});

describe("deleteSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deletes the auth-token cookie", async () => {
    const { deleteSession } = await import("@/lib/auth");
    await deleteSession();
    expect(mockCookieStore.delete).toHaveBeenCalledOnce();
    expect(mockCookieStore.delete).toHaveBeenCalledWith("auth-token");
  });
});

describe("verifySession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function makeRequest(token?: string): import("next/server").NextRequest {
    const url = "http://localhost/";
    const req = new Request(url);
    const nextReq = Object.create(req, {
      cookies: {
        value: {
          get: (_name: string) => (token ? { value: token } : undefined),
        },
      },
    });
    return nextReq as import("next/server").NextRequest;
  }

  it("returns null when no auth-token cookie is present", async () => {
    const { verifySession } = await import("@/lib/auth");
    const session = await verifySession(makeRequest());
    expect(session).toBeNull();
  });

  it("returns the session payload for a valid token", async () => {
    const payload = { userId: "user-abc", email: "verify@example.com" };
    const token = await new SignJWT(payload)
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("7d")
      .sign(JWT_SECRET);

    const { verifySession } = await import("@/lib/auth");
    const session = await verifySession(makeRequest(token));

    expect(session?.userId).toBe("user-abc");
    expect(session?.email).toBe("verify@example.com");
  });

  it("returns null for an invalid token", async () => {
    const { verifySession } = await import("@/lib/auth");
    const session = await verifySession(makeRequest("bad.token.here"));
    expect(session).toBeNull();
  });

  it("returns null for an expired token", async () => {
    const expiredAt = Math.floor(Date.now() / 1000) - 60; // 1 minute ago
    const token = await new SignJWT({ userId: "u", email: "e@e.com" })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime(expiredAt)
      .sign(JWT_SECRET);

    const { verifySession } = await import("@/lib/auth");
    const session = await verifySession(makeRequest(token));
    expect(session).toBeNull();
  });
});
