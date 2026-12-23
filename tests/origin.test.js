// What the reader makes of real listing text. Run: node --test tests/origin.test.js
const test = require("node:test")
const assert = require("node:assert/strict")
const O = require("../extension/origin.js")

const tiers = (text, field = "title") => O.read(text, field).map(f => f.tier)
const verdict = (texts, rows = [], seller) => O.judgeProduct({
  texts: texts.map(t => typeof t == "string" ? {field: "bullet", text: t} : t), rows,
}, seller).verdict

test("every way of writing the country reads the same", () => {
  for (const s of ["Made in USA", "Made in the USA", "MADE IN U.S.A.", "Made in the U.S.", "made in usa",
    "Made in America", "Made in the United States", "Made in the United States of America", "Made in US",
    "Made In: USA", "Proudly Made in the USA", "Made right here in the USA", "Manufactured in the USA",
    "Built in the USA", "Handcrafted in USA", "Crafted in America", "100% Made in USA", "Hand made in USA",
    "USA Made", "USA-made", "American Made", "American-made", "U.S.-made", "Product of USA",
    "Grown in the USA", "Designed and made in USA", "Designed, engineered and manufactured in the USA",
    "Manufactured and packaged in the USA", "Made in Vermont, USA", "Made in Northfield, Vermont, USA",
    "Country of Origin: USA", "Berry Amendment compliant"])
    assert.deepEqual(tiers(s), ["usa"], s)
})

test("lowercase us is a pronoun, not a country", () => {
  assert.deepEqual(tiers("made by us in our shop"), [])
  assert.deepEqual(tiers("contact us for sizes"), [])
})

test("a US state or city counts, and says so", () => {
  const f = O.read("Lodge skillet, Made in Tennessee", "title")
  assert.equal(f[0].tier, "usa"); assert.equal(f[0].place, "tennessee")
  assert.deepEqual(tiers("Handmade in Brooklyn"), ["usa"])
  assert.deepEqual(tiers("Made in New Mexico"), ["usa"])
  assert.deepEqual(tiers("Made in Indiana"), ["usa"])
})

test("Georgia alone is not taken for the state", () => {
  assert.deepEqual(tiers("Made in Georgia Leather Cast Iron Handle Holder"), ["hedge"])
  assert.deepEqual(tiers("Made in Georgia, USA"), ["usa"])
})

test("a claim that takes something back is qualified", () => {
  for (const s of ["Made in the USA of imported and domestic material.", "Made in USA with global materials",
    "Made in the USA with US and imported parts", "Made in USA from domestic and imported components",
    "Made in the USA from globally sourced ingredients", "Made in USA with imported fabric",
    "Partially made in USA", "Built in the USA with foreign and domestic components"])
    assert.deepEqual(tiers(s), ["qualified"], s)
  assert.deepEqual(tiers("Made in USA with premium materials"), ["usa"])
  assert.deepEqual(tiers("Made in USA from 100% American steel"), ["usa"])
  assert.deepEqual(tiers("SAMSOX Merino Wool Boot Socks, Made in USA, Heavyweight with Full Cushion, Tactical Socks for Hunting (Bozeman)"), ["usa"])
})

test("one step of the work is its own, lesser claim", () => {
  for (const s of ["Assembled in USA", "Sewn in the USA", "Printed in the USA", "Designed and assembled in USA",
    "Packaged in the USA", "Roasted in USA", "Bottled in the USA", "Knit in Vermont", "Hand poured in the USA"])
    assert.deepEqual(tiers(s), ["step"], s)
  assert.deepEqual(tiers("Assembled in the USA with global components"), ["qualified"])
  // alone it is "USA in part"; beside a plain "made in USA" it takes nothing back
  assert.equal(verdict(["Assembled in USA"]), "qualified")
  assert.equal(verdict(["Printed in the USA on an imported shirt"]), "qualified")
  // People Socks, B009CCRK8C: six plain claims and "knitted in USA"
  assert.equal(verdict([{field: "title", text: "PEOPLE SOCKS Men's Women's Merino wool crew socks 4 pairs 71% premium with Arch support Made in USA"},
    "Made In USA: Alabama with the highest grade 23.5 Micron yarn",
    {field: "description", text: "Made from quality Australian Merino Wool and knitted in USA. Each pair is cushioned throughout"}],
    [{key: "Import Designation", value: "Made in USA"}, {key: "Origin", value: "Made in USA"}]), "usa")
})

