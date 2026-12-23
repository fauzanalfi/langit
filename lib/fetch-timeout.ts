const DEFAULT_TIMEOUT_MS = 12_000;

type FetchWithTimeoutOptions = RequestInit & {
  timeoutMs?: number;
  retries?: number;
};

function wait(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  options: FetchWithTimeoutOptions = {},
): Promise<Response> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, retries = 0, signal, ...init } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (signal?.aborted) {
      throw signal.reason ?? new DOMException("Aborted", "AbortError");
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    const onExternalAbort = () => {
      controller.abort();
    };
    signal?.addEventListener("abort", onExternalAbort);

    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } catch (error) {
      lastError = error;
      if (signal?.aborted) throw error;
      if (attempt >= retries) throw error;
      await wait(300 * (attempt + 1));
    } finally {
      clearTimeout(timeoutId);
      signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Permintaan jaringan gagal.");
}
