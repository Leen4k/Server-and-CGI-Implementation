export interface HttpRequest {
  method: string;
  path: string;
  query: string;
  httpVersion: string;
  headers: Map<string, string>;
  body: Buffer;
}

export interface ParseResult {
  request: HttpRequest | null;
  complete: boolean;
  error: string | null;
}

const CRLF = "\r\n";
const DOUBLE_CRLF = "\r\n\r\n";

export function parseHttpRequest(buffer: Buffer): ParseResult {
  const data = buffer.toString("utf-8");

  const headerEndIndex = data.indexOf(DOUBLE_CRLF);
  if (headerEndIndex === -1) {
    return { request: null, complete: false, error: null };
  }

  const headerSection = data.substring(0, headerEndIndex);
  const lines = headerSection.split(CRLF);

  if (lines.length === 0) {
    return { request: null, complete: false, error: "empty request" };
  }

  const requestLine = lines[0];
  const requestLineParts = requestLine.split(" ");

  if (requestLineParts.length !== 3) {
    return {
      request: null,
      complete: true,
      error: "incorrect request line format",
    };
  }

  const [method, requestTarget, httpVersion] = requestLineParts;

  if (!httpVersion.startsWith("HTTP/")) {
    return { request: null, complete: true, error: "incorrect http version" };
  }

  let path: string;
  let query: string;
  const queryIndex = requestTarget.indexOf("?");
  if (queryIndex !== -1) {
    path = requestTarget.substring(0, queryIndex);
    query = requestTarget.substring(queryIndex + 1);
  } else {
    path = requestTarget;
    query = "";
  }

  const headers = new Map<string, string>();
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const colonIndex = line.indexOf(":");
    if (colonIndex === -1) {
      continue;
    }
    const name = line.substring(0, colonIndex).trim().toLowerCase();
    const value = line.substring(colonIndex + 1).trim();
    headers.set(name, value);
  }

  const bodyStartIndex = headerEndIndex + DOUBLE_CRLF.length;

  const contentLengthStr = headers.get("content-length");
  let expectedBodyLength = 0;
  if (contentLengthStr) {
    expectedBodyLength = parseInt(contentLengthStr, 10);
    if (isNaN(expectedBodyLength) || expectedBodyLength < 0) {
      return {
        request: null,
        complete: true,
        error: "incorrect content-length",
      };
    }
  }

  const bodyBytesReceived = buffer.length - bodyStartIndex;
  if (bodyBytesReceived < expectedBodyLength) {
    return { request: null, complete: false, error: null };
  }

  const body = buffer.subarray(
    bodyStartIndex,
    bodyStartIndex + expectedBodyLength
  );

  const request: HttpRequest = {
    method,
    path,
    query,
    httpVersion,
    headers,
    body: Buffer.from(body),
  };

  return { request, complete: true, error: null };
}
