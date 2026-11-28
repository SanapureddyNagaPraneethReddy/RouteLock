export class ApiError extends Error {
  constructor({
    message,
    status = 0,
    detail = null,
    isNetworkError = false,
    isTimeout = false,
  }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.isNetworkError = isNetworkError;
    this.isTimeout = isTimeout;
  }
}

function formatValidationDetail(detail) {
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (!item || typeof item !== 'object') return String(item);
        const loc = Array.isArray(item.loc)
          ? item.loc.filter((part) => part !== 'body').join('.')
          : '';
        return loc ? `${loc}: ${item.msg}` : item.msg;
      })
      .filter(Boolean);
    return messages.length > 0 ? messages.join(' • ') : 'Validation failed.';
  }
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  return null;
}

export function normalizeAxiosError(error) {
  if (error instanceof ApiError) {
    return error;
  }

  const isTimeout =
    error?.code === 'ECONNABORTED' ||
    (typeof error?.message === 'string' && error.message.toLowerCase().includes('timeout'));

  if (isTimeout) {
    return new ApiError({
      status: 0,
      isTimeout: true,
      message: 'The request timed out. Please check your connection and try again.',
    });
  }

  if (!error?.response) {
    return new ApiError({
      status: 0,
      isNetworkError: true,
      message: 'Unable to connect to the RouteLock server. Please verify the API is running.',
    });
  }

  const { status, data } = error.response;
  const rawDetail = data?.detail ?? null;
  const parsedDetail = formatValidationDetail(rawDetail);

  switch (status) {
    case 400:
      return new ApiError({
        status,
        detail: rawDetail,
        message: parsedDetail || 'Invalid request. Please review your input.',
      });
    case 401:
      return new ApiError({
        status,
        detail: rawDetail,
        message: parsedDetail || 'Authentication required or session expired. Please sign in again.',
      });
    case 403:
      return new ApiError({
        status,
        detail: rawDetail,
        message: parsedDetail || 'You do not have permission to perform this action.',
      });
    case 404:
      return new ApiError({
        status,
        detail: rawDetail,
        message: parsedDetail || 'The requested trip or reservation could not be found.',
      });
    case 409:
      return new ApiError({
        status,
        detail: rawDetail,
        message: parsedDetail || 'This reservation or seat inventory has changed. Please refresh and try again.',
      });
    case 422:
      return new ApiError({
        status,
        detail: rawDetail,
        message: parsedDetail || 'One or more fields failed validation.',
      });
    default:
      if (status >= 500) {
        return new ApiError({
          status,
          detail: rawDetail,
          message: parsedDetail || 'A server error occurred. Please try again shortly.',
        });
      }
      return new ApiError({
        status,
        detail: rawDetail,
        message: parsedDetail || 'An unexpected error occurred.',
      });
  }
}

export function getErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  if (err instanceof ApiError) return err.message;
  return normalizeAxiosError(err).message || fallback;
}
