// What the reader makes of real listing text. Run: node --test tests/origin.test.js
const test = require("node:test")
const assert = require("node:assert/strict")
const O = require("../extension/origin.js")

const US = O.judgeFor("US", "US") // a shopper on amazon.com who wants made in USA
const first = (text, field = "bullet") => US.see(O.read(text, field)[0])
const says = text => O.read(text, "bullet").map(f => f.say + " " + f.at).join(", ")
const tiers = (text, field = "title") => O.read(text, field).map(f => US.see(f).tier)
const verdict = (texts, rows = [], seller) => US.judgeProduct({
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
    assert.deepEqual(tiers(s), ["made"], s)
})

test("lowercase us is a pronoun, not a country", () => {
  assert.deepEqual(tiers("made by us in our shop"), [])
  assert.deepEqual(tiers("contact us for sizes"), [])
})

test("a US state or city counts, and says so", () => {
  const f = first("Lodge skillet, Made in Tennessee")
  assert.equal(f.tier, "made"); assert.equal(f.place, "tennessee")
  assert.deepEqual(tiers("Handmade in Brooklyn"), ["made"])
  assert.deepEqual(tiers("Made in New Mexico"), ["made"])
  assert.deepEqual(tiers("Made in Indiana"), ["made"])
})

test("Georgia alone is not taken for the state", () => {
  assert.deepEqual(tiers("Made in Georgia Leather Cast Iron Handle Holder"), ["hedge"])
  assert.deepEqual(tiers("Made in Georgia, USA"), ["made"])
})

test("a claim that takes something back is qualified", () => {
  for (const s of ["Made in the USA of imported and domestic material.", "Made in USA with global materials",
    "Made in the USA with US and imported parts", "Made in USA from domestic and imported components",
    "Made in the USA from globally sourced ingredients", "Made in USA with imported fabric",
    "Partially made in USA", "Built in the USA with foreign and domestic components"])
    assert.deepEqual(tiers(s), ["part"], s)
  assert.deepEqual(tiers("Made in USA with premium materials"), ["made"])
  assert.deepEqual(tiers("Made in USA from 100% American steel"), ["made"])
  assert.deepEqual(tiers("SAMSOX Merino Wool Boot Socks, Made in USA, Heavyweight with Full Cushion, Tactical Socks for Hunting (Bozeman)"), ["made"])
})

test("one step of the work is its own, lesser claim", () => {
  for (const s of ["Assembled in USA", "Sewn in the USA", "Printed in the USA", "Designed and assembled in USA",
    "Packaged in the USA", "Roasted in USA", "Bottled in the USA", "Knit in Vermont", "Hand poured in the USA"])
    assert.deepEqual(tiers(s), ["step"], s)
  assert.deepEqual(tiers("Assembled in the USA with global components"), ["part"])
  // alone it is "USA in part"; beside a plain "made in USA" it takes nothing back
  assert.equal(verdict(["Assembled in USA"]), "part")
  assert.equal(verdict(["Printed in the USA on an imported shirt"]), "part")
  // People Socks, B009CCRK8C: six plain claims and "knitted in USA"
  assert.equal(verdict([{field: "title", text: "PEOPLE SOCKS Men's Women's Merino wool crew socks 4 pairs 71% premium with Arch support Made in USA"},
    "Made In USA: Alabama with the highest grade 23.5 Micron yarn",
    {field: "description", text: "Made from quality Australian Merino Wool and knitted in USA. Each pair is cushioned throughout"}],
    [{key: "Import Designation", value: "Made in USA"}, {key: "Origin", value: "Made in USA"}]), "made")
})

