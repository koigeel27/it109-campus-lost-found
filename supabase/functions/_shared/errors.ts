// One error type for every expected failure. Anything else is a bug and is
// reported to the user as a generic message; the details stay in the logs.
export class AppError extends Error {
  status: number
  code: string
  details?: Record<string, string>
  headers: Record<string, string>

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, string>,
    headers: Record<string, string> = {},
  ) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
    this.headers = headers
  }
}

export const unauthorized = (msg = 'Please log in to continue.') => new AppError(401, 'unauthorized', msg)
export const forbidden = (msg = 'You do not have permission to do that.') => new AppError(403, 'forbidden', msg)
export const notFound = (msg = 'That record was not found.') => new AppError(404, 'not_found', msg)
export const conflict = (msg: string) => new AppError(409, 'conflict', msg)
export const badGateway = (msg = 'A required service is unavailable right now. Please try again.') =>
  new AppError(502, 'upstream_unavailable', msg)

// Never include the stack, SQL text or provider bodies in what the client sees.
export function errorBody(err: unknown, requestId: string) {
  if (err instanceof AppError) {
    return { status: err.status, headers: err.headers, body: { error: { code: err.code, message: err.message, details: err.details, request_id: requestId } } }
  }
  console.error(`[${requestId}] unexpected error`, err)
  return {
    status: 500,
    headers: {},
    body: { error: { code: 'internal_error', message: 'Something went wrong on our side. Please try again.', request_id: requestId } },
  }
}
