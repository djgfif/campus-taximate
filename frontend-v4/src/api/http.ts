/** 서버 오류. status 0은 네트워크 끊김이다. */
export class ApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(status: number, code: string | undefined, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export async function request<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, { credentials: 'same-origin', ...init })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '네트워크 연결이 불안정해요. 잠시 후 다시 시도해 주세요.')
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { code?: string; message?: string }
    throw new ApiError(response.status, body.code, body.message || '요청을 처리하지 못했어요.')
  }
  const text = await response.text()
  return (text ? JSON.parse(text) : null) as T
}

export function send<T = unknown>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, idempotencyKey?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey
  return request<T>(path, { method, headers, body: JSON.stringify(body ?? {}) })
}
