const CRLF = "\r\n";

export interface HttpResponse {
  statusCode: number;
  reason: string;
  headers: Map<string, string>;
  body: Buffer;
}

function getHttpDate(): string {
  return new Date().toUTCString();
}

export function buildHttpResponse(response: HttpResponse): Buffer {
  const lines: string[] = [];

  lines.push(`HTTP/1.1 ${response.statusCode} ${response.reason}`);

  if (!response.headers.has("date")) {
    response.headers.set("date", getHttpDate());
  }
  if (!response.headers.has("content-length")) {
    response.headers.set("content-length", response.body.length.toString());
  }
  if (!response.headers.has("content-type")) {
    response.headers.set("content-type", "text/plain");
  }

  for (const [name, value] of response.headers) {
    const formattedName = name
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join("-");
    lines.push(`${formattedName}: ${value}`);
  }

  lines.push("");

  const headerBuffer = Buffer.from(lines.join(CRLF) + CRLF, "utf-8");

  return Buffer.concat([headerBuffer, response.body]);
}

export function createTextResponse(
  statusCode: number,
  reason: string,
  body: string
): HttpResponse {
  return {
    statusCode,
    reason,
    headers: new Map([["content-type", "text/plain"]]),
    body: Buffer.from(body, "utf-8"),
  };
}

export function createErrorResponse(
  statusCode: number,
  reason: string
): HttpResponse {
  const body = `${statusCode} ${reason}`;
  return createTextResponse(statusCode, reason, body);
}

export const HttpStatus = {
  OK: { code: 200, phrase: "OK" },
  BAD_REQUEST: { code: 400, phrase: "bad request" },
  NOT_FOUND: { code: 404, phrase: "not found" },
  INTERNAL_SERVER_ERROR: { code: 500, phrase: "internal server error" },
} as const;
