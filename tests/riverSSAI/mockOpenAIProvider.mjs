import http from "node:http";

const MODEL = process.env.RIVER_AI_LOCAL_MODEL || "qwen2.5:7b";
let lastMessages = [];
let lastModel = "";
let completionCount = 0;
const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/api/tags") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ models: [{ name: MODEL }] }));
  }
  if (req.method === "GET" && req.url === "/v1/models") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ data: [{ id: "openai/gpt-oss-20b" }] }));
  }
  if (req.method === "POST" && req.url === "/v1/chat/completions") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || "{}");
    lastMessages = Array.isArray(body.messages) ? body.messages : [];
    lastModel = String(body.model || "");
    completionCount += 1;
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "Risposta di collaudo provider simulato." } }] }));
  }
  if (req.method === "GET" && req.url === "/__inspect") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ messages: lastMessages, model: lastModel, completionCount }));
  }
  res.writeHead(404);
  res.end();
});
server.listen(11434, "0.0.0.0", () => console.log("CI mock provider listening on 11434"));
