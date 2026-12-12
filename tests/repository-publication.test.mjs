import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadConfigFromFile } from "vite";
import { validateReleaseNotes } from "../scripts/validate-release-notes.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");

const [
  packageSource,
  cargoSource,
  cargoLockSource,
  tauriSource,
  appSource,
  packageLockSource,
  ciSource,
  releaseSource,
  pagesSource,
  dependabotSource,
  contributingSource,
  securitySource,
  supportSource,
  issueConfigSource,
  publicationSource,
  ...readmes
] = await Promise.all([
  read("package.json"),
  read("src-tauri/Cargo.toml"),
  read("src-tauri/Cargo.lock"),
  read("src-tauri/tauri.conf.json"),
  read("src/app.ts"),
  read("package-lock.json"),
  read(".github/workflows/ci.yml"),
  read(".github/workflows/release.yml"),
  read(".github/workflows/pages.yml"),
  read(".github/dependabot.yml"),
  read("CONTRIBUTING.md"),
  read("SECURITY.md"),
  read("SUPPORT.md"),
  read(".github/ISSUE_TEMPLATE/config.yml"),
  read("docs/PUBLICATION.md"),
  ...[
    "README.md",
    "README.en.md",
    "README.zh-TW.md",
    "README.ja.md",
    "README.es.md",
    "README.fr.md",
    "README.de.md",
  ].map(read),
]);

const packageJson = JSON.parse(packageSource);
const tauriConfig = JSON.parse(tauriSource);

