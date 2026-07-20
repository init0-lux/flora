import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";

const root = resolve("out");
const port = Number(process.env.PORT || 8080);
const prefix = process.env.NEXT_PUBLIC_BASE_PATH || "";
const types = {
  ".css": "text/css",
  ".html": "text/html",
  ".svg": "image/svg+xml",
  ".js": "text/javascript",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".txt": "text/plain",
  ".png": "image/png",
  ".ico": "image/x-icon",
};
await stat(resolve(root, "index.html"));
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (!url.pathname.startsWith(prefix + "/")) throw Error();
    let file = resolve(
      root,
      "." + decodeURIComponent(url.pathname.slice(prefix.length)),
    );
    if (file !== root && !file.startsWith(root + sep)) throw Error();
    if ((await stat(file)).isDirectory()) file = resolve(file, "index.html");
    const data = await readFile(file);
    res.writeHead(200, {
      "Content-Type": types[extname(file)] || "application/octet-stream",
      "Content-Length": data.length,
    });
    res.end(data);
  } catch {
    res.statusCode = 404;
    res.setHeader("Content-Type", "text/html");
    res.end(
      await readFile(resolve(root, "404.html")).catch(() => "Page not found"),
    );
  }
}).listen(port, "127.0.0.1", () =>
  console.log("Preview http://127.0.0.1:" + port + prefix + "/"),
);