test("a search result judged by its title alone says so", () => {
  const t = O.judgeTitle("Lodge Cast Iron Skillet, Made in USA")
  assert.equal(t.verdict, "usa"); assert.equal(t.label, "Title says made in USA"); assert.equal(t.titleOnly, true)
  assert.equal(O.judgeTitle("Flashlight, Assembled in USA").label, "Title says USA in part")
  assert.equal(O.judgeTitle("iPhone Charger Fast Charging 2Pack").label, "Not checked yet")
  assert.equal(O.judgeTitle("Alpaca Socks, Made in Peru").label, "Made in Peru")
  assert.equal(O.judgeTitle("Socks, Made in the USA or Imported").verdict, "unstated")
})

test("Amazon's \"or imported\" is no statement at all", () => {
  for (const s of ["Made in the USA or Imported", "Made in USA and Imported", "Made in the USA and/or Imported",
    "Imported or Made in USA", "Made in USA / Imported"])
    assert.deepEqual(tiers(s), ["hedge"], s)
})

test("American-sounding words that say nothing of origin", () => {
  for (const s of ["Designed in California", "Designed in the USA", "Engineered and tested in the USA",
    "USA company", "American owned and operated", "US seller, fast shipping", "Ships from USA",
    "Shipped from our USA warehouse", "USA Brand", "US-based customer service", "Made with American leather",
    "Made from 100% USA steel", "Headquartered in Texas"])
    assert.deepEqual([...new Set(tiers(s))], ["weasel"], s)
  // not origin talk at all
  for (const s of ["USB C Charger", "Team USA jersey", "US Size 8", "American flag 3x5 ft", "Made In Cookware 10 inch pan",
    "USA Pan Bakeware Half Sheet Pan", "Us Weekly"])
    assert.deepEqual(tiers(s), [], s)
})

test("imported, and from where", () => {
  assert.equal(O.read("Made in China", "bullet")[0].country, "China")
  assert.equal(O.read("Made in PRC", "bullet")[0].country, "China")
  assert.equal(O.read("Made in P.R.C.", "bullet")[0].country, "China")
  assert.equal(O.read("Manufactured in Vietnam", "bullet")[0].country, "Vietnam")
  assert.equal(O.read("Product of Brazil", "bullet")[0].country, "Brazil")
  assert.equal(O.read("Imported from Italy", "bullet")[0].country, "Italy")
  assert.equal(O.read("Assembled in Mexico", "bullet")[0].tier, "foreign")
  assert.deepEqual(tiers("Imported"), ["foreign"])
  assert.deepEqual(tiers("100% cotton. Imported. Machine wash"), ["foreign"])
  assert.deepEqual(tiers("Imported Italian leather wallet"), [])
  assert.deepEqual(tiers("Designed in USA, made in China"), ["foreign", "weasel"])
  assert.deepEqual(tiers("Made in Indiana"), ["usa"])
})

test("\"American-made\" hung on a feeling is not a claim about the item", () => {
  // Bell+Howell TacLight, B0H73G9CKR, read 2026-12-20: the listing's only origin words
  assert.deepEqual(tiers("WHY CHOOSE EMSON - AMERICAN-MADE TRUST SINCE 1946 - Emson has designed and engineered"), ["weasel"])
  assert.deepEqual(tiers("American Made quality you can trust"), ["weasel"])
  assert.deepEqual(tiers("USA-made craftsmanship"), ["weasel"])
  assert.deepEqual(tiers("American-made skillet"), ["usa"])
  assert.deepEqual(tiers("that can only come from an American Made product"), ["usa"])
})

test("a country named for what the item is not", () => {
  assert.deepEqual(tiers("Unlike cheap imports made in China, ours lasts"), ["weasel"])
  assert.deepEqual(tiers("Not made in China"), ["weasel"])
  assert.deepEqual(tiers("This is not made in USA"), ["notusa"])
  assert.deepEqual(tiers("Not just made in USA, but made to last"), ["usa"])
})

test("made in a US facility", () => {
  assert.deepEqual(tiers("Manufactured in a GMP certified facility in the USA"), ["usa"])
  assert.deepEqual(tiers("Made in our USA facility"), ["usa"])
  assert.deepEqual(tiers("Made in an FDA registered facility in the USA with globally sourced ingredients"), ["qualified"])
})