test("a search result judged by its title alone says so", () => {
  const t = US.judgeTitle("Lodge Cast Iron Skillet, Made in USA")
  assert.equal(t.verdict, "made"); assert.equal(t.label, "Title says made in USA"); assert.equal(t.titleOnly, true)
  assert.equal(US.judgeTitle("Flashlight, Assembled in USA").label, "Title says USA in part")
  assert.equal(US.judgeTitle("iPhone Charger Fast Charging 2Pack").label, "Not checked yet")
  assert.equal(US.judgeTitle("Alpaca Socks, Made in Peru").label, "Made in Peru")
  assert.equal(US.judgeTitle("Socks, Made in the USA or Imported").verdict, "unstated")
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
  assert.equal(first("Made in China").at, "CN")
  assert.equal(first("Made in PRC").at, "CN")
  assert.equal(first("Made in P.R.C.").at, "CN")
  assert.equal(first("Manufactured in Vietnam").at, "VN")
  assert.equal(first("Product of Brazil").at, "BR")
  assert.equal(first("Imported from Italy").at, "IT")
  assert.equal(first("Assembled in Mexico").tier, "foreign")
  assert.deepEqual(tiers("Imported"), ["foreign"])
  assert.deepEqual(tiers("100% cotton. Imported. Machine wash"), ["foreign"])
  assert.deepEqual(tiers("Imported Italian leather wallet"), [])
  assert.deepEqual(tiers("Designed in USA, made in China"), ["foreign", "weasel"])
  assert.deepEqual(tiers("Made in Indiana"), ["made"])
})

test("\"American-made\" hung on a feeling is not a claim about the item", () => {
  // Bell+Howell TacLight, B0H73G9CKR, read 2026-12-20: the listing's only origin words
  assert.deepEqual(tiers("WHY CHOOSE EMSON - AMERICAN-MADE TRUST SINCE 1946 - Emson has designed and engineered"), ["weasel"])
  assert.deepEqual(tiers("American Made quality you can trust"), ["weasel"])
  assert.deepEqual(tiers("USA-made craftsmanship"), ["weasel"])
  assert.deepEqual(tiers("American-made skillet"), ["made"])
  assert.deepEqual(tiers("that can only come from an American Made product"), ["made"])
})

test("a country named for what the item is not", () => {
  assert.deepEqual(tiers("Unlike cheap imports made in China, ours lasts"), ["weasel"])
  assert.deepEqual(tiers("Not made in China"), ["weasel"])
  assert.deepEqual(tiers("This is not made in USA"), ["not"])
  assert.deepEqual(tiers("Not just made in USA, but made to last"), ["made"])
})

test("words of other languages do not deny an English claim", () => {
  for (const s of ["Durable, plus made in the USA", "Non-GMO Made in USA", "Non Toxic Made in USA", "BPA free non slip made in USA"]) assert.deepEqual(tiers(s), ["made"], s)
  assert.equal(says("Fine bone china mug, made in England"), "made GB")
  assert.equal(says("Made from fine bone china in Stoke-on-Trent, England"), "made GB")
  assert.deepEqual(tiers("Made in US 2 Pack"), ["made"])
})

test("what follows the country does not undo it", () => {
  for (const s of ["Made in USA Standard Size Pillow Case", "American Flag 3x5 Made in USA Flags", "Work Boots Made in USA Size 10", "Made in USA Market Umbrella", "Made in USA Plug"]) assert.deepEqual(tiers(s), ["made"], s)
  assert.deepEqual(tiers("Flag Pole Assembled in USA Flag Included"), ["step"])
  for (const s of ["Made of cotton in UK sizes", "Hergestellt in EU Gr\u00f6\u00dfen", "Made with an adapter in EU plug style"]) assert.equal(says(s), "", s)
})

test("made in a US facility", () => {
  assert.deepEqual(tiers("Manufactured in a GMP certified facility in the USA"), ["made"])
  assert.deepEqual(tiers("Made in our USA facility"), ["made"])
  assert.deepEqual(tiers("Made in an FDA registered facility in the USA with globally sourced ingredients"), ["part"])
})

