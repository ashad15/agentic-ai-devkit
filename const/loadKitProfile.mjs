/**
 * Load kit-const repo profiles and write consumer `.cursor/kit-profile.json`.
 */

import fs from "fs";
import path from "path";
import readline from "readline";

export function loadKitConst(kitRoot) {
  const constPath = path.join(kitRoot, "const", "kit-const.json");
  if (!fs.existsSync(constPath)) {
    throw new Error(`missing kit-const.json: ${constPath}`);
  }
  return JSON.parse(fs.readFileSync(constPath, "utf8"));
}

export function listRepoNames(kitConst) {
  return Object.keys(kitConst.repos || {}).sort();
}

export function resolveRepoProfile(kitConst, repoName) {
  const key = String(repoName || "").trim();
  const repo = kitConst.repos?.[key];
  if (!repo) {
    const available = listRepoNames(kitConst);
    throw new Error(
      `unknown repo "${key}". Available: ${available.join(", ")}`
    );
  }
  return {
    repoName: key,
    highRiskIncludes: kitConst.highRiskIncludes || [],
    paths: repo.paths,
    stackSummary: repo.stackSummary || [],
    repoLearning: repo.repoLearning,
  };
}

export function readExistingProfile(consumerRoot) {
  const profilePath = path.join(consumerRoot, ".cursor", "kit-profile.json");
  if (!fs.existsSync(profilePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(profilePath, "utf8"));
  } catch {
    return null;
  }
}

export function writeKitProfile(consumerRoot, profile) {
  const dir = path.join(consumerRoot, ".cursor");
  fs.mkdirSync(dir, { recursive: true });
  const payload = {
    repoName: profile.repoName,
    repoLearning: profile.repoLearning,
    highRiskIncludes: profile.highRiskIncludes,
    paths: profile.paths,
    stackSummary: profile.stackSummary,
    installedAt: new Date().toISOString(),
  };
  const profilePath = path.join(dir, "kit-profile.json");
  fs.writeFileSync(profilePath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  return profilePath;
}

function normalizeRepoInput(input, repoNames) {
  const raw = String(input || "").trim();
  if (!raw) return null;
  const exact = repoNames.find((n) => n === raw);
  if (exact) return exact;
  const lower = raw.toLowerCase();
  const ci = repoNames.find((n) => n.toLowerCase() === lower);
  if (ci) return ci;
  return raw;
}

export async function resolveRepoNameForInstall({
  kitConst,
  consumerRoot,
  repoFlag,
  forcePrompt = false,
}) {
  const repoNames = listRepoNames(kitConst);
  if (repoNames.length === 0) {
    throw new Error("kit-const.json has no repos defined");
  }

  const fromEnv = process.env.AI_DEVKIT_REPO?.trim();
  const fromFlag = repoFlag?.trim();
  const existing = readExistingProfile(consumerRoot);

  let candidate = fromFlag || fromEnv;
  if (candidate) {
    return resolveRepoProfile(kitConst, normalizeRepoInput(candidate, repoNames));
  }

  if (!forcePrompt && existing?.repoName && kitConst.repos[existing.repoName]) {
    console.log(
      `[ai-devkit:install] using existing profile repo: ${existing.repoName} (pass --repo to change)`
    );
    return resolveRepoProfile(kitConst, existing.repoName);
  }

  if (!process.stdin.isTTY) {
    throw new Error(
      `Non-interactive install requires --repo <name> or AI_DEVKIT_REPO. Available: ${repoNames.join(", ")}`
    );
  }

  const hint = repoNames.join(", ");
  const answer = await new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(`Repo profile? (${hint}): `, (value) => {
      rl.close();
      resolve(value);
    });
  });

  const picked = normalizeRepoInput(answer, repoNames);
  if (!picked || !kitConst.repos[picked]) {
    throw new Error(
      `invalid repo "${answer}". Available: ${repoNames.join(", ")}`
    );
  }
  return resolveRepoProfile(kitConst, picked);
}
