import { cp, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const destination = path.join(root, "dist");
const staticEntries = [
  "index.html",
  "styles.css",
  "assets",
  "src",
  "manifest.webmanifest",
];

await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });

for (const entry of staticEntries) {
  const source = path.join(root, entry);
  const target = path.join(destination, entry);
  try {
    await cp(source, target, { recursive: true });
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

const files = await listFiles(destination);
console.log(`Built ${files.length} files in ${path.relative(root, destination)}/`);

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFiles(fullPath)));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}