test("imported from where", () => {
  const label = (rows, seller) => US.judgeProduct({texts: [], rows}, seller).label
  const imported = [{key: "Import Designation", value: "Imported"}]
  assert.equal(label(imported), "Imported, country not named")
  assert.equal(label(imported, {shown: "x", country: "CN"}), "Imported, seller in China")
  assert.equal(label(imported, {shown: "x", country: "HK"}), "Imported, seller in Hong Kong")
  assert.equal(label(imported, {shown: "x", country: "US"}), "Imported, country not named")
  assert.equal(label(imported.concat({key: "Country of Origin", value: "Vietnam"}), {shown: "x", country: "CN"}), "Made in Vietnam")
  assert.equal(label([], {shown: "x", country: "CN"}), "Likely imported, seller in China")
  assert.equal(US.judgeProduct({texts: [{field: "bullet", text: "Made overseas"}, {field: "bullet", text: "Manufactured in overseas"}], rows: []}).label, "Made abroad, country not named")
  assert.equal(US.judgeProduct({texts: [{field: "bullet", text: "Not made in USA"}], rows: []}).label, "Not made in USA")
  // a listing read earlier, once its seller is known
  const before = US.judgeProduct({texts: [], rows: imported}), seller = {say: "info", field: "seller", quote: "cozyy", note: "registered address not read yet"}
  assert.equal(before.named, false)
  const after = US.withSeller(before.findings.concat(seller), {name: "Yiwu Cozyy", country: "CN"})
  assert.equal(after.label, "Imported, seller in China"); assert.equal(after.findings.filter(f => f.field == "seller").length, 1)
})

test("labelled rows", () => {
  const row = (k, v) => O.readRow(k, v).map(f => US.see(f).tier)
  assert.deepEqual(row("Import Designation", "Made in the USA"), ["made"])
  assert.deepEqual(row("Import Designation", "Made in USA"), ["made"])
  assert.deepEqual(row("Import Designation", "Made in the USA or Imported"), ["hedge"])
  assert.deepEqual(row("Import Designation", "Made in the USA of imported and domestic material."), ["part"])
  assert.deepEqual(row("Import Designation", "Imported"), ["foreign"])
  assert.deepEqual(row("Origin", "Made in the USA"), ["made"])
  assert.deepEqual(row("Origin", "Imported"), ["foreign"])
  assert.deepEqual(row("Country of Origin", "USA"), ["made"])
  assert.deepEqual(row("Country of Origin \u200f : \u200e", "United States"), ["made"])
  assert.deepEqual(row("Country as Labeled", "United States"), ["made"])
  assert.equal(O.readRow("Country as Labeled", "Brazil")[0].at, "BR")
  assert.equal(O.readRow("Country of Origin", "China")[0].at, "CN")
  assert.deepEqual(row("Region of Origin", "North America"), [])
  assert.deepEqual(row("Manufacturer", "Shenzhen Aobaisen Electronic Technology Co.,Ltd."), ["hint"])
  assert.deepEqual(row("Manufacturer", "GUUSMART / Shenzhen Yijiapin Trading Co., Ltd."), ["hint"])
  assert.deepEqual(row("Manufacturer", "Lodge Manufacturing Company"), [])
  assert.deepEqual(row("Manufacturer", "Stanley Black & Decker"), [])
  assert.deepEqual(row("Manufacturer", "China Glaze"), [])
  assert.deepEqual(row("Item Highlight", "Non-Toxic & Naturally Non-Stick Cast Iron Pan, Compatible with Oven, Stove, Grill & Campfire, Made in USA"), ["made"])
  assert.deepEqual(row("Material", "Cast Iron"), [])
})

test("the seller's registered address", () => {
  assert.equal(US.see(O.readSeller({shown: "exsing", name: "shenzhenshiyixingguojimaoyiyouxiangongsi", country: "CN"})[0]).tier, "hint")
  assert.equal(US.see(O.readSeller({shown: "SAMSOX", name: "Samsox LLC", country: "US"})[0]).tier, "info")
  assert.equal(US.see(O.readSeller({amazon: true})[0]).tier, "info")
  assert.deepEqual(O.readSeller(null), [])
})

