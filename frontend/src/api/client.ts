export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type RequestOptions = Omit<RequestInit, "body"> & {
  json?: unknown;
  form?: FormData;
};

function describe(detail: unknown, status: number): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item: { loc?: (string | number)[]; msg?: string }) =>
        [item.loc?.slice(1).join(" → "), item.msg].filter(Boolean).join(": "),
      )
      .join("; ");
  }
  return `Request failed (${status})`;
}

export async function rawRequest(path: string, options: RequestOptions = {}): Promise<Response> {
  const { json, form, headers, ...init } = options;
  const finalHeaders = new Headers(headers);
  let body: BodyInit | undefined = form;
  if (json !== undefined) {
    finalHeaders.set("Content-Type", "application/json");
    body = JSON.stringify(json);
  }
  return fetch(path, { ...init, headers: finalHeaders, body });
}

export async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(response.status, describe(payload?.detail, response.status));
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function request<T>(path: string, options?: RequestOptions): Promise<T> {
  return readResponse<T>(await rawRequest(path, options));
}
