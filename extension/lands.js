// lands.js: countries, the way sellers write them. Finds every country named in a text, in the nine languages of
// Amazon's stores in America and Europe, and knows which of them make up the EU and Europe.
// Text in, places out. No page, no network. A country is its two-letter code; a wider area has a word (EUROPE).
;(function (root, factory) {
  const api = factory()
  if (typeof module == "object" && module.exports) module.exports = api
  else root.UncleScanLands = api
})(typeof globalThis != "undefined" ? globalThis : this, function () {
  "use strict"

  const LANGS = ["en", "de", "fr", "it", "es", "nl", "sv", "pl", "tr"]
  const EU = "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" ")
  const EUROPE = EU.concat("AL BA CH GB IS LI MD ME MK NO RS UA XK".split(" "))
  const ASIA = "AE AM AZ BD CN GE HK ID IL IN JO JP KH KR KZ LA LK MM MY NP PH PK SA SG TH TR TW UZ VN".split(" ")
  const AFRICA = "EG ET KE MA MG MU TN ZA".split(" ")
  const LATAM = "AR BO BR CL CO CR DO EC GT HN HT MX NI PE PY SV UY".split(" ")
  const ELSEWHERE = ASIA.concat(AFRICA, LATAM, "AU BY CA NZ RU US".split(" "))
  const AREAS = {EU, EUROPE, ASIA, AFRICA, LATAM, NORTHAM: ["CA", "MX", "US"]}

  // ---- as shown ----
  const SHOWN = {US: "USA", GB: "UK", AE: "UAE", HK: "Hong Kong", MM: "Myanmar", EU: "EU", EUROPE: "Europe", ASIA: "Asia",
    AFRICA: "Africa", LATAM: "Latin America", NORTHAM: "North America"}
  const ARTICLE = ["AE", "DO", "EU", "GB", "NL", "PH", "US"]
  const english = new Intl.DisplayNames(["en"], {type: "region"})
  function name(code) {
    if (SHOWN[code]) return SHOWN[code]
    try { return english.of(code) } catch (err) { return code }
  }
  const where = code => (ARTICLE.includes(code) ? "the " : "") + name(code) // "made in the UK"
  const flag = code => /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map(c => 0x1F1A5 + c.charCodeAt(0))) : "\u{1F30D}"

  // ---- as written ----
  // Lower case, without accents, hyphens inside words as spaces: letter for letter, so a place in the folded text
  // is the same place in the text itself.
  const plain = new Map([["\u0131", "i"], ["\u0130", "i"], ["\u0142", "l"], ["\u0141", "l"], ["\u00df", "s"], ["\u00f8", "o"], ["\u00d8", "o"], ["\u00e6", "a"], ["\u00c6", "a"], ["\u0153", "o"], ["\u0152", "o"]])
  function bare(c) {
    if (!plain.has(c)) { const b = c.normalize("NFD")[0].toLowerCase(); plain.set(c, b.length == 1 ? b : c) }
    return plain.get(c)
  }
  const fold = t => t.replace(/[^\x00-\x7f]/g, bare).replace(/(\S)-(?=\S)/g, "$1 ").toLowerCase()

  // What Intl.DisplayNames does not say: short forms, old names, parts of a country, and the endings Polish and German
  // put on a name after "in" and "from".
  const FORMS = {
    US: "usa|u.s.a.|u.s.a|u.s.|u.s|u. s. a.|u. s.|united states of america|america|amerika|am\u00e9rique|ameryce|ameryki|vereinigten staaten|vereinigten staaten von amerika|\u00e9tats-unis d'am\u00e9rique|stati uniti d'america|estados unidos de am\u00e9rica|ee.uu.|ee.uu|ee. uu.|ee. uu|ee uu|eeuu|e.e.u.u.|f\u00f6renta staterna|stanach zjednoczonych|stan\u00f3w zjednoczonych|amerika birle\u015fik devletleri|abd|de vs|de v.s.",
    GB: "uk|u.k.|u.k|gb|g.b.|great britain|britain|england|scotland|wales|northern ireland|vereinigten k\u00f6nigreich|gro\u00dfbritannien|grossbritannien|schottland|nordirland|grande-bretagne|angleterre|\u00e9cosse|pays de galles|irlande du nord|gran bretagna|inghilterra|scozia|galles|irlanda del nord|gran breta\u00f1a|inglaterra|escocia|gales|irlanda del norte|groot-brittanni\u00eb|engeland|schotland|noord-ierland|skottland|wielkiej brytanii|zjednoczonym kr\u00f3lestwie|zjednoczonego kr\u00f3lestwa|anglia|anglii|szkocji|ingiltere|isko\u00e7ya",
    DE: "west germany|western germany|w. germany|w.-germany|westdeutschland|bundesrepublik deutschland|brd|ddr|niemczech|niemiec",
    IE: "eire|\u00e9ire|republic of ireland|irlandii", FR: "francji", IT: "w\u0142oszech|w\u0142och", ES: "espana|hiszpanii",
    NL: "holland|niederlanden|hollande|olanda|holanda|holandii|holandia|niderlandach|hollanda", SE: "szwecji", BE: "belgii",
    PL: "polsce|polski", TR: "turkey|turkiye|turcji|tuerkei", AT: "oesterreich|austrii", CH: "szwajcarii", PT: "portugalii",
    CZ: "czech republic|tschechischen republik|r\u00e9publique tch\u00e8que|repubblica ceca|rep\u00fablica checa|tsjechische republiek|czechach|\u00e7ek cumhuriyeti",
    SK: "slovak republic|slowakischen republik|s\u0142owacji", HU: "w\u0119grzech|w\u0119gier", RO: "rumunii", BG: "bu\u0142garii", GR: "grecji",
    DK: "daenemark|danii", NO: "norwegii", FI: "finlandii", IS: "islandii", HR: "chorwacji", SI: "s\u0142owenii", RS: "serbii", BA: "bosnia|bosnien",
    EE: "estonii", LT: "litwie|litwy", LV: "\u0142otwie|\u0142otwy", LU: "luksemburgu", UA: "ukrainie|ukrainy", MT: "malcie", MK: "macedonia|mazedonien|mac\u00e9doine",
    CN: "p.r.c.|p.r.c|prc|p.r. china|p.r.china|pr china|people's republic of china|mainland china|volksrepublik china|vr china|v.r. china|r\u00e9publique populaire de chine|repubblica popolare cinese|rep\u00fablica popular china|chinach|chin|chrl",
    HK: "hong kong|hong-kong|hongkong|hongkongu", TW: "tajwanie|tajwanu", JP: "japonii", KR: "korea|republic of korea|corea|cor\u00e9e|korei|korei po\u0142udniowej|kore",
    IN: "indiach|indii", VN: "viet nam|wietnamie|wietnamu", TH: "tajlandii", MY: "malezji", ID: "indonezji", BD: "bangladeszu", PK: "pakistanie|pakistanu", IL: "izraelu", MM: "burma|myanmar",
    PH: "filipinach|filipin", MX: "m\u00e9jico|mejico|meksyku", BR: "brazylii", CA: "kanadzie|kanady", MA: "maroku|maroka", TN: "tunezji", EG: "egipcie|egiptu",
    ZA: "rpa", RU: "rosji", AU: "australii", NZ: "nowej zelandii", AE: "uae|u.a.e.|u.a.e|vae",
    EU: "eu|e.u.|e.u|ue|u.e.|u.e|europ\u00e4ischen union|unii europejskiej",
    EUROPE: "europe|europa|europie|europy|avrupa", ASIA: "asia|asien|asie|azi\u00eb|azja|azji|asya",
    AFRICA: "africa|afrika|afrique|afryce|afryki",
    LATAM: "latin america|south america|central america|lateinamerika|s\u00fcdamerika|am\u00e9rique latine|am\u00e9rique du sud|america latina|america del sud|sudamerica|am\u00e9rica del sur|latijns-amerika|zuid-amerika|latinamerika|sydamerika|" +
      "mittelamerika|zentralamerika|am\u00e9rique centrale|america centrale|sud america|am\u00e9rica central|midden-amerika|centralamerika|ameryki po\u0142udniowej|ameryce po\u0142udniowej|g\u00fcney amerika|orta amerika",
    NORTHAM: "north america|nordamerika|am\u00e9rique du nord|nord america|america del nord|am\u00e9rica del norte|norteam\u00e9rica|noord-amerika|ameryki p\u00f3\u0142nocnej|ameryce p\u00f3\u0142nocnej|kuzey amerika",
    ABROAD: "overseas|abroad",
  }

  // A state, a region or a town sellers name in place of the country. "?": the USA has one of that name too.
  const PLACES = {
    US: "alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|" +
      "maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|" +
      "north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|" +
      "wisconsin|wyoming|kalifornien|californie|los angeles|new york city|nyc|brooklyn|chicago|detroit|san francisco|seattle|portland|austin|denver|philadelphia|" +
      "pittsburgh|cleveland|milwaukee|minneapolis|st. louis|st louis|nashville|boston|dallas|houston|atlanta|san diego|phoenix|salt lake city|kansas city|" +
      "cincinnati|new england",
    DE: "bayern|bavaria|sachsen|th\u00fcringen|baden-w\u00fcrttemberg|nordrhein-westfalen|erzgebirge|schwarzwald|black forest|solingen|?berlin|?hamburg|m\u00fcnchen|munich|k\u00f6ln|cologne|stuttgart|n\u00fcrnberg|?dresden|leipzig",
    GB: "?london|sheffield|?birmingham|?manchester|yorkshire|cornwall|lancashire|staffordshire|stoke-on-trent|stoke on trent|cumbria|cotswolds",
    FR: "?paris|lyon|marseille|provence|bretagne|normandie|alsace|savoie|jura|auvergne|vosges|thiers|laguiole|limoges|grasse",
    IT: "toscana|tuscany|firenze|?florence|milano|murano|napoli|venezia|torino|sicilia|sardegna|puglia|veneto|lombardia|umbria",
    ES: "barcelona|?madrid|andaluc\u00eda|catalu\u00f1a|galicia|albacete|ubrique|asturias|pa\u00eds vasco", PT: "lisboa|?lisbon|porto|guimar\u00e3es",
    AT: "wien|?vienna|tirol|tyrol|steiermark|salzburg", NL: "?amsterdam|?rotterdam|delft|eindhoven", SE: "stockholm|sm\u00e5land|dalarna", PL: "krak\u00f3w|\u0142\u00f3d\u017a|warszawie",
    TR: "istanbul|bursa|denizli|gaziantep", IE: "?dublin|donegal|connemara",
  }

  // "deutsch+er" is deutsch and deutscher. In order: English, German, French, Italian, Spanish, Dutch, Swedish, Polish, Turkish.
  const DE_ = "+e+er+es+en+em", FR_ = "+e+s+es", IT_ = "o+a+i+e", ES_ = "o+a+os+as", SV_ = "+t+a", PL_ = "i+a+ie+iego+iej+im+ich"
  const PEOPLE = {
    US: ["american", "amerikanisch" + DE_, "us-amerikanisch" + DE_, "am\u00e9ricain" + FR_, "american~" + IT_, "american~" + ES_, "norteamerican~" + ES_, "estadounidense+s", "amerikaans+e", "amerikansk" + SV_, "ameryka\u0144sk~" + PL_, "amerikan"],
    GB: ["british", "english", "scottish", "welsh", "britisch" + DE_, "englisch" + DE_, "schottisch" + DE_, "britannique+s", "anglais+e+es", "britannic~o+a+i+he", "ingles~e+i", "brit\u00e1nic~" + ES_, "ingl\u00e9s+a+es+as", "brits+e", "engels+e", "brittisk" + SV_, "engelsk" + SV_, "brytyjsk~" + PL_, "angielsk~" + PL_, "ingiliz"],
    DE: ["german", "deutsch" + DE_, "allemand" + FR_, "tedesc~o+a+hi+he", "alem\u00e1n+a+es+as", "duits+e", "tysk" + SV_, "niemieck~" + PL_, "alman"],
    FR: ["french", "franz\u00f6sisch" + DE_, "fran\u00e7ais+e+es", "frances~e+i", "franc\u00e9s+a+es+as", "frans+e", "fransk" + SV_, "francusk~" + PL_, "frans\u0131z"],
    IT: ["italian", "italienisch" + DE_, "italien+ne+s+nes", "italian~" + IT_, "italian~" + ES_, "italiaans+e", "italiensk" + SV_, "w\u0142osk~" + PL_, "italyan"],
    ES: ["spanish", "spanisch" + DE_, "espagnol" + FR_, "spagnol~" + IT_, "espa\u00f1ol+a+es+as", "nacional", "spaans+e", "spansk" + SV_, "hiszpa\u0144sk~" + PL_, "ispanyol"],
    NL: ["dutch", "niederl\u00e4ndisch" + DE_, "holl\u00e4ndisch" + DE_, "n\u00e9erlandais+e+es", "hollandais+e+es", "olandes~e+i", "holand\u00e9s+a+es+as", "nederlands+e", "hollands+e", "nederl\u00e4ndsk" + SV_, "holl\u00e4ndsk" + SV_, "holendersk~" + PL_],
    SE: ["swedish", "schwedisch" + DE_, "su\u00e9dois+e+es", "svedes~e+i", "suec~" + ES_, "zweeds+e", "svensk" + SV_, "szwedzk~" + PL_, "isve\u00e7"],
    PL: ["polish", "polnisch" + DE_, "polonais+e+es", "polacc~o+a+hi+he", "polac~" + ES_, "pools+e", "polsk" + SV_, "polsk~" + PL_],
    BE: ["belgian", "belgisch" + DE_, "belge+s", "belga+s", "belgisk" + SV_, "belgijsk~" + PL_],
    IE: ["irish", "irisch" + DE_, "irlandais+e+es", "irlandes~e+i", "irland\u00e9s+a+es+as", "iers+e", "irl\u00e4ndsk" + SV_, "irlandzk~" + PL_],
    TR: ["turkish", "t\u00fcrkisch" + DE_, "turc+s", "turque+s", "turc~o+a+hi+he", "turc~" + ES_, "turks+e", "turkisk" + SV_, "tureck~" + PL_, "t\u00fcrk", "yerli"],
    CH: ["swiss", "schweizer", "schweizerisch" + DE_, "suisse+s", "svizzer~" + IT_, "suiz~" + ES_, "zwitsers+e", "schweizisk" + SV_, "szwajcarsk~" + PL_],
    AT: ["austrian", "\u00f6sterreichisch" + DE_, "autrichien+ne+s+nes", "austriac~o+a+i+he", "austr\u00edac~" + ES_, "oostenrijks+e", "\u00f6sterrikisk" + SV_, "austriack~" + PL_],
    PT: ["portuguese", "portugiesisch" + DE_, "portugais+e+es", "portoghes~e+i", "portugu\u00e9s+a+es+as", "portugees", "portugese", "portugisisk" + SV_, "portugalsk~" + PL_],
    DK: ["danish", "d\u00e4nisch" + DE_, "danois+e+es", "danes~e+i", "dan\u00e9s+a+es+as", "deens+e", "dansk" + SV_, "du\u0144sk~" + PL_],
    NO: ["norwegian", "norwegisch" + DE_, "norv\u00e9gien+ne+s+nes", "norsk" + SV_], FI: ["finnish", "finnisch" + DE_, "finlandais+e+es", "finsk" + SV_],
    CZ: ["czech", "tschechisch" + DE_, "tch\u00e8que+s", "tjeckisk" + SV_, "czesk~" + PL_], GR: ["greek", "griechisch" + DE_, "grec+s", "grecque+s"],
    CN: ["chinese", "chinesisch" + DE_, "chinois+e+es", "cines~e+i", "chin~" + ES_, "chinees", "kinesisk" + SV_, "chi\u0144sk~" + PL_],
    JP: ["japanese", "japanisch" + DE_, "japonais+e+es", "giappones~e+i", "japon\u00e9s+a+es+as", "japans+e", "japansk" + SV_, "japo\u0144sk~" + PL_, "japon"],
    KR: ["korean", "koreanisch" + DE_, "cor\u00e9en+ne+s+nes", "corean~" + IT_, "corean~" + ES_, "koreaans+e", "koreansk" + SV_, "korea\u0144sk~" + PL_],
    IN: ["indian", "indisch" + DE_, "indien+ne+s+nes"], TW: ["taiwanese"], VN: ["vietnamese"], MX: ["mexican"], CA: ["canadian"], AU: ["australian"], PE: ["peruvian"],
    NORTHAM: ["north american"], LATAM: ["latin american", "south american", "central american"],
    EUROPE: ["european", "europ\u00e4isch" + DE_, "europ\u00e9en+ne+s+nes", "europe~" + IT_, "europe~" + ES_, "europees", "europese", "europeisk" + SV_, "europejsk~" + PL_],
  }

  // folded text -> {code, noun, adj, town}. "noun": the country's name; "adj": what is from there; "town": a place in it.
  const NAMES = new Map(), HEADS = new Map()
  function add(written, code, kind) {
    const text = fold(written), was = NAMES.get(text)
    if (was && was.code != code) return // the first to claim a word keeps it
    NAMES.set(text, Object.assign(was || {text, code}, {[kind]: true}))
  }
  for (const [code, list] of Object.entries(PLACES)) for (const w of list.split("|")) {
    add(w.replace("?", ""), code, "town")
    if (w[0] == "?") NAMES.get(fold(w.slice(1))).twin = true
  }
  for (const [code, list] of Object.entries(FORMS)) for (const w of list.split("|")) add(w, code, "noun")
  for (const lang of LANGS) {
    const names = new Intl.DisplayNames([lang], {type: "region"})
    for (const code of EUROPE.concat(ELSEWHERE, "EU")) add(names.of(code), code, "noun")
  }
  for (const [code, list] of Object.entries(PEOPLE)) for (const w of list) {
    const [stem, ends] = w.includes("~") ? w.split("~") : [w.split("+")[0], w.slice(w.split("+")[0].length)]
    for (const end of ends.split("+")) add(stem + end, code, "adj")
  }
  add("us", "US", "noun")
  // Words that are something else in small letters, or without their accent.
  NAMES.get("us").as = /^US$/ // a pronoun
  NAMES.get("gb").as = /^GB$/ // gigabytes
  NAMES.get("de vs").as = /VS$/ // Dutch for the USA; "vs" is versus
  NAMES.get("chine").as = /[eE]$/ // "chin\u00e9" is a yarn
  NAMES.get("suede").as = /^S(u\u00e8|U\u00c8)/ // "en su\u00e8de" is the leather
  NAMES.get("malta").as = /^M/ // malt, in Spanish
  NAMES.get("georgia").unsure = true // the state, or the country?
  for (const n of NAMES.values()) { const head = /^[a-z]+/.exec(n.text)[0]; HEADS.set(head, (HEADS.get(head) || []).concat(n)) }
  for (const list of HEADS.values()) list.sort((a, b) => b.text.length - a.text.length)

  // Every place named in t: [{code, noun, adj, town, unsure, start, end}], in order, "Vermont, USA" as one. low: fold(t).
  const ENDING = /^[dt][ae]n?(?![a-z0-9])/ // Turkish for "in" and "from", often written onto the name ("cinta" is no Çin)
  const SIZE = /^ ?\d{1,2}(?:[.,]\d)?(?! ?[\d%])/ // "US 10.5", "EU 42"
  function find(t, low) {
    const out = [], word = /(?<![a-z0-9])[a-z]+/g
    for (let m; (m = word.exec(low));) {
      for (const n of HEADS.get(m[0]) || HEADS.get(m[0].replace(/[dt][ae]n?$/, "")) || []) {
        const start = m.index, end = start + n.text.length
        if (!low.startsWith(n.text, start) || (/[a-z0-9]/.test(low[end] || "") && !(n.noun && n.text.length > 4 && ENDING.test(low.slice(end, end + 4))))) continue
        const before = low.slice(Math.max(0, start - 10), start)
        if (n.as && !n.as.test(t.slice(start, end)) || n.text.length == 2 && SIZE.test(low.slice(end, end + 6)) && !/\bin (?:the )?$/.test(before)) continue
        if (n.text == "china" && /\b(?:bone|fine|vitreous|vitrified) $/.test(before)) continue // the cups
        const last = out[out.length - 1]
        const it = {code: n.code, noun: !!n.noun, adj: !!n.adj, town: !!n.town && !n.noun, unsure: !!n.unsure, twin: !!n.twin, start, end}
        // "Vermont, USA", "Birmingham, Alabama", "Paris (France)": the town and what it lies in are one place.
        if (last && last.town && !n.adj && /^,? ?\(?$/.test(low.slice(last.end, start))) out[out.length - 1] = Object.assign(it, {start: last.start})
        else out.push(it)
        word.lastIndex = end
        break
      }
    }
    return out
  }

  // Is what is said of `code` said of `want`? "in": yes. "wide": of more than that ("Made in the EU", and he wants
  // Germany). "out": no, it names another. "Overseas" and "abroad" are the words of US listings.
  const parts = code => AREAS[code] || [code]
  function cover(code, want) {
    if (code == "ABROAD") return want == "US" ? "out" : "wide"
    const all = parts(code), n = all.filter(c => parts(want).includes(c)).length
    return n == all.length ? "in" : n ? "wide" : "out"
  }

  // For a list to pick from: [code, name], by name.
  const listed = codes => codes.map(c => [c, name(c)]).sort((a, b) => a[1].localeCompare(b[1], "en"))
  return {fold, find, cover, name, where, flag, known: code => EUROPE.includes(code) || ELSEWHERE.includes(code) || code == "EU" || code == "EUROPE",
    europe: listed(EUROPE), elsewhere: listed(ELSEWHERE), EUROPE, ASIA, NAMES}
})
