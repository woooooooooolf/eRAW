import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { renderToString } from "katex";

const url = (source) => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const compile = async (file) => ts.transpileModule(await readFile(new URL(file, import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const [base, cli, processing, localized] = await Promise.all([
  compile("../src/help-content.ts"), compile("../src/help-cli.ts"), compile("../src/help-processing.ts"), compile("../src/help-content-localized.ts"),
]);
const { getHelpCatalog } = await import(url(localized
  .replaceAll('"./help-content"', JSON.stringify(url(base)))
  .replaceAll('"./help-cli"', JSON.stringify(url(cli)))
  .replaceAll('"./help-processing"', JSON.stringify(url(processing.replaceAll('"./help-content"', JSON.stringify(url(base))))))));

test("all seven runtime manuals insert exactly one localized CLI article without losing existing pages", () => {
  let examples;
  const original = ["start", "workflow", "layout", "packing", "cfa", "remosaic", "demosaic", "rendering", "inspection", "statistics", "charts", "export", "boundaries", "glossary"];
  const titles = new Set();
  for (const locale of ["en", "zh-CN", "zh-TW", "ja", "es", "fr", "de"]) {
    const catalog = getHelpCatalog(locale);
    assert.equal(catalog.groups.length, 5);
    assert.equal(catalog.sections.length, 20);
    assert.equal(new Set(catalog.sections.map((s) => s.id)).size, 20);
    assert.deepEqual(catalog.sections.filter((s) => !["cli", "pipeline", "preview-offset", "display-range", "white-balance", "display-exposure"].includes(s.id)).map((s) => s.id), original);
    const position = catalog.sections.findIndex((s) => s.id === "cli");
    assert.equal(catalog.sections[position - 1].id, "workflow");
    const page = catalog.sections[position];
    assert.equal(page.group, "guide");
    assert.ok(page.summary.trim());
    titles.add(page.title);
    const commands = page.body.match(/<pre class="help-command">([\s\S]*?)<\/pre>/)?.[1];
    assert.ok(commands);
    assert.ok(commands.startsWith("&amp;"));
    assert.ok(commands.includes("--skill"));
    if (examples) assert.equal(commands, examples);
    examples = commands;
  }
  assert.equal(titles.size, 7);
});

test("all seven manuals share identical formulas that render strictly to MathML", () => {
  let reference;
  for(const locale of ["zh-CN","en","zh-TW","ja","es","fr","de"]){
    const formulas=[];
    for(const section of getHelpCatalog(locale).sections){
      for(const match of section.body.matchAll(/<div class="help-latex" data-latex>([\s\S]*?)<\/div>/g)){
        const formula=match[1].replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&amp;","&");
        formulas.push(formula);
        const math=renderToString(formula,{displayMode:true,output:"mathml",strict:"error",throwOnError:true});
        assert.ok(math.includes("<math"));
      }
    }
    assert.equal(formulas.length,42);
    if(reference)assert.deepEqual(formulas,reference);else reference=formulas;
  }
});


test("all manuals expose the complete file-list workflow outside the CLI article", () => {
  for (const locale of ["en", "zh-CN", "zh-TW", "ja", "es", "fr", "de"]) {
    const catalog = getHelpCatalog(locale);
    const workflow = catalog.sections.find(section => section.id === "workflow");
    assert.ok(workflow.body.includes("data-help-file-list"));
    assert.deepEqual([...workflow.body.matchAll(/data-file-list-topic="([^"]+)"/g)].map(match => match[1]), ["entry", "selection", "layout", "parameters"]);
    assert.ok(workflow.summary.trim());
    const cli = catalog.sections.find(section => section.id === "cli");
    assert.ok(cli.body.includes("first.raw") && cli.body.includes("second.raw"));
    assert.equal(catalog.sections.length, 20);
  }
});

test("all seven runtime manuals expose a separate white-balance article with controls, estimates and boundaries", () => {
  const headings = new Set();
  for (const locale of ["en", "zh-CN", "zh-TW", "ja", "es", "fr", "de"]) {
    const catalog = getHelpCatalog(locale);
    const page = catalog.sections.find(section => section.id === "white-balance");
    assert.ok(page.body.includes("data-help-white-balance"));
    assert.deepEqual([...page.body.matchAll(/data-white-balance-topic="([^"]+)"/g)].map(match => match[1]),
      ["controls", "sampling", "boundaries"]);
    assert.ok(page.body.includes("0.01") && page.body.includes("32×32") && page.body.includes("1,048,576"));
    const title = page.title;
    assert.ok(title?.trim());
    headings.add(title);
    assert.equal(catalog.sections.length, 20);
    assert.ok(catalog.sections.find(section => section.id === "workflow").body.includes("R/B"));
  }
  assert.equal(headings.size, 7);
});


test("processing chapters follow the data path and all reading links target real pages", () => {
  const expected = ["start", "workflow", "cli", "layout", "packing", "cfa", "pipeline", "preview-offset", "remosaic", "demosaic", "display-range", "white-balance", "display-exposure", "rendering", "inspection", "statistics", "charts", "export", "boundaries", "glossary"];
  for (const locale of ["zh-CN", "en", "zh-TW", "ja", "es", "fr", "de"]) {
    const catalog = getHelpCatalog(locale);
    assert.deepEqual(catalog.sections.map(section => section.id), expected);
    const pipeline = catalog.sections.find(section => section.id === "pipeline");
    assert.ok(pipeline.body.includes("data-help-pipeline"));
    const range = catalog.sections.find(section => section.id === "display-range");
    assert.ok(range.body.includes("0≤L&lt;U≤F"), "inequalities remain visible text, not unknown HTML tags");
    assert.equal((pipeline.body.match(/<article>/g) ?? []).length, 5);
    assert.equal((pipeline.body.match(/<tr>/g) ?? []).length, 4, "three distinct output/data paths");
    assert.ok(catalog.sections.find(section => section.id === "preview-offset").body.includes("data-help-preview-offset"));
    const lod = catalog.sections.find(section => section.id === "rendering");
    assert.equal(lod.body.includes("data-help-white-balance"), false);
    assert.equal(lod.body.includes("data-help-preview-offset"), false);
    for (const page of catalog.sections) {
      for (const match of page.body.matchAll(/data-help-target="([^"]+)"/g)) {
        assert.ok(expected.includes(match[1]), `${locale}/${page.id} -> ${match[1]}`);
        assert.ok(page.body.includes(`href="#${match[1]}"`));
      }
    }
  }
});
