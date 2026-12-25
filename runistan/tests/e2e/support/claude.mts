/**
 * Stands in for Claude in the browser tests, so they cost nothing and give the same answer every day.
 * It looks at the shape of the picture only: a wide one is a clear run of today, a tall one has no date,
 * and for a square one the service is down.
 */
import { createServer } from "node:http";

/** The width and height of a JPEG, from the part of the file that starts with FF C0 or FF C2. */
function sizeOf(jpeg: Buffer) {
  for (let i = 2; i < jpeg.length; i += 2 + jpeg.readUInt16BE(i + 2)) {
    if (jpeg[i + 1] === 0xc0 || jpeg[i + 1] === 0xc2) return { height: jpeg.readUInt16BE(i + 5), width: jpeg.readUInt16BE(i + 7) };
  }
  throw new Error("This is not a JPEG.");
}

createServer(async (request, response) => {
  if (request.method !== "POST") return void response.end("ready");
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  const body = JSON.parse(Buffer.concat(parts).toString());
  const { width, height } = sizeOf(Buffer.from(body.messages[0].content[0].source.data, "base64"));
  response.setHeader("content-type", "application/json");
  if (width === height) {
    response.writeHead(400).end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "down" } }));
    return;
  }
  const clear = width > height;
  const today = /Today is (\d{4}-\d{2}-\d{2})/.exec(body.system)![1];
  const answer = {
    is_finished_run: true, distance: 7.35, unit: "km", date: clear ? today : null, date_is_written: clear, duration: "0:45:10", all_clear: clear,
  };
  response.end(
    JSON.stringify({
      id: "msg_test", type: "message", role: "assistant", model: body.model, stop_reason: "end_turn", stop_sequence: null,
      content: [{ type: "text", text: JSON.stringify(answer) }], usage: { input_tokens: 1, output_tokens: 1 },
    }),
  );
}).listen(Number(process.env.PORT ?? 3997), "127.0.0.1", () => console.log("The stand-in for Claude is ready"));
