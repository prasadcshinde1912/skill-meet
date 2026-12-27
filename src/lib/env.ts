import "server-only";

/**
 * Server-only LiveKit configuration.
 *
 * The API key and secret must never be imported into a client component.
 * The browser only ever receives a short-lived, room-scoped JWT and the
 * WebSocket URL from the token API.
 */

export type LiveKitConfig = {
  /** wss:// or ws:// URL used by the browser client. */
  serverUrl: string;
  /** https:// or http:// URL used by the server SDK. */
  apiUrl: string;
  apiKey: string;
  apiSecret: string;
};

const ENV_KEYS = ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"] as const;

type LiveKitEnvKey = (typeof ENV_KEYS)[number];

/**
 * Values copied from .env.example (or obvious stand-ins) are not credentials.
 * Treating them as "not configured" keeps the setup state honest instead of
 * letting a placeholder reach the LiveKit SDK and fail later with a 502.
 */
const PLACEHOLDER_VALUES = new Set([
  "your-livekit-api-key",
  "your-livekit-api-secret",
  "your-api-key",
  "your-api-secret",
  "replace-with-your-livekit-api-key",
  "replace-with-your-livekit-api-secret",
  "changeme",
  "change-me",
  "placeholder",
  "example",
]);

const PLACEHOLDER_HOSTS = new Set([
  "your-project.livekit.cloud",
  "your-livekit-project.livekit.cloud",
]);

function readEnv(key: LiveKitEnvKey): string {
  return process.env[key]?.trim() ?? "";
}

function isPlaceholder(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return PLACEHOLDER_VALUES.has(normalized) || /^x{4,}$/.test(normalized);
}

function hasUnsafeCharacters(value: string): boolean {
  // API keys/secrets must be a single token. Reject whitespace and control
  // characters rather than silently trimming/mangling a pasted value.
  return /[\s\u0000-\u001f\u007f]/.test(value);
}

function normalizeUrl(raw: string): { serverUrl: string; apiUrl: string } | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;
    if (process.env.NODE_ENV === "production" && !["wss:", "https:"].includes(parsed.protocol)) return null;

    // Reject the exact placeholder host from .env.example without blocking a
    // real project whose subdomain happens to start with "your-".
    if (PLACEHOLDER_HOSTS.has(parsed.hostname.toLowerCase())) return null;

    let serverUrl: string;
    switch (parsed.protocol) {
      case "wss:":
        serverUrl = parsed.toString();
        break;
      case "ws:":
        serverUrl = parsed.toString();
        break;
      case "https:":
        serverUrl = parsed.toString().replace(/^https:/, "wss:");
        break;
      case "http:":
        serverUrl = parsed.toString().replace(/^http:/, "ws:");
        break;
      default:
        return null;
    }

    const apiUrl = serverUrl
      .replace(/^wss:/, "https:")
      .replace(/^ws:/, "http:");

    return {
      serverUrl: serverUrl.replace(/\/$/, ""),
      apiUrl: apiUrl.replace(/\/$/, ""),
    };
  } catch {
    return null;
  }
}

type LiveKitEnvInspection = {
  missing: LiveKitEnvKey[];
  invalid: LiveKitEnvKey[];
  config: LiveKitConfig | null;
};

function inspectLiveKitEnv(): LiveKitEnvInspection {
  const missing: LiveKitEnvKey[] = [];
  const invalid: LiveKitEnvKey[] = [];
  const values = {} as Record<LiveKitEnvKey, string>;

  for (const key of ENV_KEYS) {
    const value = readEnv(key);
    values[key] = value;

    if (!value) {
      missing.push(key);
      continue;
    }

    if (key === "LIVEKIT_URL") {
      if (!normalizeUrl(value)) invalid.push(key);
      continue;
    }

    if (isPlaceholder(value) || hasUnsafeCharacters(value) ||
        (process.env.NODE_ENV === "production" && key === "LIVEKIT_API_SECRET" && value.length < 32)) {
      invalid.push(key);
    }
  }

  if (missing.length > 0 || invalid.length > 0) {
    return { missing, invalid, config: null };
  }

  const normalized = normalizeUrl(values.LIVEKIT_URL);
  if (!normalized) {
    return { missing, invalid: ["LIVEKIT_URL"], config: null };
  }

  return {
    missing,
    invalid,
    config: {
      ...normalized,
      apiKey: values.LIVEKIT_API_KEY,
      apiSecret: values.LIVEKIT_API_SECRET,
    },
  };
}

/**
 * Environment variable names that are absent or blank. Values are never
 * returned, logged or sent to the browser.
 */
export function getMissingLiveKitEnv(): string[] {
  return inspectLiveKitEnv().missing;
}

/**
 * Returns the LiveKit configuration, or null when it is missing/invalid.
 * Callers must handle null with a clear "not configured" state rather than
 * silently falling back to fake media.
 */
export function getLiveKitConfig(): LiveKitConfig | null {
  return inspectLiveKitEnv().config;
}

export function isLiveKitConfigured(): boolean {
  return getLiveKitConfig() !== null;
}
