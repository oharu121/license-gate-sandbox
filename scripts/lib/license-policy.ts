/**
 * The dependency license policy, shared by `pnpm check:licenses`
 * (scripts/license-check.ts) and the agent's install gate
 * (scripts/hooks/license-gate.ts). Both read scripts/license-policy.json, so
 * the allowlist has exactly one home.
 *
 * The policy is an allowlist. A license that is not listed fails, and so does a
 * missing or unrecognised one: a package with no license grants no rights. A
 * package that needs a license outside the list gets a named exception with a
 * reason, scoped to that package and that license only, so an exception never
 * widens the allowlist for anything else.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export interface LicenseException {
  /** A package name, or a prefix ending in `*` (covers platform variants such as `-darwin-arm64`). */
  package: string;
  /** The exact license string the exception accepts. */
  license: string;
  reason: string;
}

export interface LicensePolicy {
  allow: string[];
  exceptions: LicenseException[];
}

export type Verdict =
  | { ok: true; via: "allow" }
  | { ok: true; via: "exception"; exception: LicenseException }
  | { ok: false; why: string };

const POLICY_PATH = fileURLToPath(new URL("../license-policy.json", import.meta.url));

export function loadPolicy(): LicensePolicy {
  return JSON.parse(readFileSync(POLICY_PATH, "utf8")) as LicensePolicy;
}

function matchesPackage(pattern: string, name: string): boolean {
  return pattern.endsWith("*") ? name.startsWith(pattern.slice(0, -1)) : pattern === name;
}

/**
 * Whether an SPDX expression is satisfied by the allowlist. `A OR B` passes
 * when either side does, since the consumer may pick; `A AND B` needs both.
 * `WITH` clauses are not split: `GPL-2.0-only WITH Classpath-exception-2.0`
 * is judged as one identifier, so it fails unless listed verbatim.
 */
function expressionAllowed(expression: string, allow: Set<string>): boolean {
  const bare = expression.replace(/[()]/g, " ").trim();
  return bare
    .split(/\s+OR\s+/i)
    .some((alternative) =>
      alternative
        .split(/\s+AND\s+/i)
        .every((id) => allow.has(id.trim())),
    );
}

export function judge(name: string, license: string | undefined, policy: LicensePolicy): Verdict {
  const normalised = license?.trim();
  if (!normalised || /^(unknown|unlicensed|none|see license in .*)$/i.test(normalised)) {
    return { ok: false, why: `no usable license (${normalised || "missing"})` };
  }
  if (expressionAllowed(normalised, new Set(policy.allow))) {
    return { ok: true, via: "allow" };
  }
  const exception = policy.exceptions.find(
    (e) => matchesPackage(e.package, name) && e.license === normalised,
  );
  if (exception) return { ok: true, via: "exception", exception };
  return { ok: false, why: `${normalised} is not on the allowlist` };
}