test("imported from where", () => {
  const label = (rows, seller) => O.judgeProduct({texts: [], rows}, seller).label
  const imported = [{key: "Import Designation", value: "Imported"}]
  assert.equal(label(imported), "Imported, country not named")
  assert.equal(label(imported, {shown: "x", country: "CN"}), "Imported, seller in China")
  assert.equal(label(imported, {shown: "x", country: "HK"}), "Imported, seller in Hong Kong")
  assert.equal(label(imported, {shown: "x", country: "US"}), "Imported, country not named")
  assert.equal(label(imported.concat({key: "Country of Origin", value: "Vietnam"}), {shown: "x", country: "CN"}), "Made in Vietnam")
  assert.equal(label([], {shown: "x", country: "CN"}), "Likely imported, seller in China")
  assert.equal(O.judgeProduct({texts: [{field: "bullet", text: "Made overseas"}, {field: "bullet", text: "Manufactured in overseas"}], rows: []}).label, "Made abroad, country not named")
  assert.equal(O.judgeProduct({texts: [{field: "bullet", text: "Not made in USA"}], rows: []}).label, "Not made in USA")
  // a listing read earlier, once its seller is known
  const before = O.judgeProduct({texts: [], rows: imported}), seller = {tier: "info", field: "seller", quote: "cozyy", note: "registered address not read yet"}
  assert.equal(before.named, false)
  const after = O.withSeller(before.findings.concat(seller), {name: "Yiwu Cozyy", country: "CN"})
  assert.equal(after.label, "Imported, seller in China"); assert.equal(after.findings.filter(f => f.field == "seller").length, 1)
})

test("labelled rows", () => {
  const row = (k, v) => O.readRow(k, v).map(f => f.tier)
  assert.deepEqual(row("Import Designation", "Made in the USA"), ["usa"])
  assert.deepEqual(row("Import Designation", "Made in USA"), ["usa"])
  assert.deepEqual(row("Import Designation", "Made in the USA or Imported"), ["hedge"])
  assert.deepEqual(row("Import Designation", "Made in the USA of imported and domestic material."), ["qualified"])
  assert.deepEqual(row("Import Designation", "Imported"), ["foreign"])
  assert.deepEqual(row("Origin", "Made in the USA"), ["usa"])
  assert.deepEqual(row("Origin", "Imported"), ["foreign"])
  assert.deepEqual(row("Country of Origin", "USA"), ["usa"])
  assert.deepEqual(row("Country of Origin \u200f : \u200e", "United States"), ["usa"])
  assert.deepEqual(row("Country as Labeled", "United States"), ["usa"])
  assert.equal(O.readRow("Country as Labeled", "Brazil")[0].country, "Brazil")
  assert.equal(O.readRow("Country of Origin", "China")[0].country, "China")
  assert.deepEqual(row("Region of Origin", "North America"), [])
  assert.deepEqual(row("Manufacturer", "Shenzhen Aobaisen Electronic Technology Co.,Ltd."), ["hint"])
  assert.deepEqual(row("Manufacturer", "GUUSMART / Shenzhen Yijiapin Trading Co., Ltd."), ["hint"])
  assert.deepEqual(row("Manufacturer", "Lodge Manufacturing Company"), [])
  assert.deepEqual(row("Manufacturer", "Stanley Black & Decker"), [])
  assert.deepEqual(row("Manufacturer", "China Glaze"), [])
  assert.deepEqual(row("Item Highlight", "Non-Toxic & Naturally Non-Stick Cast Iron Pan, Compatible with Oven, Stove, Grill & Campfire, Made in USA"), ["usa"])
  assert.deepEqual(row("Material", "Cast Iron"), [])
})

test("the seller's registered address", () => {
  assert.equal(O.readSeller({shown: "exsing", name: "shenzhenshiyixingguojimaoyiyouxiangongsi", country: "CN"})[0].tier, "hint")
  assert.equal(O.readSeller({shown: "SAMSOX", name: "Samsox LLC", country: "US"})[0].tier, "info")
  assert.equal(O.readSeller({amazon: true})[0].tier, "info")
  assert.deepEqual(O.readSeller(null), [])
})

