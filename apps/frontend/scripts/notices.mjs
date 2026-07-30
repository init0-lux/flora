import { readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const project = fileURLToPath(new URL("../", import.meta.url));
const output = join(project, "public", "third-party-notices.txt");
const root = join(project, "package.json");
const visited = new Set();
const packages = [];
const bundledNotices = [];
const noticeFile = /(?:^|[._-])(?:licen[cs]e|copying|notice)(?:$|[._-])/i;

async function readManifest(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

async function locate(name, manifest) {
  // Resolve from the consuming package, including its pnpm dependency context.
  // Reading package.json by path also works when package exports hide it.
  const resolver = createRequire(manifest);
  for (const directory of resolver.resolve.paths(name) ?? []) {
    try {
      return await realpath(join(directory, name, "package.json"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  throw new Error(
    `Cannot locate installed dependency ${name} from ${manifest}`,
  );
}

async function notices(directory, recursive = false) {
  const result = [];
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries.sort((left, right) =>
    left.name.localeCompare(right.name, "en"),
  )) {
    const path = join(directory, entry.name);
    if (entry.isFile() && noticeFile.test(entry.name)) result.push(path);
    if (recursive && entry.isDirectory())
      result.push(...(await notices(path, true)));
  }
  return result;
}

async function collect(name, parent) {
  const manifest = await locate(name, parent);
  if (visited.has(manifest)) return;
  visited.add(manifest);

  const metadata = await readManifest(manifest);
  const directory = dirname(manifest);
  const files = await notices(directory);
  const title = `${metadata.name} ${metadata.version} (${metadata.license ?? "see installed notices"})`;
  if (files.length === 0)
    console.warn(`No installed license or notice file for ${title}`);
  packages.push({ title, directory, files });

  if (metadata.name === "next") {
    const files = await notices(join(directory, "dist", "compiled"), true);
    bundledNotices.push({
      title: `${metadata.name} ${metadata.version} bundled components`,
      directory,
      files,
    });
  }

  for (const dependency of Object.keys(metadata.dependencies ?? {})) {
    await collect(dependency, manifest);
  }
}

const metadata = await readManifest(root);
for (const name of Object.keys(metadata.dependencies ?? {})) {
  await collect(name, root);
}

const outputLines = [
  "Flora frontend third-party notices",
  "",
  "License and notice files supplied by installed frontend dependencies, including local fonts.",
  "This list includes transitive dependencies and notices shipped with Next.js bundled components.",
  "A listed dependency may be used only during the static build.",
];

for (const { title, directory, files } of [
  ...packages.sort((left, right) =>
    left.title.localeCompare(right.title, "en"),
  ),
  ...bundledNotices,
]) {
  outputLines.push("", `=== ${title} ===`);
  if (files.length === 0)
    outputLines.push(
      "",
      "No separate license or notice file was supplied in this package.",
    );
  for (const path of files) {
    outputLines.push(
      "",
      relative(directory, path),
      "",
      (await readFile(path, "utf8")).trimEnd(),
    );
  }
}

await writeFile(output, outputLines.join("\n") + "\n");
console.log(
  `Wrote ${relative(project, output)} for ${packages.length} installed packages.`,
);