test("verdicts on whole listings (text taken from real Amazon pages, December 2026)", () => {
  // Lodge 10.25 inch skillet, B00006JSUA: no origin row at all, the claim is in the bullets.
  assert.equal(verdict([{field: "title", text: "Lodge Pre-Seasoned Cast Iron Skillet, PFAS-Free, 10.25 Inches"},
    "About Lodge Cast Iron: Made in the USA, Lodge cookware is versatile and as easy to clean as it is to cook with"],
    [{key: "Manufacturer", value: "Lodge Manufacturing Company"}], {amazon: true}), "made")
  // SAMSOX boot socks, B0BS6NVJ4H
  assert.equal(verdict([{field: "title", text: "SAMSOX Merino Wool Boot Socks, Made in USA, Heavyweight with Full Cushion"}],
    [{key: "Origin", value: "Made in the USA"}, {key: "Import Designation", value: "Made in the USA"}],
    {shown: "SAMSOX", country: "US"}), "made")
  // SAMSOX 2-pack, B0CMTPDC4N: the title says USA, the designation takes some of it back.
  assert.equal(verdict([{field: "title", text: "SAMSOX 2-Pack Merino Wool Hiking Sock, Made in USA, Black/Grey L"}],
    [{key: "Import Designation", value: "Made in the USA of imported and domestic material."}]), "part")
  // Alvada wool socks, B07F3FFTMK
  assert.equal(verdict([{field: "title", text: "Alvada Merino Wool Hiking Socks Thermal Warm Crew Winter"}],
    [{key: "Import Designation", value: "Made in the USA or Imported"}]), "unstated")
  // Kids' camera, B0BWDWNH5G: says nothing, but the maker and the seller are in Shenzhen.
  const camera = US.judgeProduct({texts: [{field: "title", text: "ESOXOFFORE Instant Print Camera for Kids"}],
    rows: [{key: "Manufacturer", value: "Shenzhen Aobaisen Electronic Technology Co.,Ltd."}]})
  assert.equal(camera.verdict, "foreign"); assert.equal(camera.sure, false); assert.equal(camera.label, "Likely imported, maker in China")
  // Honey
  assert.equal(verdict([], [{key: "Country as Labeled", value: "United States"}, {key: "Region of Origin", value: "North America"}]), "made")
  const honey = US.judgeProduct({texts: [], rows: [{key: "Country as Labeled", value: "Brazil"}]})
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
  const p = US.judgeProduct({texts: [{field: "title", text: "Widget, Made in USA"}], rows: [],
    reviews: ["Box says Made in China. Returned.", "Love it", "So glad this is not made in China"]})
  assert.equal(p.verdict, "made")
  const flag = p.findings.find(f => f.field == "reviews")
  assert.ok(flag && flag.flag); assert.match(flag.note, /^1 shown review says/)
})

test("which verdicts each setting lets through", () => {
  assert.equal(O.shows("strict", "made"), true); assert.equal(O.shows("strict", "part"), false)
  assert.equal(O.shows("lenient", "part"), true); assert.equal(O.shows("lenient", "mixed"), false)
  assert.equal(O.shows("strict", "unstated"), false); assert.equal(O.shows("all", "foreign"), true)
})

test("which titles get checked first", () => {
  assert.equal(US.claims("Lodge Cast Iron Skillet, Made in USA"), true)
  assert.equal(US.claims("Flashlight, Assembled in USA"), true)
  assert.equal(US.claims("iPhone Charger Fast Charging 2Pack"), false)
  assert.equal(US.claims("Socks, Made in the USA or Imported"), false)
})

// ---- Europe. Most lines are listings' own words, from Amazon's stores there. ----
const reads = lines => { for (const [text, want] of Object.entries(lines)) assert.equal(says(text), want, text) }

test("German", () => reads({
  "Hergestellt in der Türkei": "made TR",
  "In Deutschland von Hand gefertigt": "made DE",
  "Gefertigt in unserer eigenen Manufaktur in Solingen": "made DE",
  "Produkt der USA": "made US",
  "Deutsche Herstellung": "made DE",
  "Hergestellt in den USA mit inländischen und importierten Zutaten.": "part US",
  "In Deutschland aus fremden Teilen gefertigt": "part DE",
  "Erzeugnis aus Griechenland. Abgepackt in Spanien": "made GR, step ES",
  "Aus Italien importiert": "from IT",
  "Diese Artikel werden nicht in Indien hergestellt": "not IN",
  "Entwickelt in Deutschland, hergestellt in China": "made CN, soft DE",
  "Amerikanische Marke": "soft US",
  "Wiederaufbereitet im Vereinigten Königreich": "soft GB",
  "Versand aus Deutschland": "soft DE",
  "Anleitung in Deutsch gedruckt": "",
}))