test("verdicts on whole listings (text taken from real Amazon pages, December 2026)", () => {
  // Lodge 10.25 inch skillet, B00006JSUA: no origin row at all, the claim is in the bullets.
  assert.equal(verdict([{field: "title", text: "Lodge Pre-Seasoned Cast Iron Skillet, PFAS-Free, 10.25 Inches"},
    "About Lodge Cast Iron: Made in the USA, Lodge cookware is versatile and as easy to clean as it is to cook with"],
    [{key: "Manufacturer", value: "Lodge Manufacturing Company"}], {amazon: true}), "usa")
  // SAMSOX boot socks, B0BS6NVJ4H
  assert.equal(verdict([{field: "title", text: "SAMSOX Merino Wool Boot Socks, Made in USA, Heavyweight with Full Cushion"}],
    [{key: "Origin", value: "Made in the USA"}, {key: "Import Designation", value: "Made in the USA"}],
    {shown: "SAMSOX", country: "US"}), "usa")
  // SAMSOX 2-pack, B0CMTPDC4N: the title says USA, the designation takes some of it back.
  assert.equal(verdict([{field: "title", text: "SAMSOX 2-Pack Merino Wool Hiking Sock, Made in USA, Black/Grey L"}],
    [{key: "Import Designation", value: "Made in the USA of imported and domestic material."}]), "qualified")
  // Alvada wool socks, B07F3FFTMK
  assert.equal(verdict([{field: "title", text: "Alvada Merino Wool Hiking Socks Thermal Warm Crew Winter"}],
    [{key: "Import Designation", value: "Made in the USA or Imported"}]), "unstated")
  // Kids' camera, B0BWDWNH5G: says nothing, but the maker and the seller are in Shenzhen.
  const camera = O.judgeProduct({texts: [{field: "title", text: "ESOXOFFORE Instant Print Camera for Kids"}],
    rows: [{key: "Manufacturer", value: "Shenzhen Aobaisen Electronic Technology Co.,Ltd."}]})
  assert.equal(camera.verdict, "foreign"); assert.equal(camera.sure, false); assert.equal(camera.label, "Likely imported, maker in China")
  // Honey
  assert.equal(verdict([], [{key: "Country as Labeled", value: "United States"}, {key: "Region of Origin", value: "North America"}]), "usa")
  const honey = O.judgeProduct({texts: [], rows: [{key: "Country as Labeled", value: "Brazil"}]})
  assert.equal(honey.verdict, "foreign"); assert.equal(honey.label, "Made in Brazil")
  // Nothing said
  assert.equal(verdict([{field: "title", text: "CRAFTSMAN 25-Ft Tape Measure with Fraction Markings"}],
    [{key: "Manufacturer", value: "Stanley Black & Decker"}]), "unstated")
})

test("contradictions are shown, not resolved", () => {
  assert.equal(verdict(["Made in USA"], [], {shown: "bestdeal", country: "CN"}), "mixed")
  assert.equal(verdict(["Made in USA"], [{key: "Manufacturer", value: "Dongguan Hengli Co., Ltd"}]), "mixed")
  assert.equal(verdict(["Made in USA", "Imported"]), "mixed")
  assert.equal(verdict([{field: "title", text: "Flag Made in USA"}], [{key: "Import Designation", value: "Made in the USA or Imported"}]), "mixed")
  assert.equal(verdict(["Assembled in USA"], [{key: "Country of Origin", value: "China"}]), "mixed")
  assert.equal(verdict(["Designed in California"]), "unstated")
  assert.equal(verdict(["Designed in California", "Made in China"]), "foreign")
})

test("buyers' reports ride beside the verdict and never change it", () => {
  const p = O.judgeProduct({texts: [{field: "title", text: "Widget, Made in USA"}], rows: [],
    reviews: ["Box says Made in China. Returned.", "Love it", "So glad this is not made in China"]})
  assert.equal(p.verdict, "usa")
  const flag = p.findings.find(f => f.field == "reviews")
  assert.ok(flag && flag.flag); assert.match(flag.note, /^1 shown review says/)
})

test("which verdicts each setting lets through", () => {
  assert.equal(O.shows("strict", "usa"), true); assert.equal(O.shows("strict", "qualified"), false)
  assert.equal(O.shows("lenient", "qualified"), true); assert.equal(O.shows("lenient", "mixed"), false)
  assert.equal(O.shows("strict", "unstated"), false); assert.equal(O.shows("all", "foreign"), true)
})

test("which titles get checked first", () => {
  assert.equal(O.claims("Lodge Cast Iron Skillet, Made in USA"), true)
  assert.equal(O.claims("Flashlight, Assembled in USA"), true)
  assert.equal(O.claims("iPhone Charger Fast Charging 2Pack"), false)
  assert.equal(O.claims("Socks, Made in the USA or Imported"), false)
})
