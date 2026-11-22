export interface ApiRequestErrorOptions {
  status: number;
  code: string;
  message: string;
  requestId?: string | undefined;
  details?: unknown;
  rawPayload?: unknown;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | undefined;
  readonly details: unknown;
  readonly rawPayload: unknown;

  constructor(options: ApiRequestErrorOptions) {
    super(options.message);
    this.name = "ApiRequestError";
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId;
    this.details = options.details;
    this.rawPayload = options.rawPayload;
  }
}

export interface ApiRequestOptions {
  fetchImpl?: typeof fetch | undefined;
  signal?: AbortSignal | undefined;
  headers?: Record<string, string> | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJson(text: string): unknown {
  if (!text.trim()) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function errorFromPayload(
  response: Response,
  payload: unknown
): ApiRequestError {
  const errorPayload =
    isRecord(payload) && isRecord(payload.error) ? payload.error : null;
  const code =
    typeof errorPayload?.code === "string"
      ? errorPayload.code
      : `HTTP_${response.status}`;
  const message =
    typeof errorPayload?.message === "string" && errorPayload.message.trim()
      ? errorPayload.message
      : `接口请求失败（${response.status}）。`;
  return new ApiRequestError({
    status: response.status,
    code,
    message,
    ...(typeof errorPayload?.requestId === "string"
      ? { requestId: errorPayload.requestId }
      : {}),
    ...(errorPayload && "details" in errorPayload
      ? { details: errorPayload.details }
      : {}),
    ...(payload !== null ? { rawPayload: payload } : {})
  });
}

export async function readApiData<T>(response: Response): Promise<T> {
  const text = await response.text();
  const payload = parseJson(text);
  if (!response.ok) {
    throw errorFromPayload(response, payload);
  }
  if (!isRecord(payload) || !("data" in payload)) {
    throw new ApiRequestError({
      status: response.status,
      code: "INVALID_API_RESPONSE",
      message: "接口响应格式不正确。",
      ...(payload !== null ? { rawPayload: payload } : {})
    });
  }
  return payload.data as T;
}

async function requestApiData<T>(
  path: string,
  init: RequestInit,
  options: ApiRequestOptions
): Promise<T> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const response = await fetchImpl(path, init);
  return readApiData<T>(response);
}

export function postApiData<T>(
  path: string,
  body: unknown,
  options: ApiRequestOptions = {}
): Promise<T> {
  return requestApiData<T>(
    path,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...options.headers
      },
      body: JSON.stringify(body),
      ...(options.signal ? { signal: options.signal } : {})
    },
    options
  );
}

export function putApiData<T>(
  path: string,
  body: unknown,
  options: ApiRequestOptions = {}
): Promise<T> {
  return requestApiData<T>(
    path,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...options.headers
      },
      body: JSON.stringify(body),
      ...(options.signal ? { signal: options.signal } : {})
    },
    options
  );
}

export function getApiData<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  return requestApiData<T>(
    path,
    {
      headers: {
        Accept: "application/json",
        ...options.headers
      },
      ...(options.signal ? { signal: options.signal } : {})
    },
    options
  );
}