test("French", () => reads({
  "Fabriqué aux États-Unis": "made US",
  "Fabriqué à Lyon": "made FR",
  "Cousu à la main à Izmir, Turquie": "step TR",
  "Pays d'origine : Portugal.": "made PT",
  "Acier de fabrication américaine": "made US",
  "Fabriqué en France à partir d'un acier importé": "part FR",
  "Conçu en Suisse- Produit dans l'Union Européenne": "made EU, soft CH",
  "ne sont PAS fabriqués en France. Ils sont fabriqués en Chine": "made CN, not FR",
  "Ces modèles ne sont plus fabriqués en France": "not FR",
  "Marque française": "soft FR",
  "Origine France Garantie": "made FR",
  "Produit français": "made FR",
  "Pull en jersey chiné, cuir suède": "", // a yarn and a leather, not China and Sweden
  "Texte français non garanti": "",
}))

test("Italian", () => reads({
  "Prodotto della Grecia. Confezionato in Spagna": "made GR, step ES",
  "Fatto a mano a Firenze": "made IT",
  "Progettato e costruito a Vienna, Austria": "made AT",
  "Importato dalla Cina": "from CN",
  "Design italiano, garanzia italiana": "soft IT, soft IT",
  "Non prodotto in Cina": "not CN",
  "non sono fabbricati in Cina": "not CN",
  "Piatti usa e getta": "",
  "Un design che usa materiali leggeri": "",
  "Manuale del prodotto italiano": "soft IT",
}))

test("Spanish", () => reads({
  "Hecho a mano en la India": "made IN",
  "Cuchillas fabricadas en los EEUU. Mango fabricado en China": "made US, made CN",
  "Fabricado en Estados Unidos con componentes de Estados Unidos y extranjeros": "part US",
  "Fabricado en los Estados Unidos e importado": "hedge US",
  "Producto genuino de la India": "made IN",
  "Café cultivado en América Central": "made LATAM",
  "Cinta adhesiva resistente": "",
}))

test("Dutch, Swedish and Polish", () => reads({
  "Gemaakt in Duitsland": "made DE",
  "Messen gemaakt in de VS": "made US",
  "werd dit wasgoed uitsluitend in Turkije vervaardigd": "made TR",
  "Uit Japan geïmporteerde thee": "from JP",
  "Tillverkad i Italien av kvalificerade hantverkare": "made IT",
  "Ursprungsland: Kina": "made CN",
  "Svensktillverkad": "made SE",
  "Svensk design": "soft SE",
  "Wyprodukowano w Niemczech": "made DE",
  "wyprodukowana we Włoszech": "made IT",
  "Kraj pochodzenia - Chiny": "made CN",
  "Polski produkt": "made PL",
}))

test("Turkish, with the country's name in front and its ending on it", () => reads({
  "İsviçre'de üretilmiştir": "made CH",
  "Almanyada üretilmiştir": "made DE",
  "ABD Malı": "made US",
  "Çin ürünü değildir": "not CN",
  "Japonya'dan ithal": "from JP",
  "Menşe Ülke: Türkiye": "made TR",
  "USDA Organic certified": "", // not "US'da"
}))

test("a size, a plug or a unit is no country", () => reads({
  "Cousu en cuir, EU 42": "",
  "Femmes en cuir tissé à dos ouvert, marron, US 10.5": "",
  "Made in Portugal, UK 9": "made PT",
  "Imprimé en français, prise UK": "",
  "128 GB": "",
}))

test("labelled rows, as each store calls them", () => {
  for (const [key, value, at] of [["Herkunftsland", "Türkei", "TR"], ["Herstellungsland", "Deutschland", "DE"], ["Pays d'origine", "Chine", "CN"],
    ["Pays de production", "FR", "FR"], ["Paese di produzione", "Italia", "IT"], ["País de origen", "España", "ES"], ["País de producción", "Reino Unido", "GB"],
    ["Land van herkomst", "Nederland", "NL"], ["Ursprungsland", "Sverige", "SE"], ["Kraj pochodzenia", "Polska", "PL"], ["Menşe Ülke", "Çin", "CN"]]) {
    const [f] = O.readRow(key, value)
    assert.equal(f && f.say + " " + f.at, "made " + at, key + ": " + value)
  }
  assert.equal(O.readRow("Import-Angabe", "Imported")[0].say, "imported")
})

