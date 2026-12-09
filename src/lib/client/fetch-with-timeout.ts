/**
 * Fetch wrapper with a hard deadline. Waiting-room joins and polls must never
 * leave the UI stuck on a promise that the browser or a stalled server never
 * settles.
 */
export class RequestTimeoutError extends Error {
  constructor(message = "The request took too long to complete.") {
    super(message);
    this.name = "RequestTimeoutError";
  }
}

type FetchInput = Parameters<typeof fetch>[0];

export async function fetchWithTimeout(
  input: FetchInput,
  init: RequestInit = {},
  timeoutMs = 15_000,
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;
  let timedOut = false;

  const abortFromExternal = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      abortFromExternal();
    } else {
      externalSignal.addEventListener("abort", abortFromExternal, {
        once: true,
      });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut) throw new RequestTimeoutError();
    throw error;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", abortFromExternal);
  }
}
