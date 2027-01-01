/** An error whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const forbidden = (message = "You don't have permission to do that.") => new AppError(403, message);
export const notFound = (what: string) => new AppError(404, `${what} was not found.`);
export const conflict = (message: string) => new AppError(409, message);
export const invalid = (message: string, fields?: Record<string, string>) => new AppError(400, message, fields);
