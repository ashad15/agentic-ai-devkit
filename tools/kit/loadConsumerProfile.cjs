"use strict";

const fs = require("fs");
const path = require("path");

const PROFILE_REL = path.join(".cursor", "kit-profile.json");

/**
 * Read `.cursor/kit-profile.json` from a consumer repo root.
 * @param {string} consumerRoot
 */
function loadConsumerProfile(consumerRoot) {
  const profilePath = path.join(consumerRoot, PROFILE_REL);
  if (!fs.existsSync(profilePath)) {
    throw new Error(
      `Missing ${PROFILE_REL} — run \`ai-devkit install --repo <name>\` first.`
    );
  }
  return JSON.parse(fs.readFileSync(profilePath, "utf8"));
}

function buildHighRiskPathParts(profile) {
  const paths = profile.paths || {};
  const fromPaths = [
    paths.actions,
    paths.reducers,
    paths.axiosHelper,
    paths.routesEntry,
    paths.permissionKeys,
    paths.initEntry,
    paths.components,
    paths.constants,
  ].filter(Boolean);

  const extras = profile.highRiskIncludes || [];
  return [...fromPaths, ...extras];
}

function joinPath(base, suffix) {
  const b = String(base || "").replace(/\/+$/, "");
  const s = String(suffix || "").replace(/^\/+/, "");
  return s ? `${b}/${s}` : b;
}

function reusableActionTypesPath(profile) {
  return joinPath(profile.paths.reusableSnippets, "src/actions/Types.js");
}

function isUnderActions(relFile, profile) {
  const actions = profile.paths.actions;
  if (actions && relFile.startsWith(actions)) return true;
  return relFile.includes("/actions/");
}

module.exports = {
  loadConsumerProfile,
  buildHighRiskPathParts,
  joinPath,
  reusableActionTypesPath,
  isUnderActions,
  PROFILE_REL,
};
