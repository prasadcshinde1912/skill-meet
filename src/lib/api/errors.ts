export type ApiFailure = {
  status: number;
  code: string | null;
  message: string;
  fieldErrors: Record<string, string[]>;
};

type ErrorEnvelope = {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: {
      fieldErrors?: unknown;
    };
  };
};

/**
 * Normalize an API error response into a predictable client shape.
 * Never renders raw server errors or secrets.
 */
export async function parseApiError(response: Response): Promise<ApiFailure> {
  let body: ErrorEnvelope | null = null;

  try {
    body = (await response.json()) as ErrorEnvelope;
  } catch {
    body = null;
  }

  const code =
    typeof body?.error?.code === "string" ? body.error.code : null;
  const message =
    typeof body?.error?.message === "string"
      ? body.error.message
      : defaultMessage(response.status);

  const rawFieldErrors = body?.error?.details?.fieldErrors;
  const fieldErrors: Record<string, string[]> = {};

  if (rawFieldErrors && typeof rawFieldErrors === "object") {
    for (const [key, value] of Object.entries(
      rawFieldErrors as Record<string, unknown>,
    )) {
      if (Array.isArray(value)) {
        const messages = value.filter(
          (entry): entry is string => typeof entry === "string",
        );
        if (messages.length > 0) fieldErrors[key] = messages;
      }
    }
  }

  return { status: response.status, code, message, fieldErrors };
}

function defaultMessage(status: number): string {
  if (status === 429) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  if (status === 503) {
    return "Meetings are not configured on this server yet.";
  }
  if (status >= 500) {
    return "Something went wrong on our side. Please try again.";
  }
  return "That request could not be completed. Please try again.";
}
