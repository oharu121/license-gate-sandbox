#!/usr/bin/env node
/**
 * `pnpm check:licenses`: fails when any installed package, direct or
 * transitive, carries a license that scripts/license-policy.json does not
 * allow.
 *
 * Reads `pnpm -r licenses list --json`, which walks the installed tree, so run it
 * after `pnpm install`. It sees only the packages installed for this platform:
 * a platform-specific optional dependency such as `@img/sharp-libvips-linux-x64`
 * appears on Linux CI and not on macOS, which is why exceptions match a name
 * prefix.
 *
 * Exceptions in use are printed on every run so they stay visible; an
 * exception that nothing matches any more is reported too, so a dependency
 * that was dropped does not leave its exception behind.
 */
import { execFileSync } from "node:child_process";
import { judge, loadPolicy } from "./lib/license-policy.ts";

interface LicensedPackage {
  name: string;
  versions: string[];
  license: string;
}

// `-r` matters in a workspace: without it, pnpm stops at a `workspace:` link and
// never lists what the linked package depends on, so a GPL package one hop
// behind a local package passes unseen.
const raw = execFileSync("pnpm", ["-r", "licenses", "list", "--json"], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
const byLicense = JSON.parse(raw) as Record<string, LicensedPackage[]>;
const policy = loadPolicy();

const failures: string[] = [];
const excepted: string[] = [];
const usedExceptions = new Set<string>();
let total = 0;

for (const [license, packages] of Object.entries(byLicense)) {
  for (const pkg of packages) {
    total++;
    const label = `${pkg.name}@${pkg.versions.join(",")}`;
    const verdict = judge(pkg.name, pkg.license ?? license, policy);
    if (!verdict.ok) {
      failures.push(`  ${label}: ${verdict.why}`);
    } else if (verdict.via === "exception") {
      excepted.push(`  ${label} (${license})`);
      usedExceptions.add(verdict.exception.package);
    }
  }
}

if (excepted.length > 0) {
  console.log(`Allowed by exception (${excepted.length}):\n${excepted.join("\n")}`);
}

const unused = policy.exceptions.filter((e) => !usedExceptions.has(e.package));
if (unused.length > 0) {
  console.log(
    `Warning: ${unused.length} exception(s) match no installed package on this platform:\n` +
      unused.map((e) => `  ${e.package} (${e.license})`).join("\n"),
  );
}

if (failures.length > 0) {
  console.error(
    `\n${failures.length} package(s) fail the license policy:\n${failures.join("\n")}\n\n` +
      "Remove the dependency, or add a named exception with a reason to scripts/license-policy.json.",
  );
  process.exit(1);
}

console.log(`All ${total} installed packages pass the license policy.`);
