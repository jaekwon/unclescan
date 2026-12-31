// origin.js: reads what a listing SAYS about where the thing is made.
// Text in, findings out. No page, no network. The extension and the tests share it.
//
// It cannot prove where a thing was made. It sorts what the seller wrote; each statement keeps the country it names:
//   made      "Made in Germany" with nothing taken back
//   part      made there, with something taken back: "with imported materials", "partially"
//   step      one step of the work named: "assembled in", "sewn in", "printed in"
//   from      "imported from Italy"
//   not       says outright it is not made there
//   hedge     "Made in the USA or Imported": the seller did not say
//   soft      sounds like an origin, says nothing about where it is made ("Designed in California")
//   imported  "Imported", and no country
//   maker     the maker's name places it in Asia (no statement about the item itself)
//   seller    where the business behind the listing is registered
// What that makes of a listing depends on the country the shopper wants: judgeFor(want, home) below.
;(function (root, factory) {
  const api = factory(typeof module == "object" && module.exports ? require("./lands.js") : root.UncleScanLands)
  if (typeof module == "object" && module.exports) module.exports = api
  else root.UncleScanOrigin = api
})(typeof globalThis != "undefined" ? globalThis : this, function (L) {
  "use strict"

  // The words of nine languages, folded as lands.js folds a text: small letters, no accents, no hyphens.
  //   in, from  what joins them to a country
  //   made      made, manufactured, built, produced, crafted (the FTC reads all of these as "made"); farm words too
  //   work      nouns for the making: "deutsche Herstellung", "fabrication fran\u00e7aise"
  //   step      one step of the work. True as far as it goes, and it does not go as far as "made".
  //   soft      where the company is, or thinks, or tests; not where the item is made
  //   firm      nouns for the company, or for what one praises in it
  //   sent      where it ships from
  //   goods, got  "product of", "imported from"
  // o: the four endings of an Italian word, s: of a Spanish, e: of a French, a: of a Polish, t: of a Swedish one.
  const o = "[oaie]", s = "[oa]s?", e = "e?s?", a = "[aeoiy]\\w?", t = "(?:d|t|de|s)"
  const each = (stems, end) => stems.split(" ").map(w => w + end).join("|")
  const WORDS = {
    en: {in: "in", from: "from|of|out of|within",
      made: "made|manufactured|produced|built|crafted|created|hand ?crafted|hand ?made|fabricated|grown|raised|harvested|caught",
      work: "made|built|manufactured|crafted|grown|raised|produced|manufacture|production",
      step: "assembled|sewn|sewed|stitched|cut ?(?:and|&) ?sewn|(?:hand ?)?knit(?:ted)?|(?:hand ?)?woven|hand ?tufted|hand ?knotted|printed|screen ?printed|embroidered|" +
        "decorated|engraved|packaged|packed|bottled|canned|roasted|blended|mixed|finished|(?:hand ?)?poured|filled|forged|machined|milled|cast|molded|moulded|welded|hand ?hooked|hand ?rolled|by hand",
      soft: "designed|engineered|developed|tested|inspected|formulated|invented|founded|based|headquartered|established|conceived|imagined|" +
        "quality checked|supported|serviced|distributed|researched|patented|registered|trademarked|certified|located|operated|owned|refurbished|reconditioned|remanufactured",
      firm: "based|owned|operated|company|companies|brands?|business|sellers?|vendor|stock|warehouses?|shipping|shipped|support|customer service|team|" +
        "designed|engineered|tested|patent(?:ed)?|trademark|registered|design|engineering|quality|craftsmanship|heritage",
      sent: "ships?|shipped|shipping|dispatch(?:ed|es)?|delivered|delivery|fulfilled|stocked|sold|sent", goods: "product|produce", got: "imported"},
    de: {in: "in|im", from: "aus|von|der",
      made: each("hergestellt gefertigt handgefertigt angefertigt produziert handgemacht handgearbeitet fabriziert gebaut erzeugt angebaut geerntet gemacht", "\\w{0,2}") + "|herstellung|produktion|fertigung",
      work: "herstellung|produktion|fertigung|handarbeit|handfertigung",
      step: each("montiert endmontiert zusammengebaut zusammengesetzt genaht vernaht gestrickt gewebt handgewebt handgetuftet handgeknupft gedruckt bedruckt bestickt " +
        "abgefullt verpackt abgepackt konfektioniert gerostet gemischt veredelt geschmiedet gegossen lackiert graviert geschliffen handgehakt", "\\w{0,2}") + "|von hand",
      soft: each("entwickelt designt designed entworfen konstruiert konzipiert getestet gepruft kontrolliert zertifiziert ansassig gegrundet patentiert registriert eingetragen " +
        "erfunden wiederaufbereitet generaluberholt verkauft", "\\w{0,2}"),
      firm: "\\w*unternehmen|firma|\\w*marke|(?:premium |traditions)?hersteller|\\w*qualitat\\w*|design|engineering|ingenieurskunst|technik|technologie|handwerkskunst|wertarbeit|know how|" +
        "\\w*produkte?|kundenservice|kundendienst|support|handler|verkaufer|lager|garantie|patent",
      sent: "versand|versandt|versendet|verschickt|lieferung|geliefert|lieferbar", goods: "\\w*produkte?|\\w*erzeugnis(?:se)?|handarbeit", got: "importiert\\w{0,2}|stammt|stammen"},
    fr: {in: "en|au|aux|dans|a", from: "de|du|des|d'|depuis",
      made: each("fabrique produit realise elabore cultive recolte fait cree faconne construit", e) + "|fabrication|production",
      work: "fabrication|production",
      step: each("assemble monte cousu tricote tisse imprime brode conditionne emballe embouteille torrefie confectionne grave", e) + "|mis en bouteille|assemblage|montage|confection|a la main",
      soft: each("concu dessine developpe teste controle certifie fonde base imagine brevete depose reconditionne vendu distribue", e),
      firm: "marque|entreprise|societe|fabricant|createur|design|style|qualite|savoir faire|artisanat|conception|produits?|garantie|service client|sav|stock|vendeur",
      sent: each("expedie livre envoye", e) + "|expedition|livraison|envoi", goods: "produits?", got: each("importe", e) + "|proven(?:ant|ance)|originaires?"},
    it: {in: "in|nel|nella|nello|nei|negli|nelle|nell'|a", from: "di|del|della|dello|dell'|dei|degli|delle|da|dal|dalla|dallo|dall'|dai|dagli|dalle",
      made: each("prodott fabbricat realizzat fatt costruit creat coltivat raccolt estratt lavorat", o) + "|produzione|fabbricazione|lavorazione",
      work: "produzione|fabbricazione|lavorazione|manifattura",
      step: each("assemblat montat cucit tessut stampat confezionat imbottigliat tostat ricamat rifinit", o) + "|assemblaggio|confezionamento|a mano",
      soft: each("progettat disegnat sviluppat testat collaudat certificat fondat brevettat ideat rigenerat vendut distribuit registrat", o),
      firm: "azienda|marchio|marca|design|qualita|produttore|artigianato|tradizione|stile|eccellenza|prodott[oi]|garanzia|assistenza|venditore|magazzino|brevetto",
      sent: each("spedit", o) + "|spedizion[ei]|consegna|invio", goods: "prodott[oi]", got: each("importat", o) + "|provenient[ei]"},
    es: {in: "en", from: "de|del|desde",
      made: each("fabricad hech producid elaborad realizad cread cultivad construid cosechad", s) + "|fabricacion|produccion|elaboracion|se (?:fabrica|produce|elabora|hace)n?",
      work: "fabricacion|produccion|elaboracion|manufactura",
      step: each("ensamblad montad cosid tejid impres envasad empaquetad embotellad tostad bordad confeccionad acabad", s) + "|ensamblaje|confeccion|a mano",
      soft: each("disenad desarrollad probad certificad fundad patentad reacondicionad recondicionad remanufacturad vendid distribuid registrad", s) + "|con sede",
      firm: "marca|empresa|diseno|estilo|calidad|fabricante|artesania|tecnologia|productos?|garantia|vendedor|stock|almacen|patente",
      sent: each("enviad expedid", s) + "|envios?|entrega", goods: "productos?", got: each("importad", s) + "|procedentes?|provenientes?"},
    nl: {in: "in", from: "uit|van|vanuit",
      made: each("gemaakt handgemaakt geproduceerd vervaardigd gefabriceerd gebouwd geteeld geoogst", "e?") + "|productie", work: "productie|makelij|fabricaat|fabrikaat",
      step: each("geassembleerd genaaid gebreid geweven gedrukt bedrukt verpakt gebotteld afgevuld gebrand", "e?") + "|met de hand",
      soft: each("ontworpen ontwikkeld getest gecertificeerd gevestigd opgericht gepatenteerd verkocht herbereid gereviseerd", "e?"),
      firm: "merk|\\w*bedrijf|ontwerp|design|kwaliteit|fabrikant|product|garantie|klantenservice|voorraad|verkoper",
      sent: "verzending|verzonden|geleverd|levering|verstuurd", goods: "producten|product", got: "geimporteerde?|afkomstig"},
    sv: {in: "i", from: "fran|av",
      made: each("tillverka producera odla skorda", t) + "|(?:hand)?gjor(?:d|t|da)|byggd|byggt|byggda|tillverkning", work: "tillverkning|\\w*tillverka(?:d|t|de)",
      step: each("montera sticka packa rosta", t) + "|sydd|sydda|vavd|vavda|tryckt|tryckta|tappad", soft: each("designa utveckla testa certifiera grunda patentera renovera", t) + "|formgiven|formgivna",
      firm: "varumarke|\\w*foretag|design|kvalitet|hantverk|tillverkare|kundtjanst|lager|saljare", sent: "skickas|leverans|levereras|frakt", goods: "produkt(?:er)?", got: each("importera", t)},
    pl: {in: "w|we|na", from: "z|ze",
      made: each("wyprodukowan produkowan wykonan zrobion wytworzon wytwarzan", a) + "|produkcja", work: "produkcja|produkcji",
      step: each("zmontowan montowan uszyt szyt drukowan wydrukowan zapakowan pakowan butelkowan dziergan tkan palon", a),
      soft: each("zaprojektowan opracowan testowan przetestowan zalozon opatentowan regenerowan odnowion", a),
      firm: "marka|marki|firma|firmy|design|projekt|jakosc|jakosci|producent|producenta|produkt|produkty|gwarancja|sklep|sprzedawca",
      sent: "wysylka|dostawa|" + each("wysylan", a), goods: "produkt|produkty", got: each("importowan", a) + "|pochodzi"},
  }
  const LANGS = Object.values(WORDS)
  const all = (...kinds) => LANGS.flatMap(l => kinds.map(k => l[k])).join("|")

  const AND = "and|und|et|e|y|en|och|i|ve", OR = "or|oder|ou|o|u|eller|lub|veya"
  const ALSO = `(?: ?(?:,|&|/|\\b(?:${AND})\\b) ?[a-z]+(?: [a-z]+)?){0,2}` // "manufactured and packaged in"
  const ADVERB = "right here|here|entirely|exclusively|proudly|only|locally|directly|by hand|(?:zu |a |al )?100 ?%|maschinell|by machine|" +
    "ausschlies{1,2}lich|vollstandig|komplett|von hand|in handarbeit|mit stolz|nur|direkt|" +
    "entierement|integralement|exclusivement|uniquement|fierement|artisanalement|artisanale|main|a la main|a la machine|" +
    "interamente|esclusivamente|completamente|artigianalmente|artigianale|con orgoglio|a mano|a macchina|" +
    "integramente|enteramente|exclusivamente|totalmente|artesanalmente|artesanal|con orgullo|a maquina|" +
    "volledig|uitsluitend|exclusief|geheel|met de hand|met trots|helt|exklusivt|uteslutande|endast|for hand|" +
    "wylacznie|calkowicie|recznie|w calosci|tylko"
  // "made by artisans in", "fabricado con acero en"; not "made for use in", "made with parts sourced in"
  const ASTRAY = "for|to|and|or|in|which|that|fur|pour|para|per|voor|for|dla|sourced|bezogen|found|used|" + all("soft", "sent", "got")
  const BY = `(?: (?:by|with|from|of|using|mit|von|aus|par|avec|de|da|di|con|por|door|met|van|av|med|przez|z)(?: (?!(?:${ASTRAY})\\b)[a-z0-9%'&]+){1,5}?)?`
  const GAP = `(?: (?:${ADVERB})){0,3}${BY}`
  const THE = "(?:(?:the|our|my|der|die|den|dem|das|unserer|unserem|eigener|la|le|les|los|las|el|il|lo|gli|de|het) |l')?"
  const PART = "(?:(?:(?:north|south|east|west|northern|southern|eastern|western|central|rural|county) |co\\. ?))?"
  const TOWN = "(?:[a-z][a-z .']{1,24}, ?){0,2}" // "Northfield, " before "Vermont"
  const SPACE = "(?: |(?<=')) ?"
  const HERE = `:?${SPACE}${THE}${PART}(?<town>${TOWN})$` // up to where the country's name starts
  const SITE = "facilit(?:y|ies)|factory|factories|plant|workshop|shop|mill|foundry|lab(?:oratory)?|kitchen|studio|" +
    "\\w*manufaktur|\\w*werkstatt|\\w*fabrik|werk|ateliers?|usines?|laboratori?o?|stabilimento|fabbrica|taller(?:es)?|fabrica|fabriek|werkplaats|atelje|verkstad|fabryce|warsztacie|einrichtung|betrieb|installation|etablissement|instalacion(?:es)?|struttura|faciliteit|zakladzie"
  const OUR = "an?|our|the|my|unsere[mnr]?|eine[mr]|eigene[mnr]?|notre|nos|une?|nostr[oaie]|una|nuestr[oa]s?|onze|ons|eigen|vart?|naszej|naszym"
  const IMPORTED = "imported|importiert|importe|importee|importes|importato|importata|importati|importado|importada|importados|geimporteerd|importerad|importowan[aey]"
  const FOREIGN = "\\w*import\\w*|ithal|global\\w*|foreign|international|internationally|worldwide|overseas|non ?usa|auslandisch\\w*|etrang\\w*|extranjer\\w*|buitenlands\\w*|fremd\\w*"

  const re = src => new RegExp(src)
  // A word of the kind and what joins it to a country, each language with its own.
  const joined = (kind, link, gap = ALSO + GAP) => `\\b(?:${LANGS.filter(l => l[kind]).map(l => `(?:${l[kind]})${gap} (?:${l[link]})`).join("|")})`
  // Germans, Dutch, Swedes and Poles put the country first: "in Deutschland von Hand gefertigt".
  const FIRST = [WORDS.de, WORDS.nl, WORDS.sv, WORDS.pl]
  const then = kind => re(`^(?: [a-z0-9%'&]+){0,6}? (?:${FIRST.map(l => l[kind]).join("|")})\\b(?! (?:in|im|i|w|we) ${THE}$)`)

  // Up to the country's name ("pre"), or on from it ("post").
  const RX = {
    hedgeFirst: re(`\\b(?:${IMPORTED}) ?(?:and ?/ ?or|/|&|\\b(?:${AND}|${OR})\\b) ?(?:(?:${all("made")}) (?:in|en) )?${THE}$`),
    made: re(joined("made", "in") + HERE),
    site: re(`\\b(?:${all("made")})${ALSO} (?:in|im|at|dans|nel|nella|en|i|w) (?:${OUR})(?: [a-z0-9&/()]+,?){0,6}?(?: (?:${SITE}))(?:(?: [a-z0-9&/()]+){0,6}? (?:in|within|en|a|au|i|w))? ${THE}${TOWN}$`),
    siteOf: re(`\\b(?:${all("made")})${ALSO} (?:in|im|at|dans|nel|nella|en|i|w) (?:${OUR}) (?:[a-z0-9&/]+ ){0,3}$`),
    goods: re(joined("goods", "from", "(?: (?:original\\w*|genuin\\w*|authenti\\w*|autentic\\w*|tipic\\w*|typique|artisanal|artesanal|100 ?%))?") + HERE),
    label: re(`\\b(?:(?:country (?:/ ?region )?of )?origin|\\w*(?:herkunft|ursprung|herstellung)s?(?:land)?|herstellung|produktion|(?:pays (?:de |d'))?(?:origine|fabrication|production|provenance)|` +
      `(?:paese (?:di |d'))?(?:origine|produzione|fabbricazione|provenienza)|(?:pais de )?(?:origen|fabricacion|produccion|procedencia)|(?:land van )?(?:herkomst|oorsprong|productie)|` +
      `ursprungsland|tillverkningsland|(?:kraj )?(?:pochodzenia|pochodzenie|produkcji|produkcja)|mense(?:i| ulkesi| ulke)?|uretim yeri) ?[:\\-]+ ?${THE}$`),
    got: re(joined("got", "from", "(?: (?:directly|direkt|directement|direttamente|directamente))?") + `${SPACE}${THE}$`),
    step: re(joined("step", "in") + HERE),
    soft: re(joined("soft", "in") + HERE),
    sent: re(joined("sent", "from", "(?: [a-z]+){0,2}") + `${SPACE}${THE}$`),
    stuff: re(`\\bmade (?:with|from|of|using) (?:(?:100 ?%|genuine|real|premium|pure|quality|high quality|the finest|fine|solid|thick) ){0,2}$`),
    firmIn: re(`\\b(?:${all("firm")})(?: [a-z]+)? (?:${all("in", "from")})${SPACE}${THE}$`),
    out: re(`\\b(?:aus|uit|fran|z|ze) ${THE}$`), thenGot: re("^ (?:importiert|geimporteerd|importera|importowan|stamm|afkomstig)\\w*"),
    workOf: re(`\\b(?:${[WORDS.fr, WORDS.it, WORDS.es, WORDS.pl].map(l => l.work).join("|")})(?: (?:${ADVERB}|propre|propria|propia|traditionnelle|tradizionale|tradicional)){0,2} $`),
    // "produit fran\u00e7ais", "Polski produkt": claims, where "Manuale del prodotto italiano" is a book in Italian
    goodsOf: re(`(?<!\\b(?:du|des|del|dei|della|delle|de los) )\\b(?:${[WORDS.fr, WORDS.it, WORDS.es, WORDS.pl].map(l => l.goods).join("|")}) $`),
    goodsNext: re(`^ (?:${[WORDS.sv, WORDS.pl].map(l => l.goods).join("|")}|produkte)\\b`),
    firmOf: re(`\\b(?:${[WORDS.fr, WORDS.it, WORDS.es, WORDS.pl].map(l => l.firm).join("|")})(?: [a-z]+)? $`),
    first: re(`\\b(?:in|im|i|w|we|na) ${THE}${PART}${TOWN}$`),
    thenMade: then("made"), thenStep: then("step"), thenSoft: then("soft"),
    crafted: re(`^ (?:${WORDS.en.work})\\b`),
    craftedIn: re(`^ made (?:in|of|with|from|by|for|to)\\b`),
    workNext: re(`^(?: [a-z]+)? ?(?:${[WORDS.de, WORDS.nl, WORDS.sv, WORDS.pl].map(l => l.work).join("|")})\\b`),
    firmNext: re(`^ (?:[a-z]+ )?(?:${[WORDS.en, WORDS.de, WORDS.nl, WORDS.sv, WORDS.pl].map(l => l.firm).join("|")}|markasi|tasarimi|kalitesi|teknolojisi|muhendisligi)\\b`),
    siteNext: re(`^(?: based)? (?:[a-z0-9&/]+ ){0,5}?(?:${SITE})\\b`),
    // Turkish puts it on the end: "T\u00fcrkiye'de \u00fcretilmi\u015ftir", "\u00c7in mal\u0131", "Japonya'dan ithal"
    trMade: re("^['\u2019]?[dt][ae](?: [a-z0-9%'&]+){0,6}? (?:uretil(?!me)|imal ed|yapil(?!ma))\\w*"),
    trStep: re("^['\u2019]?[dt][ae](?: [a-z0-9%'&]+){0,6}? (?:monte ed|dikil(?!me)|dokun(?!ma)|basil(?!ma)|paketlen(?!me)|siselen(?!me))\\w*"),
    trSoft: re("^['\u2019]?[dt][ae](?: [a-z0-9%'&]+){0,6}? (?:tasarlan|gelistiril|test ed|yenilen|(?:yeniden|tekrar) hazirlan)\\w*"),
    trGoods: re("^ (?:mali|uretimi|uretim|yapimi|menseli|urunu|imalati)\\b(?<no> degil\\w*)?"),
    trGot: re("^['\u2019]?[dt][ae]n (?:ithal|getiril)\\w*"), trSent: re("^['\u2019]?[dt][ae]n (?:[a-z]+ ){0,2}?(?:gonder|sevk|kargo)\\w*"),
    // a country that is a size here: "made in UK sizes", not "made in USA size 10"; or, unless "made in" stands right before it, a plug or a market
    size: re("^[ ']*(?:sizes|sizing|gros{1,2}en|tailles|taglie|tallas|maten|storlekar|rozmiary|(?:size|gros{1,2}e|taille|taglia|talla|maat|storlek|rozmiar)(?! ?\\d))\\b"),
    direct: re(`(?:${joined("made", "in", "")}|${joined("step", "in", "")})${SPACE}${THE}$`),
    kind: re("^[ ']*(?:plugs?|\\w*stecker|prises?|spina|enchufe|sockets?|voltage|standards?|market|flags?|language|\\w*sprache|langue|lingua|idioma|taal)\\b"),
    // a list goes on: "Made in Germany and Poland"
    more: re(`^ ?(?:/|&|\\b(?:${AND}|${OR})\\b) ?(?:(?:${all("in", "from")}) )?${THE}$`),
    // around the whole statement
    hedgeAfter: re(`^[\\s,]*(?:and ?/ ?or|/|&|\\b(?:${AND}|${OR})\\b|of(?= ge)) ?(?:is )?(?:import(?!s\\b|\\w* (?:from|aus|de|da|uit|fran|z)\\b)\\w*|geimporteerd|ithal)\\b`),
    partAfter: re(`^[\\s,*()\\-:]*(?:(?:with|of|from|using|w/|mit|aus|avec|a partir de|con|de|da|met|van|uit|med|av|z|ze) |a partir d')(?:[a-z0-9%&,'/ ]{0,50}? )?(?:${FOREIGN})\\b`),
    partly: re("\\b(?:partially|partly|mostly|some (?:parts|components|pieces)(?: are)?|teilweise|teils|zum teil|uberwiegend|partiellement|en partie|in parte|parzialmente|parcialmente|en parte|deels|gedeeltelijk|delvis|czesciowo) $"),
    // "American-made trust since 1946" (seen on a real listing): the adjective hangs on a feeling, not on the item
    feeling: re("^[\\s\\-]*(?:trust|quality|pride|tradition|values|heritage|standards?|spirit|brands?|company|companies|ingenuity|innovation|design|engineering|" +
      "service|support|reliability|excellence|toughness|strength|style|look|feel|legacy|history|story|dream|know ?how|expertise|craftsmanship)\\b"),
    not: re("\\b(?:(?:not|isn't|aren't|wasn't|never|no longer|nicht|kein\\w*|pas|niet|geen|inte|ej|nie|no (?:es|esta|estan|son|fue))(?: (?!just|only|merely|nur|allein|seulement|uniquement|solo|solamente|alleen|bara|enbart|tylko)[a-z]+){0,2}|(?:n'est|ne sont) plus|non(?: (?:e|sono|viene|vengono))?|no) $"),
    // a country named to say what this item is NOT
    versus: re("\\b(?:not|never|unlike|others?|competitors?|competition|instead of|vs\\.?|versus|compared (?:to|with)|rather than|than|cheap|cheaper|knock ?offs?|imitations?|" +
      "no longer|isn't|aren't|don't|doesn't|won't|avoid|beware|tired of|replaces?|anders als|im gegensatz|statt|billig\\w*|nachahmung\\w*|contrairement|au lieu|contrefacons?|" +
      "a differenza|invece d\\w+|contraffa\\w*|a diferencia|en lugar|en vez|imitacion\\w*|in tegenstelling|in plaats|namaak|till skillnad|istallet|w przeciwienstwie|zamiast|podrob\\w*)\\b[^.;!?|\u2022]{0,45}$"),
    imported: re(`(?:^|[.|\u2022] ?)(?:${IMPORTED}|ithal) ?(?=[.|\u2022]|$)`),
    // names of their own for goods made there: US military cloth, the French certificate, a Swedish word
    own: [["US", re("\\bberry(?: amendment)? compliant\\b")], ["FR", re("\\borigine france\\b")], ["SE", re("\\bsvensk(?:t )?(?:tillverka|producera)\\w*")]],
    cnPlace: re("\\b(?:shenzhen|guangzhou|dongguan|yiwu|ningbo|xiamen|hangzhou|foshan|zhongshan|quanzhou|jinhua|wenzhou|shantou|huizhou|suzhou|qingdao|fuzhou|putian|taizhou|" +
      "zhuhai|jiangmen|yangjiang|yongkang|cixi|shaoxing|changzhou|wuxi|nantong|hefei|nanjing|wuhan|chengdu|shanghai|beijing|tianjin|chongqing|zhejiang|guangdong|fujian|jiangsu|" +
      "shandong|hebei|anhui|henan|hunan|hubei|sichuan|jiangxi|guangxi|hong ?kong)\\b"),
    coLtd: re("\\bco\\.? ?,? ?ltd\\b|\\bcompany limited\\b|youxiangongsi"),
    cjk: /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/,
    originKey: re("^(?:country(?: ?/ ?region)? of (?:origin|manufacture|assembly)|country as labeled|country(?: ?/ ?region)? produced in|origin|made in|manufactured in|product of|place of origin|" +
      "(?:herstellungs|herkunfts|ursprungs|tillverknings|produktions)land|herkunft|ursprung|pays (?:de |d')(?:origine|production|fabrication|provenance)|origine|" +
      "paese (?:di |d')(?:origine|produzione|fabbricazione|provenienza)|pais de (?:origen|produccion|fabricacion|procedencia)|origen|land van (?:herkomst|oorsprong|productie)|geproduceerd in land|" +
      "kraj (?:pochodzenia|produkcji|wyprodukowania)|mense(?:i| ulkesi| ulke)?|uretim yeri|" +
      // what US clothes listings must state, as each store calls it: "Imported", "Made in the USA or Imported"
      "import designation|import angabe|import|importato|importaanduiding|ithal ulkesi)$"),
    makerKey: re("^(?:manufacturer|importer|packer|manufacturer contact(?: information)?|hersteller|importeur|fabricant|importateur|produttore|importatore|fabricante|importador|fabrikant|tillverkare|producent|uretici)$"),
  }
  const END = /[.;!?|\u2022]/

  // One kind of quote, one kind of dash, one kind of space.
  function normalize(s) {
    return String(s == null ? "" : s).normalize("NFC")
      .replace(/[\u200b-\u200f\u00ad\ufeff\u2060]/g, "")
      .replace(/[\u2018\u2019\u02bc]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/\s*[\r\n]+\s*/g, " | ")
      .replace(/[\u00a0\u2000-\u200a\u202f\u3000\t ]+/g, " ")
      .trim()
  }

  // A few words either side, cut at word ends.
  function quote(t, a, b) {
    let s = Math.max(0, a - 36), e = Math.min(t.length, b + 56)
    if (s > 0) { const i = t.indexOf(" ", s); if (i > -1 && i < a) s = i + 1 }
    if (e < t.length) { const i = t.lastIndexOf(" ", e); if (i > b) e = i }
    return (s > 0 ? "\u2026" : "") + t.slice(s, e).replace(/\s*\|\s*/g, " / ").trim() + (e < t.length ? "\u2026" : "")
  }

  const COMPANY = "where the company is, not where the item is made", SENT = "where it ships from, not where it is made"
  // What the words around one named country make of it: {say, back, on, note}: from `back` letters before it to `on` after it.
  // t is the text as written: a town on the way ("Made in Northfield, Vermont") has a capital, or it is "cousu \u00e0 la main, France".
  function around(t, m, pre, post) {
    const small = i => /\p{Ll}/u.test(t[i]), dashed = t.slice(m.start, m.end).toLowerCase() != "polish" || t[m.end] == "-"
    const back = rx => { const x = rx.exec(pre), town = x && x.groups && x.groups.town; return x && !(town && small(m.start - town.length)) ? x[0].length : 0 }
    const on = rx => { const x = rx.exec(post); return x ? x[0].length : 0 }
    let n, k
    if ((n = back(RX.hedgeFirst))) return {say: "hedge", back: n, on: 0, note: "\"or imported\": the seller did not say"}
    const named = m.noun || m.town
    if (!RX.size.test(post) && (back(RX.direct) || !RX.kind.test(post))) {
      if ((n = named && (back(RX.made) || back(RX.goods) || back(RX.label)) || back(RX.site))) return {say: "made", back: n, on: 0}
      if ((n = back(RX.siteOf)) && (k = on(RX.siteNext))) return {say: "made", back: n, on: k}
      if (named && (n = back(RX.got))) return {say: "from", back: n, on: 0}
      if ((named || on(RX.siteNext)) && (n = back(RX.first))) {
        if ((k = on(RX.thenMade))) return {say: "made", back: n, on: k}
        if (named && back(RX.step)) return {say: "step", back: back(RX.step), on: 0}
        if ((k = on(RX.thenStep))) return {say: "step", back: n, on: k}
        if (named && back(RX.soft)) return {say: "soft", back: back(RX.soft), on: 0, note: COMPANY}
        if ((k = on(RX.thenSoft))) return {say: "soft", back: n, on: k, note: COMPANY}
      }
      if (named && (n = back(RX.step))) return {say: "step", back: n, on: 0}
    }
    if ((k = on(RX.trMade))) return {say: "made", back: 0, on: k}
    if ((k = on(RX.trStep))) return {say: "step", back: 0, on: k}
    if ((k = on(RX.trSoft))) return {say: "soft", back: 0, on: k, note: COMPANY}
    if ((k = RX.trGoods.exec(post))) return {say: k.groups.no ? "not" : "made", back: 0, on: k[0].length, note: k.groups.no && "says it is not"}
    if (on(RX.trGot)) return {say: "from", back: 0, on: on(RX.trGot)}
    if (on(RX.trSent)) return {say: "soft", back: 0, on: on(RX.trSent), note: SENT}
    // "German made", "USA-made"; of the word "polish" only "Polish-made"
    if ((m.adj || ["US", "GB", "EU"].includes(m.code)) && dashed && (k = on(RX.crafted)) && !(RX.craftedIn.test(post) && m.code != "US")) return {say: "made", back: 0, on: k, adjective: true}
    if (m.adj && (k = on(RX.workNext))) return {say: "made", back: 0, on: k}
    if (m.adj && (k = on(RX.goodsNext))) return {say: "made", back: 0, on: k}
    if (!m.town && (n = back(RX.workOf) || m.adj && back(RX.goodsOf))) return {say: "made", back: n, on: 0}
    if (named && (n = back(RX.soft))) return {say: "soft", back: n, on: 0, note: COMPANY}
    if ((n = back(RX.sent))) return {say: "soft", back: n, on: 0, note: SENT}
    if ((n = back(RX.stuff))) return {say: "soft", back: n, on: 0, note: "names the materials, not where it is made"}
    if (dashed && (k = on(RX.firmNext))) return {say: "soft", back: 0, on: k, note: "about the company, not the item"}
    if (!m.town && (n = m.noun && back(RX.firmIn) || (m.adj || !small(m.start)) && back(RX.firmOf))) return {say: "soft", back: n, on: 0, note: "about the company, not the item"}
    if (m.noun && (n = back(RX.out))) return (k = on(RX.thenGot)) ? {say: "from", back: n, on: k} : {say: "soft", back: n, on: 0, note: "from there: made there, or only its maker or a part of it?"}
    return null
  }

  // Everything a piece of text says about origin. field names where the text sat ("title", "bullet", …).
  const SAYS = ["made", "part", "step", "from", "not", "imported", "hedge", "maker", "soft", "seller", "info"]
  function read(text, field) {
    const t = normalize(text), out = []
    let low = L.fold(t)
    const put = (say, at, a, b, more) => out.push(Object.assign({say, at, field, quote: quote(t, a, b)}, more))
    const places = L.find(t, low)
    for (const m of places) low = low.slice(0, m.start) + low.slice(m.start, m.end).replace(/\./g, ",") + low.slice(m.end) // the dots of "U.S." end no sentence
    const own = RX.own.flatMap(([at, rx]) => { const x = rx.exec(low); return x ? [{at, start: x.index, end: x.index + x[0].length}] : [] })
    let last = null // the statement before this one, for "Made in Germany and Poland"
    places.forEach((m, i) => {
      if (own.some(o => m.start >= o.start && m.end <= o.end)) return
      const prev = places[i - 1], next = places[i + 1]
      const pre = low.slice(Math.max(0, m.start - 170, prev && prev.code != m.code ? prev.end : 0), m.start)
      const post = low.slice(m.end, Math.min(m.end + 90, next ? next.start : low.length))
      let hit = around(t, m, pre, post)
      if (!hit && last && m.noun && last.end == prev.end && !RX.size.test(post) && RX.more.test(low.slice(prev.end, m.start))) hit = Object.assign({}, last.hit, {back: m.start - last.a, on: 0})
      if (!hit) { last = null; return }
      const a = m.start - hit.back, before = low.slice(Math.max(0, a - 70), a).split(END).pop()
      let b = m.end + hit.on
      last = {hit, a, end: m.end}
      if (!["made", "step", "from"].includes(hit.say)) return put(hit.say, m.code, a, b, hit.note && {note: hit.note})
      if (m.unsure) return put("hedge", m.code, a, b, {note: "Georgia the state, or Georgia the country?"})
      const after = low.slice(b, b + 120).split(END)[0], more = {}
      if (RX.not.test(before)) return put("not", m.code, a, b, {note: "says it is not"})
      const feeling = hit.adjective && RX.feeling.exec(after)
      if (feeling) return put("soft", m.code, a, b + feeling[0].length, {note: "\"" + t.slice(a, b).trim() + "\" praises a feeling here, not the item"})
      const hedge = RX.hedgeAfter.exec(after)
      if (hedge) return put("hedge", m.code, a, b + hedge[0].length, {note: "\"or imported\": the seller did not say"})
      if (RX.versus.test(before)) more.vs = true
      if (m.town) { more.place = low.slice(m.start, m.end); more.note = "names a place in " + L.where(m.code) }
      if (m.twin && m.town) more.twin = true
      if (hit.say == "from") return put("from", m.code, a, b, more)
      const part = RX.partAfter.exec(after)
      if (part) b += part[0].length
      if (part || RX.partAfter.test(low.slice(m.end, b))) return put("part", m.code, a, b, Object.assign(more, {note: "with imported parts or materials"}))
      if (RX.partly.test(before)) return put("part", m.code, a, b, Object.assign(more, {note: "in part"}))
      if (hit.say == "step") more.note = "names one step of the work"
      put(hit.say, m.code, a, b, more)
    })
    for (const o of own) put("made", o.at, o.start, o.end)
    const imported = RX.imported.exec(low)
    if (imported) put("imported", null, imported.index, imported.index + imported[0].length)
    return out.sort((x, y) => SAYS.indexOf(x.say) - SAYS.indexOf(y.say))
  }

  // A labelled row: "Import Designation" => "Made in the USA or Imported", "Herstellungsland" => "Deutschland".
  function readRow(key, value) {
    const field = normalize(key).replace(/[\s:]+$/, ""), v = normalize(value), k = L.fold(field), low = L.fold(v)
    if (!k || !v) return []
    if (RX.originKey.test(k)) {
      const found = read(v, field)
      if (found.length) return found
      const as = facts => facts.map(f => Object.assign(f, {quote: value.trim()})), bare = v.replace(/[.\s]+$/, "")
      if (/^[A-Z]{2}$/.test(bare) && L.known(bare)) return as([{say: "made", at: bare, field}])
      const said = read("made in " + bare.replace(/ ?[,;] ?(?=[^,;]*$)/, L.find(v, low).length > 1 ? " & " : ", "), field)
      if (said.length) return as(said)
      return RX.cnPlace.test(low) ? as([{say: "made", at: "CN", field}]) : []
    }
    if (RX.makerKey.test(k)) {
      const said = more => [Object.assign({say: "maker", at: null, field, quote: value.trim()}, more)]
      const place = RX.cnPlace.exec(low), ltd = RX.coLtd.exec(low)
      if (place) return said({at: /hong/.test(place[0]) ? "HK" : "CN", note: "the maker's name places it in China"})
      if (RX.cjk.test(v)) return said({note: "the maker's name is written in an Asian script"})
      if (ltd) return said({note: "\"Co., Ltd.\": how makers in Asia sign", also: /,|youx/.test(ltd[0]) ? null : "GB"}) // the British write "Co. Ltd"
      return []
    }
    return read(v, field)
  }

  // What the seller's own Amazon page says of the business behind the listing.
  function readSeller(seller) {
    if (!seller) return []
    const who = [seller.shown, seller.name].filter(Boolean).filter((x, i, a) => a.indexOf(x) == i).join(" / ")
    if (seller.amazon) return [{say: "info", field: "seller", quote: "Sold by Amazon itself", note: "no seller address to read"}]
    if (!seller.country) return who ? [{say: "info", field: "seller", quote: who, note: "no business address shown"}] : []
    const at = seller.country.toUpperCase()
    return [{say: "seller", at, field: "seller", quote: who, note: "business address in " + L.where(at)}]
  }

  const MARKS = {part: "\u25D0", mixed: "\u26A0", foreign: "\u2715", unstated: "?"}
  const made = code => "made in " + (code == "US" ? "USA" : L.where(code))
  const upper = text => text[0].toUpperCase() + text.slice(1)
  // A statement as a label: "Made in China", "Imported from Italy", "Mexico in part".
  const told = f => f.at == "ABROAD" ? "Made abroad" : f.say == "from" ? "Imported from " + L.where(f.at) : f.say == "made" ? upper(made(f.at)) : L.name(f.at) + " in part"
  const TIERS = ["made", "part", "step", "foreign", "not", "wide", "hint", "hedge", "weasel", "info"]

  // The reader's findings as one shopper sees them: want is the country asked for ("DE", or "EU", "EUROPE" for anywhere
  // there), home the store's own.
  function judgeFor(want, home) {
    // Where a seller of such goods may well sit: in the country itself, at the store's home, and across Europe for either.
    const near = new Set([want, home].flatMap(c => L.EUROPE.includes(c) || c == "EU" || c == "EUROPE" ? L.EUROPE : [c]))

    // One finding, sorted for this shopper: made, part, step; foreign (another country named); not; wide (a wider area
    // named: "Made in the EU"); hint; hedge; weasel; info.
    function see(f) {
      const of = f.at ? L.cover(f.at, want) : "out", as = (tier, remark = f.note) => Object.assign({}, f, {tier, remark})
      switch (f.say) {
        case "made": case "part": case "step": case "from":
          if (of == "wide") return as("wide", "does not name the country")
          if (of == "in") return f.say == "from" ? as("weasel", "made there, or only sent from there?") : as(f.say)
          if (f.vs) return as("weasel", "says where it is NOT made")
          return f.twin ? as("weasel", "a town of that name, and which one?") : as("foreign")
        case "not": return of == "in" ? as("not") : as("weasel", "says where it is NOT made")
        case "imported": return want == "US" ? as("foreign") : as("weasel", "a US listing's word: into the USA, from anywhere")
        case "maker": return as(L.ASIA.includes(want) || near.has(f.also) ? "info" : "hint")
        case "seller": return as(near.has(f.at) ? "info" : "hint")
        case "soft": return as("weasel")
        default: return as(f.say) // hedge, info
      }
    }

    // One verdict from all the findings. A statement that takes something back ("with imported materials")
    // wins over a plain "made in"; a step named beside a plain claim ("made in USA ... knitted in USA")
    // takes nothing back. A contradiction is shown, not resolved.
    function judge(facts) {
      const findings = facts.map(see).sort((x, y) => TIERS.indexOf(x.tier) - TIERS.indexOf(y.tier))
      const of = tier => findings.filter(f => f.tier == tier)
      const whole = of("made"), some = of("part").concat(of("step")), claim = whole[0] || some[0]
      const foreign = of("foreign"), not = of("not"), hint = of("hint"), hedge = of("hedge"), wide = of("wide"), weasel = of("weasel")
      const abroad = foreign[0] ? (foreign[0].say == "made" ? made(foreign[0].at) : "\"" + foreign[0].quote + "\"") : "it is not " + made(want)
      let verdict, why
      if (claim && (foreign.length || not.length)) { verdict = "mixed"; why = "it also says " + abroad }
      else if (foreign.length || not.length) { verdict = "foreign"; why = foreign[0] ? abroad : "says " + abroad }
      else if (claim && hint.length) { verdict = "mixed"; why = hint[0].field + ": " + hint[0].remark }
      else if (whole.length && hedge.length) { verdict = "mixed"; why = "its origin field hedges: " + hedge[0].quote }
      else if (whole.length && !of("part").length) { verdict = "made"; why = claim.quote }
      else if (some.length) { verdict = "part"; why = some[0].quote }
      else if (hint.length && !wide.length) { verdict = "foreign"; why = "likely: " + hint[0].field + ", " + hint[0].remark }
      else {
        const said = wide[0] || hedge[0] || weasel[0]
        verdict = "unstated"; why = !said ? "the listing does not say" : (said.tier == "weasel" ? "only says: " : "") + said.quote
      }
      // From where: the country the listing names; else where its maker or its seller sits; else say that it names none.
      const named = ["made", "from", "part", "step"].map(say => foreign.find(f => f.say == say && f.at != "ABROAD")).find(Boolean), sits = hint.find(f => f.at)
      const label = {
        made: () => "Says " + made(claim.at),
        part: () => L.name(claim.at) + " in part",
        mixed: () => "Says " + L.name(claim.at) + ", but\u2026",
        unstated: () => wide.length ? told(wide[0]) + ", country not named" : "Origin not stated",
        foreign: () => named ? told(named) : foreign.some(f => f.at) ? "Made abroad, country not named" :
          (foreign.length ? "Imported" : not.length ? "Not " + made(want) : "Likely imported") +
          (sits ? (sits.say == "seller" ? ", seller in " : ", maker in ") + L.where(sits.at) : foreign.length ? ", country not named" : ""),
      }[verdict]()
      return {verdict, label, mark: verdict == "made" ? L.flag(claim.at) : MARKS[verdict], why, sure: verdict != "foreign" || foreign.length + not.length > 0, named: !!named, findings}
    }

    // A whole listing: {texts: [{field, text}], rows: [{key, value}], reviews: [text]} plus the seller, if looked up.
    function judgeProduct(product, seller) {
      const facts = new Map(), keep = f => { const id = [f.say, f.at, f.field, f.quote].join("|"); if (!facts.has(id)) facts.set(id, f) }
      readSeller(seller).forEach(keep)
      for (const t of product.texts || []) read(t.text, t.field).forEach(keep)
      for (const r of product.rows || []) readRow(r.key, r.value).forEach(keep)
      // Buyers who write where their copy was made. Shown beside the verdict, never part of it.
      let said = 0, sample = null
      for (const text of product.reviews || []) {
        const f = read(text, "review").map(see).find(x => x.tier == "foreign" || x.tier == "not")
        if (f) { said++; sample = sample || f.quote }
      }
      if (said) keep({say: "info", field: "reviews", quote: sample, note: said + " shown review" + (said > 1 ? "s say" : " says") + " it came from elsewhere", flag: true})
      return judge([...facts.values()].slice(0, 24))
    }

    // A listing read earlier, judged again now that its seller's address is known.
    function withSeller(facts, seller) {
      const shown = (facts.find(f => f.field == "seller") || {}).quote
      return judge(facts.filter(f => f.field != "seller").concat(readSeller(Object.assign({shown}, seller))))
    }

    // A search result that has not been opened: only its title to go on. Says so in its label.
    function judgeTitle(title) {
      const j = judge(read(title, "title")), claim = j.findings[0]
      if (j.verdict == "made") j.label = "Title says " + made(claim.at)
      if (j.verdict == "part") j.label = "Title says " + j.label
      if (j.verdict == "mixed") j.label = "Title contradicts itself"
      if (j.verdict == "unstated") { j.label = "Not checked yet"; if (!claim) j.why = "its title does not say where it is made" }
      return Object.assign(j, {titleOnly: true})
    }

    // Would a title alone be worth checking first?
    const claims = title => read(title, "title").map(see).some(f => f.tier == "made" || f.tier == "part" || f.tier == "step")

    return {want, home, see, judge, judgeProduct, withSeller, judgeTitle, claims}
  }

  function shows(mode, verdict) {
    if (mode == "all") return true
    if (mode == "lenient") return verdict == "made" || verdict == "part"
    return verdict == "made"
  }

  return {normalize, read, readRow, readSeller, judgeFor, shows, made}
})
