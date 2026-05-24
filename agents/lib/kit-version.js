import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KIT_ROOT = path.resolve(__dirname, "../..");

/** @returns {string} Semver from kit package.json (e.g. 1.0.2). */
export function readKitVersion() {
  try {
    const raw = fs.readFileSync(path.join(KIT_ROOT, "package.json"), "utf8");
    return JSON.parse(raw).version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}