test("the same words for a shopper who wants another country", () => {
  const DE = O.judgeFor("DE", "DE"), AT = O.judgeFor("AT", "DE"), EU = O.judgeFor("EU", "DE"), EUROPE = O.judgeFor("EUROPE", "GB")
  const label = (J, text, seller) => { const j = J.judgeProduct({texts: [{field: "bullet", text}], rows: []}, seller); return j.verdict + ": " + j.label }
  const table = {
    "Hergestellt in Deutschland": ["made: Says made in Germany", "foreign: Made in Germany", "made: Says made in Germany", "made: Says made in Germany"],
    "Made in Austria": ["foreign: Made in Austria", "made: Says made in Austria", "made: Says made in Austria", "made: Says made in Austria"],
    "Montiert in Deutschland": ["part: Germany in part", "foreign: Germany in part", "part: Germany in part", "part: Germany in part"],
    "Hergestellt in der EU": ["unstated: Made in the EU, country not named", "unstated: Made in the EU, country not named", "made: Says made in the EU", "made: Says made in the EU"],
    "Made in Europe": ["unstated: Made in Europe, country not named", "unstated: Made in Europe, country not named", "unstated: Made in Europe, country not named", "made: Says made in Europe"],
    "Made in UK": ["foreign: Made in the UK", "foreign: Made in the UK", "foreign: Made in the UK", "made: Says made in the UK"],
    "Hergestellt in China": ["foreign: Made in China", "foreign: Made in China", "foreign: Made in China", "foreign: Made in China"],
    "Made in Germany and Poland": ["mixed: Says Germany, but\u2026", "foreign: Made in Germany", "made: Says made in Germany", "made: Says made in Germany"],
    "Nicht in Deutschland hergestellt": ["foreign: Not made in Germany", "unstated: Origin not stated", "foreign: Not made in the EU", "foreign: Not made in Europe"],
  }
  for (const [text, want] of Object.entries(table)) assert.deepEqual([DE, AT, EU, EUROPE].map(J => label(J, text)), want, text)
  // "Imported" is a word of US listings, copied onto the European page: from there it says nothing
  assert.equal(label(DE, "Imported"), "unstated: Origin not stated"); assert.equal(label(US, "Imported"), "foreign: Imported, country not named")
})

test("where a seller may sit without speaking against the claim", () => {
  const verdictFor = (want, home, country) => O.judgeFor(want, home).judgeProduct({texts: [{field: "bullet", text: O.made(want)}], rows: []}, {shown: "x", country}).verdict
  assert.equal(verdictFor("DE", "DE", "DE"), "made")
  assert.equal(verdictFor("DE", "DE", "PL"), "made") // elsewhere in Europe
  assert.equal(verdictFor("DE", "DE", "CN"), "mixed")
  assert.equal(verdictFor("KR", "DE", "KR"), "made")
  assert.equal(verdictFor("KR", "DE", "FR"), "made") // an importer at the store's home
  assert.equal(verdictFor("KR", "DE", "CN"), "mixed")
  assert.equal(verdictFor("US", "US", "DE"), "mixed")
  assert.equal(verdictFor("JP", "US", "US"), "made")
})

test("a maker's name in Asia speaks against Germany, not against Korea", () => {
  const j = (want, value) => O.judgeFor(want, "DE").judgeProduct({texts: [], rows: [{key: "Hersteller", value}]}).verdict
  assert.equal(j("DE", "Shenzhen Example Co., Ltd."), "foreign"); assert.equal(j("KR", "Hankook Example Co., Ltd."), "unstated")
  assert.equal(j("GB", "Smith & Sons Co. Ltd"), "unstated") // how the British write it
})

test("the countries to pick from", () => {
  const L = require("../extension/lands.js"), all = L.europe.concat(L.elsewhere)
  assert.equal(new Set(all.map(l => l[0])).size, all.length)
  for (const [code, name] of all.filter(l => l[0] != "GE")) { // of Georgia the reader asks: the state, or the country?
    assert.match(name, /^[A-Z]\S/, code)
    assert.equal(says("Made in " + name), "made " + code, name) // each is read back as itself
  }
})
