import net from "net";
import { parseHttpRequest } from "./http/parser";
import {
  buildHttpResponse,
  createErrorResponse,
  HttpStatus,
} from "./http/response";
import { routeRequest } from "./http/router";

const PORT = parseInt(process.env.PORT || "2222", 10);

const server = net.createServer((socket) => {
  let buffer = Buffer.alloc(0);

  socket.on("data", async (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);

    const result = parseHttpRequest(buffer);

    if (result.error) {
      console.error("parse error:", result.error);
      const response = createErrorResponse(
        HttpStatus.BAD_REQUEST.code,
        HttpStatus.BAD_REQUEST.phrase
      );
      socket.write(buildHttpResponse(response));
      socket.end();
      return;
    }

    if (!result.complete) {
      return;
    }

    if (result.request) {
      console.log(`${result.request.method} ${result.request.path}`);

      try {
        const response = await routeRequest(result.request);
        socket.write(buildHttpResponse(response));
      } catch (error) {
        console.error("request handling error:", error);
        const response = createErrorResponse(
          HttpStatus.INTERNAL_SERVER_ERROR.code,
          HttpStatus.INTERNAL_SERVER_ERROR.phrase
        );
        socket.write(buildHttpResponse(response));
      }

      socket.end();
      buffer = Buffer.alloc(0);
    }
  });

  socket.on("error", (err) => {
    console.error("socket error:", err.message);
  });
});

server.listen(PORT, () => {
  console.log(`hello http server is on port ${PORT}`);
  console.log(`try: curl http://localhost:${PORT}/health`);
});

server.on("error", (err) => {
  console.error("server error:", err);
});