test("public package metadata and application versions stay synchronized", async () => {
  const packageLock = JSON.parse(packageLockSource);
  assert.match(packageJson.version, /^\d+\.\d+\.\d+$/);
  assert.equal(packageLock.version, packageJson.version);
  assert.equal(packageLock.packages[""].version, packageJson.version);
  assert.equal(packageJson.license, "GPL-3.0-or-later");
  assert.equal(packageJson.repository.url, "git+https://github.com/woooooooooolf/eRAW.git");
  assert.equal(tauriConfig.version, packageJson.version);
  assert.equal(cargoSource.match(/^version = "([^"]+)"$/m)?.[1], packageJson.version);
  assert.equal(cargoLockSource.match(/^name = "eraw"\r?\nversion = "([^"]+)"$/m)?.[1], packageJson.version);
  assert.match(cargoSource, /rust-version = "1\.94"/);
  assert.match(cargoSource, /repository = "https:\/\/github\.com\/woooooooooolf\/eRAW"/);
  const vite = await loadConfigFromFile(
    { command: "build", mode: "production" },
    fileURLToPath(new URL("vite.config.ts", root)),
  );
  assert.equal(vite.config.define.__ERAW_VERSION__, JSON.stringify(packageJson.version));
  assert.match(appSource, /aboutDialogTemplate\(__ERAW_VERSION__,/);
});

test("community files express a maintenance-focused contribution policy", async () => {
  assert.match(contributingSource, /AI assistance/);
  assert.match(contributingSource, /reproducible defects/i);
  assert.match(contributingSource, /not prioritized/i);
  assert.match(securitySource, /Report a vulnerability/);
  assert.match(supportSource, /response and fix timelines are not guaranteed/);
  assert.match(issueConfigSource, /blank_issues_enabled:\s*false/);
  await assert.rejects(access(new URL("CODE_OF_CONDUCT.md", root)));
});

test("all localized READMEs describe implemented ROI statistics and contribution boundaries", () => {
  for (const source of readmes) {
    assert.match(source, /CONTRIBUTING\.md/);
    assert.match(source, /SECURITY\.md/);
    assert.match(source, /releases\/latest/);
    assert.match(source, /Authenticode/);
    assert.match(source, /SmartScreen/);
    assert.match(source, /SHA-256/);
    assert.doesNotMatch(source, /not yet connected to region statistics|尚未接入区域统计|尚未連接區域統計|領域統計にはまだ接続|todavía no está conectado|n’est pas encore relié|noch nicht mit Bereichsstatistiken/i);
  }
});

test("dependency automation covers npm, Cargo, and GitHub Actions", () => {
  assert.match(dependabotSource, /package-ecosystem:\s*npm/);
  assert.match(dependabotSource, /package-ecosystem:\s*cargo/);
  assert.match(dependabotSource, /package-ecosystem:\s*github-actions/);
  assert.match(packageSource, /"notices":\s*"node scripts\/generate-third-party-notices\.mjs"/);
  assert.doesNotMatch(cargoLockSource, /name = "quick-xml"\r?\nversion = "0\.38\./);
  assert.match(publicationSource, /RUSTSEC-2026-0194/);
  assert.match(publicationSource, /RUSTSEC-2026-0195/);
});

// Scope ordering checks to named steps in one job, so a command from a
// different platform or the publishing job cannot satisfy a missing step.
function jobSteps(workflow, jobId) {
  const job = workflow.replaceAll("\r\n", "\n").split(/^  (?=\S)/m).find(section => section.startsWith(`${jobId}:\n`));
  assert.ok(job, `Missing job: ${jobId}`);
  return job.split(/^      - name: /m).slice(1);
}

function assertStepOrder(steps, expected) {
  let previous = -1;
  for (const [name, command] of expected) {
    const index = steps.findIndex(step => step.startsWith(name + "\n"));
    assert.ok(index >= 0, `Missing step: ${name}`);
    assert.ok(index > previous, `Step out of order: ${name}`);
    assert.match(steps[index], command, `Missing command in ${name}`);
    previous = index;
  }
}

test("step checks reject missing commands, wrong order and steps in another job", () => {
  const workflow = "jobs:\n  a:\n      - name: Build\n        run: build\n  b:\n      - name: Test\n        run: test\n";
  const build = ["Build", /run: build/];
  const testStep = ["Test", /run: test/];
  const steps = jobSteps(workflow, "a");
  assert.throws(() => assertStepOrder(steps, [testStep, build]), /Missing step: Test/);
  assert.throws(() => assertStepOrder(steps, [["Build", /run: wrong/]]), /Missing command/);
  assert.throws(() => assertStepOrder([...steps, ...jobSteps(workflow, "b")], [testStep, build]), /out of order/);
});

test("workflows pin actions and protect build and release integrity", () => {
  for (const workflow of [ciSource, releaseSource, pagesSource]) {
    const uses = [...workflow.matchAll(/^\s*uses:\s*([^\s#]+).*$/gm)].map((match) => match[1]);
    assert.ok(uses.length > 0);
    for (const action of uses) assert.match(action, /@[0-9a-f]{40}$/);
  }
  assert.match(ciSource, /Verify third-party dependency notices/);
  assert.match(ciSource, /npm\.cmd run check:site/);
  assert.match(ciSource, /npm\.cmd run build:site/);
  assertStepOrder(jobSteps(ciSource, "verify"), [
    ["Build standalone release executable", /^ +run: npm\.cmd run release$/m],
    ["Verify Release CLI feedback and exit status", /^ +run: npm\.cmd run test:cli$/m],
  ]);
  const optimizedRegression = /^ +run: cargo test .*--release .*--test glib_variant_str_iter$/m;
  assertStepOrder(jobSteps(ciSource, "linux"), [
    ["Run optimized glib regression", optimizedRegression],
    ["Build Linux DEB and AppImage", /^ +run: npm run release:linux$/m],
    ["Verify Linux CLI and installation packages", /^ +npm run test:cli$/m],
    ["Exercise real Linux WebView", /xvfb-run -a node tests\/linux-webdriver\.mjs/],
  ]);
  const releaseSteps = jobSteps(releaseSource, "build");
  assertStepOrder(releaseSteps, [
    ["Run Rust tests", /^ +run: cargo test --locked /m],
    ["Run optimized Linux regression", optimizedRegression],
    ["Build release artifacts", /^ +run: \$\{\{ matrix\.command \}\}$/m],
    ["Verify Release CLI feedback and exit status", /^ +run: npm run test:cli$/m],
    ["Verify real Linux WebView", /xvfb-run -a node tests\/linux-webdriver\.mjs/],
  ]);
  const buildStep = releaseSteps.findIndex(step => step.startsWith("Build release artifacts\n"));
  assert.doesNotMatch(releaseSteps.slice(buildStep + 1).join("\n"), /cargo test /,
    "Cargo integration tests must not replace the production binary after bundling");
  assert.match(releaseSource, /platform: windows/);
  assert.match(releaseSource, /platform: linux/);
  assert.match(releaseSource, /runner: ubuntu-24\.04/);
  assert.match(releaseSource, /needs: build/);
  assert.match(releaseSource, /node scripts\/release-assets\.mjs/);
  assert.match(releaseSource, /node scripts\/publish-release\.mjs/);
  assert.match(releaseSource, /node scripts\/verify-linux-packages\.mjs/);
  assert.match(releaseSource, /node scripts\/validate-release-notes\.mjs/);
  assert.doesNotMatch(releaseSource, /Compress-Archive|\.zip|dependency-graph\/sbom|THIRD_PARTY_LICENSES|--generate-notes/);
  assert.match(releaseSource, /attest-build-provenance@[0-9a-f]{40}/);
  assert.match(releaseSource, /artifacts\/\*\.AppImage/);
  assert.match(releaseSource, /repository\.visibility == 'public'/);
  assert.match(pagesSource, /pages:\s*write/);
  assert.match(pagesSource, /id-token:\s*write/);
  assert.match(pagesSource, /npm run check:site/);
  assert.match(pagesSource, /npm run test:site/);
  assert.match(pagesSource, /npm run build:site/);
  assert.match(pagesSource, /path:\s*\.\/dist-site/);
  assert.match(pagesSource, /name:\s*github-pages/);
  assert.match(publicationSource, /Secret scanning/);
  assert.match(publicationSource, /enforce_admins=false/);
  assert.match(publicationSource, /GHSA-wrw7-89jp-8q8g/);
  assert.match(publicationSource, /DEPENDENCY_PATCHES\.md/);
});

test("release notes accept Chinese lists and reject titles, missing sections and generated prose", () => {
  const valid = "### Changed\n\n- 调整 EXE 发布方式。\n\n### Fixed\n\n- 无。\n\n### Docs\n\n- 更新 CLI 文档。\n";
  assert.doesNotThrow(() => validateReleaseNotes(valid));
  assert.doesNotThrow(() => validateReleaseNotes("\uFEFF" + valid.replaceAll("\n", "\r\n")));
  for (const invalid of [
    "", "# eRAW V1.0.0\n" + valid, "更新说明\n" + valid,
    valid.replace("### Fixed\n\n- 无。\n\n", ""),
    valid.replace("- 无。", ""),
    valid.replace("### Fixed", "### Docs"),
    valid.replace("- 无。", "No fixes."),
    valid.replace("- 无。", "- No fixes."),
    valid + "\n完整变更：https://example.com\n",
  ]) assert.throws(() => validateReleaseNotes(invalid));
});
