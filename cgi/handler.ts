import { spawn } from "child_process";
import { existsSync } from "fs";
import path from "path";
import { HttpRequest } from "../http/parser";
import {
  HttpResponse,
  createErrorResponse,
  HttpStatus,
} from "../http/response";

const CGI_BIN_PREFIX = "/cgi-bin/";

export function isCgiRequest(requestPath: string): boolean {
  return requestPath.startsWith(CGI_BIN_PREFIX);
}

export async function handleCgi(request: HttpRequest): Promise<HttpResponse> {
  const scriptName = request.path;
  const scriptPath = "." + scriptName;

  if (!existsSync(scriptPath)) {
    return createErrorResponse(
      HttpStatus.NOT_FOUND.code,
      HttpStatus.NOT_FOUND.phrase
    );
  }

  const env: NodeJS.ProcessEnv = {
    REQUEST_METHOD: request.method,
    SCRIPT_NAME: scriptName,
    QUERY_STRING: request.query,
    SERVER_PROTOCOL: request.httpVersion,
    CONTENT_LENGTH: request.headers.get("content-length") || "",
    CONTENT_TYPE: request.headers.get("content-type") || "",
    PATH_INFO: "",
    SERVER_SOFTWARE: "NodeHTTP/1.0",
    GATEWAY_INTERFACE: "CGI/1.1",
  };

  for (const [name, value] of request.headers) {
    if (name === "content-type" || name === "content-length") {
      continue;
    }
    const envName = "HTTP_" + name.toUpperCase().replace(/-/g, "_");
    env[envName] = value;
  }

  try {
    const cgiOutput = await executeCgiScript(scriptPath, env, request.body);
    return parseCgiOutput(cgiOutput);
  } catch (error) {
    console.error("cgi script has error..", error);
    return createErrorResponse(
      HttpStatus.INTERNAL_SERVER_ERROR.code,
      HttpStatus.INTERNAL_SERVER_ERROR.phrase
    );
  }
}

function executeCgiScript(
  scriptPath: string,
  env: NodeJS.ProcessEnv,
  requestBody: Buffer
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const absolutePath = path.resolve(scriptPath);
    const child = spawn(absolutePath, [], {
      env: { ...process.env, ...env },
      cwd: path.dirname(absolutePath),
    });

    const outputChunks: Buffer[] = [];
    const errorChunks: Buffer[] = [];

    child.stdout.on("data", (chunk: Buffer) => {
      outputChunks.push(chunk);
    });

    child.stderr.on("data", (chunk: Buffer) => {
      errorChunks.push(chunk);
    });

    child.on("close", (code) => {
      if (code !== 0) {
        const stderr = Buffer.concat(errorChunks).toString("utf-8");
        console.error(`cgi script exited with code ${code}: ${stderr}`);
      }
      resolve(Buffer.concat(outputChunks));
    });

    child.on("error", (error) => {
      reject(error);
    });

    if (requestBody.length > 0) {
      child.stdin.write(requestBody);
    }
    child.stdin.end();
  });
}

function parseCgiOutput(output: Buffer): HttpResponse {
  const outputStr = output.toString("utf-8");

  const headerEndIndex = outputStr.indexOf("\n\n");
  const crlfHeaderEndIndex = outputStr.indexOf("\r\n\r\n");

  let actualHeaderEnd: number;
  let headerDelimiterLength: number;

  if (
    crlfHeaderEndIndex !== -1 &&
    (headerEndIndex === -1 || crlfHeaderEndIndex < headerEndIndex)
  ) {
    actualHeaderEnd = crlfHeaderEndIndex;
    headerDelimiterLength = 4;
  } else if (headerEndIndex !== -1) {
    actualHeaderEnd = headerEndIndex;
    headerDelimiterLength = 2;
  } else {
    return {
      statusCode: 200,
      reason: "OK",
      headers: new Map([["content-type", "text/plain"]]),
      body: output,
    };
  }

  const headerSection = outputStr.substring(0, actualHeaderEnd);
  const headerLines = headerSection.split(/\r?\n/);
  const cgiHeaders = new Map<string, string>();

  for (const line of headerLines) {
    const colonIndex = line.indexOf(":");
    if (colonIndex === -1) {
      continue;
    }
    const name = line.substring(0, colonIndex).trim().toLowerCase();
    const value = line.substring(colonIndex + 1).trim();
    cgiHeaders.set(name, value);
  }

  let statusCode = 200;
  let reason = "OK";

  const statusHeader = cgiHeaders.get("status");
  if (statusHeader) {
    const statusParts = statusHeader.split(" ");
    statusCode = parseInt(statusParts[0], 10);
    if (statusParts.length > 1) {
      reason = statusParts.slice(1).join(" ");
    } else {
      reason = getreason(statusCode);
    }
    cgiHeaders.delete("status");
  }

  const bodyStartIndex = actualHeaderEnd + headerDelimiterLength;
  const body = output.subarray(bodyStartIndex);

  const responseHeaders = new Map<string, string>();
  for (const [name, value] of cgiHeaders) {
    responseHeaders.set(name, value);
  }

  return {
    statusCode,
    reason,
    headers: responseHeaders,
    body: Buffer.from(body),
  };
}

function getreason(statusCode: number): string {
  const phrases: Record<number, string> = {
    200: "OK",
    201: "created",
    204: "no content",
    301: "moved permanently",
    302: "found",
    304: "not Modified",
    400: "bad request",
    401: "unauthorized",
    403: "forbidden",
    404: "not found",
    405: "method not allowed",
    500: "internal server error",
    502: "bad gateway",
    503: "service uavailable",
  };
  return phrases[statusCode] || "unknown";
}
