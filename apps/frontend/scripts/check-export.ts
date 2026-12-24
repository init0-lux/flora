import {
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { join } from "node:path";
import { ids, lookup, paths, link } from "../src/lib/catalog";
import { mainID } from "../src/lib/snapshot";
const prefix = process.env.NEXT_PUBLIC_BASE_PATH || "";
const html = (route: string) => join("out", route, "index.html");
const site = "https://flora.init0.eu.org";
const urls = ids.flatMap((id) =>
  paths(lookup(id)).map((parts) => link(id, parts.join("/"))),
);
if (new Set(urls.map((p) => p.toLowerCase())).size !== urls.length)
  throw Error("Case-insensitive filename collision");
const entries = ["/", ...urls].map(html).concat("out/404.html");
for (const file of entries) {
  const doc = readFileSync(file, "utf8");
  if (!/<h1[ >]/.test(doc) || !doc.includes("Flora"))
    throw Error("Missing prerendered content in " + file);
  const tag = (name: string) =>
    doc.match(
      new RegExp('<meta (?:property|name)="' + name + '" content="([^"]+)"'),
    )?.[1];
  for (const name of ["og:title", "og:description", "og:image:alt"])
    if (!tag(name)) throw Error(file + " missing " + name);
  if (tag("twitter:card") !== "summary_large_image")
    throw Error(file + " missing the large link preview");
  // Crawlers need an absolute address, and it has to be a file we ship.
  const image = tag("og:image") || "";
  if (
    !image.startsWith(site + prefix + "/") ||
    !existsSync(join("out", image.slice((site + prefix).length).split("?")[0]))
  )
    throw Error(file + " has no usable og:image: " + image);
  for (const [, raw] of doc.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const path = decodeURIComponent(raw.split(/[?#]/)[0]);
    if (!path.startsWith(prefix + "/")) throw Error("Outside base path " + raw);
    const target = path.slice(prefix.length);
    if (!existsSync(target.endsWith("/") ? html(target) : join("out", target)))
      throw Error(file + " missing " + target);
  }
}
// Keep unversioned bookmarks working for the default edition.
for (const parts of paths(lookup(mainID)).filter((p) => p.length)) {
  const path = parts.join("/");
  const to = prefix + link(mainID, path);
  mkdirSync(join("out", path), { recursive: true });
  writeFileSync(
    html(path),
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>Flora · Open snapshot</title><a href="' +
      to +
      '">Open the pinned snapshot</a><script>location.replace(' +
      JSON.stringify(to) +
      "+location.search+location.hash)</script></html>",
  );
}
writeFileSync("out/.nojekyll", "");
console.log(
  "Verified " +
    entries.length +
    " rendered pages. Export contains " +
    readdirSync("out", { recursive: true, withFileTypes: true }).filter((f) =>
      f.isFile(),
    ).length +
    " files.",
);
