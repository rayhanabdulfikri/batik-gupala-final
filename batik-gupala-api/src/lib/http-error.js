export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const formatZodIssues = (issues) =>
  issues.map((i) => ({ field: i.path.join("."), message: i.message }));
