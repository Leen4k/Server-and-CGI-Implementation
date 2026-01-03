import { HttpRequest } from "./parser";
import {
  HttpResponse,
  createTextResponse,
  createErrorResponse,
  HttpStatus,
} from "./response";
import { handleCgi, isCgiRequest } from "../cgi/handler";

export async function routeRequest(request: HttpRequest): Promise<HttpResponse> {
  const { method, path } = request;

  if (isCgiRequest(path)) {
    return handleCgi(request);
  }

  if (method === "GET" && path === "/health") {
    return handleHealth();
  }

  return createErrorResponse(HttpStatus.NOT_FOUND.code, HttpStatus.NOT_FOUND.phrase);
}

function handleHealth(): HttpResponse {
  return createTextResponse(HttpStatus.OK.code, HttpStatus.OK.phrase, "OK");
}
