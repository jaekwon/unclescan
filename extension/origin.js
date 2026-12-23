// origin.js: reads what a listing SAYS about where the thing is made.
// Text in, findings out. No page, no network. The extension and the tests share it.
//
// It cannot prove where a thing was made. It sorts what the seller wrote into:
//   usa        "Made in USA" with nothing taken back (the FTC's "all or virtually all" claim)
//   qualified  made here, with something taken back: "with imported materials", "partially"
//   step       one step of the work named: "assembled in USA", "sewn in USA", "printed in USA"
//   hedge      "Made in the USA or Imported": the seller did not say
//   weasel     sounds American, says nothing about where it is made ("Designed in California")
//   foreign    says imported, or names another country
//   hint       the maker or the seller sits abroad (no statement about the item itself)
//   notusa     says outright it is not made here
;(function (root, factory) {
  const api = factory()
  if (typeof module == "object" && module.exports) module.exports = api
  else root.UncleScanOrigin = api
})(typeof globalThis != "undefined" ? globalThis : this, function () {
  "use strict"

  const STATES = ["alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut", "delaware",
    "florida", "georgia", "hawaii", "idaho", "illinois", "indiana", "iowa", "kansas", "kentucky", "louisiana",
    "maine", "maryland", "massachusetts", "michigan", "minnesota", "mississippi", "missouri", "montana",
    "nebraska", "nevada", "new hampshire", "new jersey", "new mexico", "new york", "north carolina",
    "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania", "rhode island", "south carolina",
    "south dakota", "tennessee", "texas", "utah", "vermont", "virginia", "washington", "west virginia",
    "wisconsin", "wyoming"]

  const CITIES = ["los angeles", "new york city", "nyc", "brooklyn", "chicago", "detroit", "san francisco",
    "seattle", "portland", "austin", "denver", "philadelphia", "pittsburgh", "cleveland", "milwaukee",
    "minneapolis", "st\\.? louis", "nashville", "boston", "dallas", "houston", "atlanta", "san diego",
    "phoenix", "salt lake city", "kansas city", "cincinnati", "new england"]

  // [how it is written, how it is shown]
  const COUNTRIES = [
    ["(?:mainland\\s+)?china|p\\.?\\s?r\\.?\\s?c\\b\\.?|people'?s\\s+republic\\s+of\\s+china", "China"],
    ["hong\\s+kong", "Hong Kong"], ["taiwan", "Taiwan"], ["viet\\s?nam", "Vietnam"], ["india", "India"],
    ["mexico", "Mexico"], ["canada", "Canada"], ["japan", "Japan"],
    ["(?:south\\s+)?korea|republic\\s+of\\s+korea", "South Korea"], ["germany", "Germany"], ["italy", "Italy"],
    ["france", "France"],
    ["united\\s+kingdom|u\\.?k\\b\\.?|england|great\\s+britain|britain|scotland|wales", "United Kingdom"],
    ["ireland", "Ireland"], ["spain", "Spain"], ["portugal", "Portugal"],
    ["(?:the\\s+)?netherlands|holland", "Netherlands"], ["belgium", "Belgium"], ["switzerland", "Switzerland"],
    ["austria", "Austria"], ["sweden", "Sweden"], ["denmark", "Denmark"], ["norway", "Norway"],
    ["finland", "Finland"], ["poland", "Poland"], ["czech\\s+republic|czechia", "Czechia"],
    ["slovakia", "Slovakia"], ["hungary", "Hungary"], ["romania", "Romania"], ["bulgaria", "Bulgaria"],
    ["greece", "Greece"], ["turkey|t[uü]rkiye", "Turkey"], ["israel", "Israel"], ["egypt", "Egypt"],
    ["morocco", "Morocco"], ["tunisia", "Tunisia"], ["south\\s+africa", "South Africa"], ["kenya", "Kenya"],
    ["ethiopia", "Ethiopia"], ["madagascar", "Madagascar"], ["mauritius", "Mauritius"],
    ["pakistan", "Pakistan"], ["bangladesh", "Bangladesh"], ["sri\\s+lanka", "Sri Lanka"], ["nepal", "Nepal"],
    ["thailand", "Thailand"], ["cambodia", "Cambodia"], ["laos", "Laos"], ["myanmar|burma", "Myanmar"],
    ["malaysia", "Malaysia"], ["singapore", "Singapore"], ["indonesia", "Indonesia"],
    ["(?:the\\s+)?philippines", "Philippines"], ["australia", "Australia"], ["new\\s+zealand", "New Zealand"],
    ["brazil", "Brazil"], ["argentina", "Argentina"], ["chile", "Chile"], ["peru", "Peru"],
    ["colombia", "Colombia"], ["ecuador", "Ecuador"], ["uruguay", "Uruguay"], ["guatemala", "Guatemala"],
    ["honduras", "Honduras"], ["el\\s+salvador", "El Salvador"], ["nicaragua", "Nicaragua"],
    ["costa\\s+rica", "Costa Rica"], ["dominican\\s+republic", "Dominican Republic"], ["haiti", "Haiti"],
    ["saudi\\s+arabia", "Saudi Arabia"], ["united\\s+arab\\s+emirates|u\\.?a\\.?e\\b\\.?", "UAE"],
    ["jordan", "Jordan"], ["ukraine", "Ukraine"], ["russia", "Russia"], ["lithuania", "Lithuania"],
    ["latvia", "Latvia"], ["estonia", "Estonia"], ["slovenia", "Slovenia"], ["croatia", "Croatia"],
    ["serbia", "Serbia"],
    ["europe|the\\s+e\\.?u\\b\\.?|e\\.?u\\b\\.?", "Europe"], ["asia", "Asia"], ["africa", "Africa"],
    ["southamerica|latinamerica|centralamerica", "Latin America"], ["overseas|abroad", "abroad"],
  ]

  // Where Chinese makers and trading firms write that they are. A maker's name, not a statement.
  const CN_PLACES = "shenzhen|guangzhou|dongguan|yiwu|ningbo|xiamen|hangzhou|foshan|zhongshan|quanzhou|jinhua|" +
    "wenzhou|shantou|huizhou|suzhou|qingdao|fuzhou|putian|taizhou|zhuhai|jiangmen|yangjiang|yongkang|cixi|" +
    "shaoxing|changzhou|wuxi|nantong|hefei|nanjing|wuhan|chengdu|shanghai|beijing|tianjin|chongqing|" +
    "zhejiang|guangdong|fujian|jiangsu|shandong|hebei|anhui|henan|hunan|hubei|sichuan|jiangxi|guangxi|" +
    "hong\\s?kong"

  const alt = list => list.join("|")
  const COUNTRY = alt(COUNTRIES.map(c => c[0]))
  const STATE = alt(STATES.map(s => s.replace(/ /g, "\\s+")))
  const CITY = alt(CITIES.map(s => s.replace(/ /g, "\\s+")))

  // "Northfield, Vermont, " before the place itself; never another country.
  const PLACE = `(?:(?!(?:${COUNTRY})\\b)[a-z][a-z .'-]{1,24},\\s*){0,2}`
  const WHERE = `(?<where>usa|${STATE}|${CITY})`
  const ADVERB = "(?:(?:right\\s+here|here|entirely|exclusively|proudly|only|locally|100%|by\\s+hand)\\s+){0,2}"
  const ALSO = "(?:\\s*(?:,|and|&|\\/)\\s*[a-z-]+){0,2}" // "manufactured and packaged in"

  // The FTC reads these as "made": made, manufactured, built, produced, created, crafted. Farm words too.
  const FULL = "made|manufactured|produced|built|crafted|created|hand[- ]?crafted|hand[- ]?made|fabricated|" +
    "grown|raised|harvested|caught"
  // One step of the work. True as far as it goes, and it does not go as far as "made".
  const STEP = "assembled|sewn|sewed|stitched|cut\\s*(?:and|&)\\s*sewn|knit(?:ted)?|woven|printed|" +
    "screen[- ]?printed|embroidered|decorated|engraved|packaged|packed|bottled|canned|roasted|blended|mixed|" +
    "finished|poured|hand[- ]?poured|filled|forged|machined|milled|cast|molded|moulded|welded"
  // Says where the company is, not where the item is made.
  const SOFT = "designed|engineered|developed|tested|inspected|formulated|invented|founded|based|headquartered|" +
    "established|conceived|imagined|quality[- ]checked|supported|serviced|distributed|researched|patented|" +
    "registered|trademarked|certified|located|operated|owned"
  const SITE = "facilit(?:y|ies)|factory|factories|plant|workshop|shop|mill|foundry|lab(?:oratory)?|kitchen"

  const re = (src, flags = "gi") => new RegExp(src, flags)
  const RX = {
    hedgeFirst: re(`\\bimported\\s*(?:and\\s*\\/\\s*or|or|and|\\/|&)\\s*(?:made\\s+in\\s+)?usa\\b`),
    foreign: re(`\\b(?:${FULL}|${STEP})${ALSO}\\s+${ADVERB}in:?\\s+(?:the\\s+)?(?<country>${COUNTRY})(?![a-z])` +
      `|\\b(?:product|produce)\\s+of\\s+(?:the\\s+)?(?<country2>${COUNTRY})(?![a-z])` +
      `|\\bimported\\s+from\\s+(?:the\\s+)?(?<country3>${COUNTRY})(?![a-z])` +
      `|\\b(?:country\\s+of\\s+)?origin\\s*[:\\-]\\s*(?<country4>${COUNTRY})(?![a-z])`),
    made: re(`\\b(?:${FULL})${ALSO}\\s+${ADVERB}in:?\\s+${PLACE}${WHERE}\\b`),
    site: re(`\\b(?:${FULL})${ALSO}\\s+in\\s+(?:an?|our|the)\\s+(?:[a-z0-9&\\/-]+[ ,]+){0,6}?(?:${SITE})\\s+` +
      `(?:located\\s+)?(?:in|within)\\s+${PLACE}${WHERE}\\b` +
      `|\\b(?:${FULL})${ALSO}\\s+in\\s+(?:an?|our|the)\\s+(?:usa|american)(?:[- ]based)?\\s+` +
      `(?:[a-z0-9&\\/-]+\\s+){0,5}?(?:${SITE})\\b`),
    adjective: re(`\\b(?:usa|american)[- ](?:made|built|manufactured|crafted|grown|raised|produced)\\b`),
    productOf: re(`\\b(?:product|produce)\\s+of\\s+usa\\b|\\b(?:country\\s+of\\s+)?origin\\s*[:\\-]\\s*usa\\b` +
      `|\\bberry(?:\\s+amendment)?[- ]compliant\\b`),
    step: re(`\\b(?:${STEP})${ALSO}\\s+${ADVERB}in:?\\s+${PLACE}${WHERE}\\b`),
    soft: re(`\\b(?:${SOFT})${ALSO}\\s+${ADVERB}in:?\\s+${PLACE}${WHERE}\\b`),
    softAdjective: re(`\\b(?:usa|american)[- ]?(?:based|owned|operated|company|companies|brands?|business|` +
      `sellers?|vendor|stock|warehouses?|shipping|shipped|support|customer\\s+service|team|designed|engineered|` +
      `tested|patent(?:ed)?|trademark|registered)\\b`),
    ships: re(`\\b(?:ships?|shipped|shipping|dispatch(?:ed|es)?|delivered|fulfilled|stocked|sold|sent)\\s+` +
      `(?:(?:fast|quickly|directly|free)\\s+)?(?:from|within|out\\s+of)\\s+(?:the\\s+|our\\s+|a\\s+)?usa\\b`),
    materials: re(`\\bmade\\s+(?:with|from|of|using)\\s+(?:(?:100%|genuine|real|premium|pure|quality|` +
      `high[- ]quality|the\\s+finest|fine|solid|thick)\\s+){0,2}(?:usa|american|domestic)\\b`),
    importedAlone: re(`(?:^|[.|•]\\s*)imported\\s*(?:[.|•]|$)`),
    // around a "made in USA"
    hedgeAfter: re(`^[\\s,]*(?:and\\s*\\/\\s*or|or|and|\\/|&)\\s*(?:is\\s+)?import(?:ed)?\\b`, "i"),
    qualifiedAfter: re(`^[\\s,*()\\-:]*(?:with|of|from|using|w\\/)\\s+(?:[a-z0-9%&,'\\/\\- ]{0,50}?\\s)?` +
      `(?:imported|import|global|globally|foreign|international|internationally|worldwide|overseas|non-?usa)\\b`, "i"),
    // "American-made trust since 1946" (seen on a real listing): the adjective hangs on a feeling, not on the item
    feeling: re(`^[\\s-]*(?:trust|quality|pride|tradition|values|heritage|standards?|spirit|brands?|company|companies|` +
      `ingenuity|innovation|design|engineering|service|support|reliability|excellence|toughness|strength|style|` +
      `look|feel|legacy|history|story|dream|know-?how|expertise|craftsmanship)\\b`, "i"),
    partlyBefore: re(`\\b(?:partially|partly|mostly|some\\s+(?:parts|components|pieces)(?:\\s+are)?)\\s*$`, "i"),
    negated: re(`\\b(?:not|isn't|is\\s+not|aren't|are\\s+not|wasn't|was\\s+not|never|no\\s+longer|non)[\\s-]+` +
      `(?!just\\b|only\\b|merely\\b)(?:[a-z]+\\s+){0,2}$`, "i"),
    // a foreign country named to say what this item is NOT
    comparing: re(`\\b(?:not|never|unlike|others?|competitors?|competition|instead\\s+of|vs\\.?|versus|` +
      `compared\\s+(?:to|with)|rather\\s+than|than|cheap|cheaper|knock-?offs?|imitations?|no\\s+longer|isn't|` +
      `aren't|don't|doesn't|won't|avoid|beware|tired\\s+of|replaces?)\\b[^.;!?|•]{0,45}$`, "i"),
    usaWord: re(`\\busa\\b`, "i"),
    cnPlace: re(`\\b(?:${CN_PLACES})\\b`, "i"),
    coLtd: re(`\\bco\\.?\\s?,?\\s?ltd\\b|\\bcompany\\s+limited\\b|youxiangongsi`, "i"),
    cjk: re(`[\\u3040-\\u30ff\\u3400-\\u9fff\\uac00-\\ud7af]`, ""),
    originKey: re(`^(?:country(?:\\/region)?\\s+of\\s+(?:origin|manufacture|assembly)|country\\s+as\\s+labeled|` +
      `country(?:\\/region)?\\s+produced\\s+in|import\\s+designation|origin|made\\s+in|manufactured\\s+in|` +
      `product\\s+of|place\\s+of\\s+origin)$`, "i"),
    makerKey: re(`^(?:manufacturer|importer|packer|manufacturer\\s+contact(?:\\s+information)?)$`, "i"),
  }

  // One spelling for the country, one kind of quote, one kind of space.
  function normalize(s) {
    return String(s == null ? "" : s)
      .replace(/[\u200b-\u200f\u00ad\ufeff\u2060]/g, "")
      .replace(/[\u2018\u2019\u02bc]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/\s*[\r\n]+\s*/g, " | ")
      .replace(/[\u00a0\u2000-\u200a\u202f\u3000\t ]+/g, " ")
      .replace(/\bu\.\s?s\.\s?a\b\.?/gi, "USA")
      .replace(/\bu\.\s?s\b\.?/gi, "USA")
      .replace(/\bUS\b/g, "USA") // capitals only: "us" is a pronoun
      .replace(/\b(?:the\s+)?united\s+states(?:\s+of\s+america)?\b/gi, "USA")
      .replace(/\b(north|south|latin|central)[\s-]+america\b/gi, "$1america")
      .replace(/\bamerica\b/gi, "USA")
      .replace(/\bthe\s+usa\b/gi, "USA")
      .replace(/\busa\b/gi, "USA")
      .trim()
  }

  const END = /[.;!?|•]/
  const countryName = written => {
    const w = String(written || "").toLowerCase()
    for (const [src, shown] of COUNTRIES) if (new RegExp(`^(?:${src})$`, "i").test(w)) return shown
    return written
  }

  // A few words either side, cut at word ends.
  function quote(t, a, b) {
    let s = Math.max(0, a - 36), e = Math.min(t.length, b + 56)
    if (s > 0) { const i = t.indexOf(" ", s); if (i > -1 && i < a) s = i + 1 }
    if (e < t.length) { const i = t.lastIndexOf(" ", e); if (i > b) e = i }
    return (s > 0 ? "…" : "") + t.slice(s, e).replace(/\s*\|\s*/g, " / ").trim() + (e < t.length ? "…" : "")
  }

  // Everything a piece of text says about origin. field names where the text sat ("title", "bullet", …).
  function read(text, field) {
    const t = normalize(text)
    const out = []
    if (!t) return out
    const taken = []
    const free = (a, b) => !taken.some(([x, y]) => a < y && b > x)
    const before = a => t.slice(Math.max(0, a - 70), a).split(END).pop()
    const after = b => t.slice(b, b + 120).split(END)[0]
    const put = (tier, a, b, more) => { taken.push([a, b]); out.push(Object.assign({tier, field, quote: quote(t, a, b)}, more)) }
    const each = (rx, fn) => { rx.lastIndex = 0; for (const m of t.matchAll(rx)) fn(m, m.index, m.index + m[0].length) }

    each(RX.hedgeFirst, (m, a, b) => put("hedge", a, b, {note: "\"or imported\": the seller did not say"}))

    each(RX.foreign, (m, a, b) => {
      if (!free(a, b)) return
      const g = m.groups, country = countryName(g.country || g.country2 || g.country3 || g.country4)
      if (RX.comparing.test(before(a))) put("weasel", a, b, {note: "says where it is NOT made"})
      else put("foreign", a, b, {country})
    })

    const usa = kind => (m, a, b) => {
      if (!free(a, b)) return
      const where = m.groups && m.groups.where ? m.groups.where.toLowerCase().replace(/\s+/g, " ") : "usa"
      if (where == "georgia" && !RX.usaWord.test(t))
        return put("hedge", a, b, {note: "Georgia the state, or Georgia the country?"})
      const pre = before(a), post = after(b)
      const place = where == "usa" ? null : where
      if (RX.negated.test(pre)) return put("notusa", a, b, {note: "says it is not"})
      const feeling = kind == "adjective" && RX.feeling.exec(post)
      if (feeling) return put("weasel", a, b + feeling[0].length, {note: "\"American-made\" praises a feeling here, not the item"})
      const hedge = RX.hedgeAfter.exec(post)
      if (hedge) return put("hedge", a, b + hedge[0].length, {note: "\"or imported\": the seller did not say"})
      const qualified = RX.qualifiedAfter.exec(post)
      if (qualified) return put("qualified", a, b + qualified[0].length, {note: "with imported parts or materials", place})
      if (RX.partlyBefore.test(pre)) return put("qualified", a, b, {note: "in part", place})
      if (kind == "step") return put("step", a, b, {note: "names one step of the work", place})
      put("usa", a, b, place ? {place, note: "names a US place"} : {})
    }
    each(RX.made, usa("made"))
    each(RX.site, usa("made"))
    each(RX.adjective, usa("adjective"))
    each(RX.productOf, usa("made"))
    each(RX.step, usa("step"))

    const soft = note => (m, a, b) => { if (free(a, b)) put("weasel", a, b, {note}) }
    each(RX.soft, soft("where the company is, not where the item is made"))
    each(RX.softAdjective, soft("about the company, not the item"))
    each(RX.ships, soft("where it ships from, not where it is made"))
    each(RX.materials, soft("names the materials, not where it is made"))

    each(RX.importedAlone, (m, a, b) => { if (free(a, b)) put("foreign", a, b, {country: null}) })
    return out
  }

  // A labelled row: "Import Designation" => "Made in the USA or Imported".
  function readRow(key, value) {
    const k = normalize(key).replace(/[\s:]+$/, ""), v = normalize(value)
    if (!k || !v) return []
    const field = k
    if (RX.originKey.test(k)) {
      const found = read(v, field)
      if (found.length) return found.map(f => Object.assign(f, {declared: true}))
      const bare = v.replace(/[.\s]+$/, "")
      if (/^usa$/i.test(bare)) return [{tier: "usa", field, quote: value.trim(), declared: true}]
      if (/^imported$/i.test(bare)) return [{tier: "foreign", field, quote: value.trim(), declared: true, country: null}]
      const said = read("made in " + bare, field)
      if (said.length) return said.map(f => Object.assign(f, {quote: value.trim(), declared: true}))
      return []
    }
    if (RX.makerKey.test(k)) {
      const abroad = RX.cnPlace.exec(v)
      if (abroad) return [{tier: "hint", field, quote: value.trim(), note: "the maker's name places it in China", country: /hong/i.test(abroad[0]) ? "Hong Kong" : "China"}]
      if (RX.cjk.test(v)) return [{tier: "hint", field, quote: value.trim(), note: "the maker's name is written in an Asian script"}]
      if (RX.coLtd.test(v)) return [{tier: "hint", field, quote: value.trim(), note: "\"Co., Ltd.\": rare for a US maker"}]
      return []
    }
    return read(v, field)
  }

  // "CN" => "China"; a country already written out stays as it is.
  const NAMES = new Intl.DisplayNames(["en"], {type: "region"})
  function land(code) {
    if (!/^[A-Z]{2}$/.test(code)) return code
    if (code == "HK") return "Hong Kong"
    try { return NAMES.of(code) } catch (err) { return code }
  }

  // What the seller's own Amazon page says of the business behind the listing.
  function readSeller(seller) {
    if (!seller) return []
    const who = [seller.shown, seller.name].filter(Boolean).filter((x, i, a) => a.indexOf(x) == i).join(" / ")
    if (seller.amazon) return [{tier: "info", field: "seller", quote: "Sold by Amazon itself", note: "no seller address to read"}]
    if (!seller.country) return who ? [{tier: "info", field: "seller", quote: who, note: "no business address shown"}] : []
    const cc = seller.country.toUpperCase()
    if (cc == "US") return [{tier: "info", field: "seller", quote: who, note: "business address in the US"}]
    return [{tier: "hint", field: "seller", quote: who, note: "business address in " + land(cc), country: cc}]
  }

  const VERDICTS = {
    usa: {label: "Says made in USA", mark: "\u{1F1FA}\u{1F1F8}"},
    qualified: {label: "USA in part", mark: "\u25D0"},
    mixed: {label: "Says USA, but\u2026", mark: "\u26A0"},
    foreign: {label: "Imported", mark: "\u2715"},
    unstated: {label: "Origin not stated", mark: "?"},
  }

  // One verdict from all the findings. A statement that takes something back ("with imported materials")
  // wins over a plain "made in USA"; a step named beside a plain claim ("made in USA ... knitted in USA")
  // takes nothing back. A contradiction is shown, not resolved.
  function judge(findings) {
    const of = tier => findings.filter(f => f.tier == tier)
    const usa = of("usa"), qualified = of("qualified"), step = of("step"), hedge = of("hedge"), weasel = of("weasel")
    const foreign = of("foreign"), hint = of("hint"), notusa = of("notusa")
    const part = qualified.concat(step)
    let verdict, why
    if ((usa.length || part.length) && (foreign.length || notusa.length)) {
      verdict = "mixed"; why = "it also says " + (foreign[0] ? describeForeign(foreign[0]) : "it is not made here")
    } else if (foreign.length || notusa.length) {
      verdict = "foreign"; why = foreign[0] ? describeForeign(foreign[0]) : "says it is not made in USA"
    } else if (usa.length && hint.length) {
      verdict = "mixed"; why = hint[0].field + ": " + hint[0].note
    } else if (usa.length && hedge.length) {
      verdict = "mixed"; why = "its origin field hedges: " + hedge[0].quote
    } else if (usa.length && qualified.length) {
      verdict = "qualified"; why = qualified[0].quote
    } else if (usa.length) {
      verdict = "usa"; why = usa[0].quote
    } else if (part.length && hint.length) {
      verdict = "mixed"; why = hint[0].field + ": " + hint[0].note
    } else if (part.length) {
      verdict = "qualified"; why = part[0].quote
    } else if (hint.length) {
      verdict = "foreign"; why = "likely: " + hint[0].field + ", " + hint[0].note
    } else {
      verdict = "unstated"
      why = hedge.length ? hedge[0].quote : weasel.length ? "only says: " + weasel[0].quote : "the listing does not say"
    }
    const sure = verdict != "foreign" || foreign.length > 0 || notusa.length > 0
    // From where: the country the listing names; else where its maker or its seller sits; else say that it names none.
    const named = foreign.find(f => f.country), near = hint.find(f => f.country)
    let label = VERDICTS[verdict].label
    if (verdict == "foreign") {
      const abroad = named && named.country == "abroad"
      label = named ? (abroad ? "Made abroad, country not named" : "Made in " + named.country)
        : (foreign.length ? "Imported" : notusa.length ? "Not made in USA" : "Likely imported") +
          (near ? (near.field == "seller" ? ", seller in " : ", maker in ") + land(near.country) : foreign.length ? ", country not named" : "")
    }
    return {verdict, label, mark: VERDICTS[verdict].mark, why, sure, named: !!named && named.country != "abroad"}
  }

  function describeForeign(f) { return f.country ? "made in " + f.country : "\"" + f.quote + "\"" }

  // A whole listing: {texts: [{field, text}], rows: [{key, value}], reviews: [text]} plus the seller, if looked up.
  function judgeProduct(product, seller) {
    const findings = []
    const seen = new Set()
    const keep = f => { const id = f.tier + "|" + f.field + "|" + f.quote; if (!seen.has(id)) { seen.add(id); findings.push(f) } }
    for (const t of product.texts || []) read(t.text, t.field).forEach(keep)
    for (const r of product.rows || []) readRow(r.key, r.value).forEach(keep)
    readSeller(seller).forEach(keep)
    // Buyers who write where their copy was made. Shown beside the verdict, never part of it.
    let said = 0, sample = null
    for (const text of product.reviews || []) {
      const f = read(text, "review").find(x => x.tier == "foreign" || x.tier == "notusa")
      if (f) { said++; sample = sample || f.quote }
    }
    if (said) keep({tier: "info", field: "reviews", quote: sample, note: said + " shown review" + (said > 1 ? "s say" : " says") + " it came from elsewhere", flag: true})
    findings.sort(byTier)
    return Object.assign(judge(findings), {findings: findings.slice(0, 14)})
  }
  const byTier = (a, b) => ORDER.indexOf(a.tier) - ORDER.indexOf(b.tier)
  const ORDER = ["usa", "qualified", "step", "foreign", "notusa", "hint", "hedge", "weasel", "info"]

  // A listing read earlier, judged again now that its seller's address is known.
  function withSeller(findings, seller) {
    const shown = (findings.find(f => f.field == "seller") || {}).quote
    const all = findings.filter(f => f.field != "seller").concat(readSeller(Object.assign({shown}, seller))).sort(byTier)
    return Object.assign(judge(all), {findings: all})
  }

  // A search result that has not been opened: only its title to go on. Says so in its label.
  const TITLE_LABELS = {usa: "Title says made in USA", qualified: "Title says USA in part",
    mixed: "Title contradicts itself", unstated: "Not checked yet"}
  function judgeTitle(title) {
    const findings = read(title, "title")
    const j = judge(findings)
    if (TITLE_LABELS[j.verdict]) j.label = TITLE_LABELS[j.verdict]
    if (j.verdict == "unstated" && !findings.length) j.why = "its title does not say where it is made"
    return Object.assign(j, {findings, titleOnly: true})
  }

  // Would a title alone be worth checking first?
  function claims(title) { return read(title, "title").some(f => f.tier == "usa" || f.tier == "qualified" || f.tier == "step") }

  function shows(mode, verdict) {
    if (mode == "all") return true
    if (mode == "lenient") return verdict == "usa" || verdict == "qualified"
    return verdict == "usa"
  }

  return {normalize, read, readRow, readSeller, judge, judgeProduct, judgeTitle, withSeller, land, claims, shows, VERDICTS}
})
