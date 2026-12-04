export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = "المورد") => new ApiError(404, "not_found", `${what} غير موجود`);
export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, "bad_request", message, details);
export const unauthorized = () => new ApiError(401, "unauthorized", "يجب تسجيل الدخول");
export const conflict = (message: string) => new ApiError(409, "conflict", message);
