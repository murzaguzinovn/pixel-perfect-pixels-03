import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  subscribe: vi.fn(),
  from: vi.fn(),
  unsubscribe: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { onAuthStateChange: mocks.subscribe }, from: mocks.from },
}));
import { useAdminAccess } from "./use-admin-access";

type AuthListener = (event: string, session: { user: { id: string } } | null) => void;
type RoleResult = { data: { role: string } | null; error: unknown };
let listener: AuthListener;
function query(result: Promise<RoleResult>) {
  const builder = {
    select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(() => result),
  };
  builder.select.mockReturnValue(builder);
  builder.eq.mockReturnValue(builder);
  return builder;
}

describe("admin browser access", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.subscribe.mockImplementation((callback: AuthListener) => {
      listener = callback;
      return { data: { subscription: { unsubscribe: mocks.unsubscribe } } };
    });
  });

  it("hides data until verified and immediately on sign-out", async () => {
    mocks.from.mockReturnValue(query(Promise.resolve({ data: { role: "admin" }, error: null })));
    const { result, unmount } = renderHook(useAdminAccess);
    expect(result.current).toBe("loading");
    act(() => listener("INITIAL_SESSION", { user: { id: "admin" } }));
    await waitFor(() => expect(result.current).toBe("ready"));
    act(() => listener("SIGNED_OUT", null));
    expect(result.current).toBe("signed-out");
    unmount();
    expect(mocks.unsubscribe).toHaveBeenCalled();
  });

  it("denies a new account while switching from an administrator", async () => {
    mocks.from.mockReturnValueOnce(query(Promise.resolve({ data: { role: "admin" }, error: null })))
      .mockReturnValueOnce(query(Promise.resolve({ data: null, error: null })));
    const { result } = renderHook(useAdminAccess);
    act(() => listener("INITIAL_SESSION", { user: { id: "admin" } }));
    await waitFor(() => expect(result.current).toBe("ready"));
    act(() => listener("SIGNED_IN", { user: { id: "partner" } }));
    expect(result.current).toBe("loading");
    await waitFor(() => expect(result.current).toBe("denied"));
  });

  it("ignores a stale role check that finishes after logout", async () => {
    let resolve!: (value: RoleResult) => void;
    mocks.from.mockReturnValue(query(new Promise<RoleResult>((done) => { resolve = done; })));
    const { result } = renderHook(useAdminAccess);
    act(() => listener("INITIAL_SESSION", { user: { id: "admin" } }));
    act(() => listener("SIGNED_OUT", null));
    await act(async () => resolve({ data: { role: "admin" }, error: null }));
    expect(result.current).toBe("signed-out");
  });

  it("fails closed when role lookup errors", async () => {
    mocks.from.mockReturnValue(query(Promise.resolve({ data: null, error: "unavailable" })));
    const { result } = renderHook(useAdminAccess);
    act(() => listener("INITIAL_SESSION", { user: { id: "unknown" } }));
    await waitFor(() => expect(result.current).toBe("denied"));
  });
});
