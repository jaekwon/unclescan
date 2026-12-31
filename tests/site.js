// A stand-in for amazon.com on this machine: result pages, listings and seller pages built with the same
// ids and classes the real pages carried in December 2026 (two listing layouts), but with made-up goods.
// Asked as www.amazon.de it is a small German shop instead, for what changes with the country.
// It counts what is asked of it, so the tests can say exactly how many requests the extension made.
const http = require("node:http")

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;")

const SELLERS = {
  SELLERUS01: {shown: "Ridge Forge", name: "Ridge Forge LLC", lines: ["12 Foundry Rd", "South Pittsburg", "TN", "37380", "US"]},
  SELLERCN01: {shown: "eagle-direct", name: "shenzhenshiyingqimaoyiyouxiangongsi", lines: ["龙华区民治街道", "113栋", "深圳市", "广东", "518000", "CN"]},
  SELLERUS02: {shown: "Trail Sock Co", name: "Trail Sock Company Inc", lines: ["1 Mill St", "Fort Payne", "AL", "35967", "US"]},
  SELLERCN02: {shown: "COZYY Direct", name: "Yiwu Cozyy Trading Co., Ltd.", lines: ["义乌市", "浙江", "322000", "CN"]},
}

// layout: "classic" (most goods) or "northstar" (clothing, food)
const LISTINGS = [
  {asin: "B0TESTUSA1", title: "Ridge Skillet 10 Inch, Made in USA", brand: "Ridge", seller: "SELLERUS01",
    bullets: ["Seasoned and ready to use", "Made in the USA at our Tennessee foundry since 1896"], rows: [["Manufacturer", "Ridge Forge LLC"]]},
  {asin: "B0TESTUSA2", title: "Hearth Skillet 12 Inch Pre-Seasoned", brand: "Hearth", seller: null,
    bullets: ["Heavy cast iron", "About Hearth: Made in the USA, built to be handed down"], rows: [["Manufacturer", "Hearth Manufacturing Company"]]},
  {asin: "B0TESTLIE1", title: "Eagle Flag 3x5 Ft, Made in USA", brand: "EAGLEDIRECT", seller: "SELLERCN01",
    bullets: ["Bright colors", "American Made quality you can trust"], rows: []},
  {asin: "B0TESTQUA1", layout: "northstar", title: "Trail Socks Merino Crew, Made in USA", brand: "Trail Sock Co", seller: "SELLERUS02",
    bullets: ["Cushioned sole"], facts: [["Fabric type", "80% Merino Wool, 20% Nylon"], ["Origin", "Made in the USA of imported and domestic material."]],
    rows: [["Import Designation", "Made in the USA of imported and domestic material."]]},
  {asin: "B0TESTHED1", layout: "northstar", title: "Warm Socks 3 Pack Thermal", brand: "WARMY", seller: null,
    bullets: ["Soft and warm"], facts: [["Fabric type", "Acrylic"]], rows: [["Import Designation", "Made in the USA or Imported"]]},
  {asin: "B0TESTIMP1", layout: "northstar", title: "Cozy Socks for Winter", brand: "COZYY", seller: "SELLERCN02",
    bullets: ["Imported", "Machine wash"], facts: [["Origin", "Imported"]], rows: [["Import Designation", "Imported"]]},
  {asin: "B0TESTCAM1", title: "Instant Print Camera for Kids", brand: "KIDCAMM", seller: null,
    bullets: ["Prints in a second"], rows: [["Manufacturer", "Shenzhen Example Electronic Technology Co.,Ltd."]]},
  {asin: "B0TESTASM1", title: "Bench Vise 5 Inch, Assembled in USA", brand: "Anvil", seller: null,
    bullets: ["Assembled in USA with global components"], rows: []},
  {asin: "B0TESTPER1", title: "Alpaca Socks Heavyweight, Made in Peru", brand: "Andes", seller: null, bullets: ["Warm"], rows: []},
  {asin: "B0TESTWEA1", title: "Pocket Knife, Designed in California", brand: "Coast", seller: null,
    bullets: ["USA company, ships from our USA warehouse"], rows: []},
  {asin: "B0TESTGONE", title: "Discontinued Lantern", brand: "Gone", gone: true},
  {asin: "B0TESTSIM1", title: "Plain Mug 12 oz", brand: "Mugg", seller: null, bullets: ["Holds coffee"], rows: [],
    carousel: ["Other Brand Mug, Made in USA", "Patriot Mug, American Made"]},
  {asin: "B0TESTHON1", layout: "northstar", title: "Raw Honey 32 oz", brand: "Bee Good", seller: null, bullets: ["Unfiltered"], facts: [],
    rows: [["Country as Labeled", "United States"], ["Region of Origin", "North America"]], detailBullets: [["Manufacturer", "Bee Good Honey Farm"]]},
]

// What the ad strips sell. The search for "scale" gets ADS3 where the other one gets ADS2, which says made in USA.
const SPONSORED = [
  {asin: "B0TESTADS1", title: "Thermal alpaca socks", brand: "COZYY", seller: "SELLERCN02", bullets: ["Imported"], rows: [["Import Designation", "Imported"]]},
  {asin: "B0TESTADS2", title: "Flag socks", brand: "Old Mill", seller: null, bullets: ["Knit and finished by us: made in the USA"], rows: []},
  {asin: "B0TESTADS3", title: "Team socks", brand: "COZYY", seller: "SELLERCN02", bullets: ["Imported"], rows: []},
  {asin: "B0TESTVID1", title: "Video Mug 12 oz", brand: "Trail", seller: "SELLERUS02", bullets: ["Imported"], rows: []},
]
// A search for "scale" finds only goods that say nothing of the USA (as a real one did on 2026-12-20).
const SAYS_NOTHING = ["B0TESTHED1", "B0TESTIMP1", "B0TESTCAM1", "B0TESTWEA1", "B0TESTSIM1"]

const GERMAN_SELLERS = {
  SELLERDE01: {shown: "Klingental Shop", name: "Klingental GmbH", lines: ["Messerweg 3", "Solingen", "42651", "DE"]},
  SELLERIT01: {shown: "Casa Moka", name: "Moka S.r.l.", lines: ["Via Roma 1", "Omegna", "VB", "28887", "IT"]},
  SELLERCN01: SELLERS.SELLERCN01, SELLERCN02: SELLERS.SELLERCN02,
}
const GERMAN = [
  {asin: "B0TESTDE01", title: "Kochmesser 20 cm, Made in Germany", brand: "Klingental", seller: "SELLERDE01", bullets: ["Geschmiedet in unserer Manufaktur in Solingen"]},
  {asin: "B0TESTDE02", title: "Edelstahltopf 24 cm", brand: "Topfgut", bullets: ["F\u00fcr alle Herdarten"], rows: [["Herstellungsland", "Deutschland"]]},
  {asin: "B0TESTDE03", title: "Fahne 90 x 150 cm, Made in Germany", brand: "EAGLEDIRECT", seller: "SELLERCN01", bullets: ["Leuchtende Farben"]},
  {asin: "B0TESTDE04", title: "Werkbank klappbar", brand: "Ambosswerk", bullets: ["In Deutschland montiert aus globalen Bauteilen"]},
  {asin: "B0TESTDE05", title: "Handtuch Set 4-teilig", brand: "Weichzeit", seller: "SELLERDE01", bullets: ["100% Baumwolle"], rows: [["Herkunftsland", "T\u00fcrkei"]]},
  {asin: "B0TESTDE06", title: "Kerzen 4er Set", brand: "Lichterloh", bullets: ["Hergestellt in der EU"]},
  {asin: "B0TESTDE07", title: "Wolldecke 140 x 200 cm", brand: "Almwolle", bullets: ["Warm"], rows: [["Herkunftsland", "\u00d6sterreich"]]},
  {asin: "B0TESTDE08", title: "Espressokocher 6 Tassen, Made in Italy", brand: "Moka", seller: "SELLERIT01"},
  {asin: "B0TESTDE09", title: "Tasse 300 ml", brand: "Becherei", bullets: ["Deutsche Marke, Design aus Berlin"]},
  {asin: "B0TESTDE10", layout: "northstar", title: "Socken 5 Paar", brand: "COZYY", seller: "SELLERCN02", bullets: ["Weich und warm"], rows: [["Import-Angabe", "Imported"]]},
]
const GERMAN_SPONSORED = [
  {asin: "B0TESTDEA1", title: "Thermosocken", brand: "COZYY", seller: "SELLERCN02", rows: [["Herkunftsland", "China"]]},
  {asin: "B0TESTDEA2", title: "Topflappen 2er Set", brand: "Topfgut", bullets: ["Hergestellt in Deutschland"]},
  {asin: "B0TESTDEV1", title: "Videotasse 300 ml", brand: "Becherei"},
]

// Each shop: its goods, what a search finds ([results, the strips' second product]), and what its pages call things.
const AMERICA = {site: "Amazon.com", sellers: SELLERS, goods: LISTINGS.concat(SPONSORED), ad: "B0TESTADS1", video: "B0TESTVID1",
  find: q => /scale/i.test(q) ? [LISTINGS.filter(l => SAYS_NOTHING.includes(l.asin)), "B0TESTADS3"] : [LISTINGS, "B0TESTADS2"],
  sold: "Sold by", by: "Shipper / Seller", about: "About this item", store: b => `Visit the ${b} Store`, results: "Results", hint: "Check each product page for other buying options.", more: "More results",
  seller: "Detailed Seller Information", name: "Business Name", address: "Business Address", extra: [], after: ""}
const GERMANY = {site: "Amazon.de", sellers: GERMAN_SELLERS, goods: GERMAN.concat(GERMAN_SPONSORED), ad: "B0TESTDEA1", video: "B0TESTDEV1",
  find: () => [GERMAN, "B0TESTDEA2"],
  sold: "Verk\u00e4ufer", by: "Versand / Verk\u00e4ufer", about: "Info zu diesem Artikel", store: b => `Besuche den ${b}-Store`, results: "Ergebnisse", hint: "Weitere Kaufoptionen stehen auf der Produktseite.", more: "Weitere Ergebnisse",
  seller: "Detaillierte Verk\u00e4uferinformationen", name: "Gesch\u00e4ftsname", address: "Gesch\u00e4ftsadresse", extra: [["Handelsregisternummer", "HRB 1234"], ["UStID", "DE000000000"]],
  after: "Dieser Verk\u00e4ufer hat sich verpflichtet, nur Produkte anzubieten, die den EU-Vorschriften entsprechen."}

function listingPage(shop, l) {
  const seller = l.seller
    ? `<div id="merchantInfoFeature_feature_div"><span>${shop.sold}</span> <a href='/gp/help/seller/at-a-glance.html/ref=dp_merchant_link?ie=UTF8&amp;seller=${l.seller}&amp;asin=${l.asin}&amp;isAmazonFulfilled=1' id='sellerProfileTriggerId'>${esc(shop.sellers[l.seller].shown)}</a></div>`
    : `<div id="merchantInfoFeature_feature_div"><span>${shop.by}</span> <span>${shop.site}</span></div>`
  const bullets = (l.bullets || []).map(b => `<li><span class="a-list-item"> ${esc(b)} </span></li>`).join("")
  const rows = (l.rows || []).map(([k, v]) => `<tr><th class="a-color-secondary"> ${esc(k)} </th><td class="a-size-base"> ${esc(v)} </td></tr>`).join("")
  const facts = (l.facts || []).map(([k, v]) => `<div class="a-fixed-left-grid product-facts-detail"><div class="a-fixed-left-grid-inner"><div class="a-fixed-left-grid-col a-col-left"><span><span class="a-color-base">${esc(k)}</span></span></div><div class="a-fixed-left-grid-col a-col-right"><span><span class="a-color-base">${esc(v)}</span></span></div></div></div>`).join("")
  const detailBullets = (l.detailBullets || []).map(([k, v]) => `<li><span class="a-list-item"><span class="a-text-bold">${esc(k)} &rlm; : &lrm; </span><span>${esc(v)}</span></span></li>`).join("")
  const carousel = (l.carousel || []).map(t => `<li><a href="/dp/B0TESTADS1">${esc(t)}</a> $9.99</li>`).join("")
  const body = l.layout == "northstar" ? `
    <div id="voyagerNorthstarATF"><div id="productFactsDesktopExpander"><div class="a-section">${facts}</div><h3>${shop.about}</h3><ul>${bullets}</ul></div></div>
    <div id="voyagerNorthstarBTF"><div id="voyagerNorthstarATFData_feature_div"><div id="item_details"><table><tbody>${rows}</tbody></table></div></div></div>
    <div id="detailBulletsWrapper_feature_div"><div id="detailBullets_feature_div"><ul>${detailBullets}</ul></div></div>` : `
    <div id="productOverview_feature_div"><table><tr class="po-brand"><td class="a-span3"><span>Brand</span></td><td class="a-span9"><span>${esc(l.brand)}</span></td></tr></table></div>
    <div id="featurebullets_feature_div"><div id="feature-bullets"><h1>${shop.about}</h1><ul>${bullets}</ul></div></div>
    <div id="productDetails_feature_div"><div id="prodDetails"><table><tbody>${rows}</tbody></table></div></div>
    <div id="productDescription_feature_div"><div id="productDescription"><style>.x{color:red}</style><p>A fine ${esc(l.brand)} product.</p></div></div>`
  return `<!doctype html><html><head><meta charset="utf-8"><title>${shop.site}: ${esc(l.title)}</title><link rel="canonical" href="/x/dp/${l.asin}"></head><body>
<div id="dp"><div id="dp-container"><div id="ppd"><div id="centerCol">
<div id="title_feature_div"><div id="titleSection"><h1 id="title"><span id="productTitle"> ${esc(l.title)} </span></h1></div></div>
<div id="bylineInfo_feature_div"><a id="bylineInfo" href="/stores/x">${esc(shop.store(l.brand))}</a></div>
${body}</div><div id="rightCol">${seller}</div></div>
<div id="sims-sponsoredProducts_feature_div_0"><div id="sp_detail"><ol>${carousel}</ol></div></div>
<input type="hidden" id="ASIN" value="${l.asin}"></div></div></body></html>`
}

function sellerPage(shop, id) {
  const s = shop.sellers[id], line = (label, value) => `<div class="a-row a-spacing-none"><span class="a-text-bold">${label}: </span>${value ? `<span>${esc(value)}</span>` : ""}</div>`
  return `<!doctype html><html><head><meta charset="utf-8"><title>${shop.site} Seller Profile: ${esc(s.shown)}</title></head><body>
<h1 id="seller-name">${esc(s.shown)}</h1>
<div id="page-section-detail-seller-info" class="a-row"><div class="a-box"><div class="a-box-inner">
<div class="a-row a-spacing-small"><h3>${shop.seller}</h3></div>
${line(shop.name, s.name)}${shop.extra.map(x => line(...x)).join("")}${line(shop.address)}
${s.lines.map(x => `<div class="a-row a-spacing-none indent-left"><span>${esc(x)}</span></div>`).join("\n")}
${shop.after && `<div class="a-row a-spacing-top-small"><span>${shop.after}</span></div>`}</div></div></div></body></html>`
}

function card(l, i) {
  // clothing cards put the brand in one h2 and the title in another
  const title = l.layout == "northstar"
    ? `<div data-cy="title-recipe"><h2><span>${esc(l.brand)}</span></h2><a href="/dp/${l.asin}"><h2><span>${esc(l.title)}</span></h2></a></div>`
    : `<div data-cy="title-recipe"><a href="/dp/${l.asin}"><h2><span>${esc(l.title)}</span></h2></a></div>`
  return `<div role="listitem" data-asin="${l.asin}" data-index="${i + 2}" data-component-type="s-search-result" class="s-result-item s-asin"><div class="sg-col-inner">${title}<span class="a-price">$9.99</span></div></div>`
}

// What Amazon sets around the results, as recorded result pages of 2022 to 2026 have it: ad slots above and
// below the list, "More results" as a heading of its own (sometimes two in a row), carousels, page links,
// help. Guessed here: a heading with nothing under it, a video ad without a link, strips that load late, and
// the recommendations at the foot.
const wide = (id, kind, inner, cls = "") => `<div data-asin="" id="${id}" class="a-section a-spacing-none s-result-item s-flex-full-width s-widget s-widget-spacing-large ${cls}"><div cel_widget_id="MAIN-${kind}" class="s-widget-container celwidget slot=MAIN">${inner}</div></div>`
const heading = (id, text, more = "") => wide(id, "MESSAGING", `<span data-component-type="s-messaging-widget-results-header" class="rush-component"><div class="a-section s-messaging-widget-results-header"><div class="s-no-outline"><h2>${text}</h2></div>${more}</div></span><span data-component-type="s-messaging-widget-results-header-accessibility-header" class="rush-component"><div role="list"></div></span>`)
const named = (shop, asin) => esc(shop.goods.find(l => l.asin == asin).title)
const goods = (shop, other) => `<ol><li><a href="/dp/${shop.ad}">${named(shop, shop.ad)}</a></li><li><a href="/sspa/click?ie=UTF8&amp;spc=abc&amp;url=%2FSocks%2Fdp%2F${other}%2Fref%3Dsr"><img alt="${named(shop, other)}"></a></li></ol>`

function resultsPage(shop, q) {
  const [found, other] = shop.find(q), sold = goods(shop, other)
  return `<!doctype html><html><head><meta charset="utf-8"><title>${shop.site} : ${esc(q)}</title><style>.s-asin { min-height: 220px } #s-refinements a { display: block; line-height: 24px }</style></head><body>
<div id="search">
<span data-component-type="s-result-info-bar" class="rush-component"><div id="info-bar">${found.length} results for "${esc(q)}"</div></span>
<span data-component-type="s-top-slot" class="rush-component"><div id="top-ad"><h2>Sponsored</h2><a href="/stores/cozyy">Shop COZYY</a> <a href="/sspa/click?ie=UTF8&amp;url=%252FSocks%252Fdp%252F${shop.ad}%252Fref%253Dsr">${named(shop, shop.ad)}</a></div></span>
<div class="s-desktop-width-max s-desktop-content s-opposite-dir s-wide-grid-style sg-row" style="display:flex;direction:rtl"><div class="sg-col-20-of-24 s-matching-dir sg-col" style="direction:ltr;flex:1;min-width:0"><div class="sg-col-inner">
<span data-component-type="s-search-results" class="rush-component"><div class="s-result-list s-search-results sg-row"><div class="s-border-top-overlap"></div></div>
<div class="s-main-slot s-result-list s-search-results sg-row">
${heading("results-header", shop.results, `<span>${shop.hint}</span>`)}
${wide("ad-strip", "SPONSORED_BRANDS", `<a href="/dp/${shop.ad}">Sponsored: ${named(shop, shop.ad)}</a>`, "AdHolder")}
<div role="listitem" data-asin="" data-component-type="s-search-result" class="s-result-item"></div>
${found.slice(0, 2).map(card).join("\n")}
${wide("carousel", "FEATURED_ASINS_LIST", `<span data-component-type="s-searchgrid-carousel"><h2>Customers frequently viewed</h2>${sold}</span>`)}
${heading("more-1", shop.more)}
${heading("more-2", shop.more)}
${found.slice(2).map((l, i) => card(l, i + 2)).join("\n")}
<div class="s-widget" id="video-ad" data-component-type="s-impression-logger"><h2>Video</h2><video></video><a href="https://aax-us-iad.example/x/c/abc/https://www.amazon.com/Mug/dp/${shop.video}/ref=sbv">${named(shop, shop.video)}</a></div>
<div class="s-widget" id="frame-ad"><iframe title="ad"></iframe></div>
${heading("more-3", shop.more.toUpperCase())}
${wide("related", "TEXT_REFORMULATION", '<h2>Related searches</h2><a href="/s?k=iron+skillet">iron skillet</a>')}
${wide("pager", "PAGINATION", `<div class="s-pagination-container"><a href="/s?k=${encodeURIComponent(q)}&amp;page=2">Next</a></div>`)}
${wide("help", "FEEDBACK", '<h2>Need help?</h2><a href="/gp/help">Visit the help section</a>')}
</div></span>
<span data-component-type="s-bottom-slot" class="rush-component"></span>
</div></div>
<div class="sg-col-4-of-24 s-matching-dir sg-col-4-of-20 sg-col" style="direction:ltr;width:250px"><div class="sg-col-inner" id="left-column"><div class="a-section"><span class="rush-component"><div id="s-refinements" class="a-section a-spacing-none">
${Array.from({length: 30}, (x, i) => `<a href="/s?k=${encodeURIComponent(q)}&amp;rh=${i}">Filter ${i + 1}</a>`).join("")}</div></span></div></div></div></div>
</div>
<div id="rhf"><h2>Related to items you've viewed</h2>${sold}</div>
<script>setTimeout(() => {
  document.querySelector("#related").insertAdjacentHTML("beforebegin", ${JSON.stringify(wide("late-carousel", "LATE", `<h2>Trending now</h2>${sold}`))})
  document.querySelector('[data-component-type="s-bottom-slot"]').innerHTML = ${JSON.stringify(`<div id="late-ad"><h2>Brands related to your search</h2>${sold}</div>`)}
}, 900)</script>
</body></html>`
}

const ROBOT = `<!doctype html><html><head><meta charset="utf-8"><title>Amazon.com</title></head><body>
<p>Enter the characters you see below. Sorry, we just need to make sure you're not a robot.</p>
<form method="get" action="/errors/validateCaptcha"><input name="field-keywords"><button>Continue shopping</button></form></body></html>`

// The page Amazon showed a test browser on 2026-12-20, and an answer that is no listing at all.
const NOTICE = `<!doctype html><html><head><title>Amazon.com</title></head><body><p>Continued access by an unauthorized AI agent violates Amazon's Conditions of Use, to which our customers have agreed.</p><button>Continue</button></body></html>`
const ODD = `<!doctype html><html><head><title>Amazon.com</title></head><body><p>Watch with a trial.</p></body></html>`

// Answers with {origin, asked: [{path, at, cookie, background}], answer: null|ROBOT|NOTICE|ODD, close()}: `answer` is
// what a background request for a listing gets instead of the listing.
function serve() {
  const site = {asked: [], answer: null, delay: 0}
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x"), shop = /^www\.amazon\.de\b/.test(req.headers.host) ? GERMANY : AMERICA
    // a request the page itself made (fetch) says so; one the shopper made by opening a page is a document
    const background = req.headers["sec-fetch-dest"] != "document"
    if (url.pathname != "/favicon.ico") site.asked.push({path: url.pathname + url.search, at: Date.now(), cookie: req.headers.cookie || "", background})
    const send = (code, html) => { res.writeHead(code, {"content-type": "text/html; charset=utf-8", "set-cookie": "session-id=shopper-session; Path=/"}); res.end(html) }
    if (site.delay) await new Promise(r => setTimeout(r, site.delay))
    const dp = /\/dp\/([A-Z0-9]{10})/.exec(url.pathname)
    if (url.pathname == "/s") return send(200, resultsPage(shop, url.searchParams.get("k") || ""))
    if (dp) {
      if (site.answer && background) return send(200, site.answer)
      const l = shop.goods.find(x => x.asin == dp[1])
      return l && !l.gone ? send(200, listingPage(shop, l)) : send(404, "<title>Page Not Found</title>Looking for something?")
    }
    if (/^(\/-\/en)?\/sp$/.test(url.pathname) || url.pathname.includes("/seller/at-a-glance")) {
      const id = url.searchParams.get("seller")
      return shop.sellers[id] ? send(200, sellerPage(shop, id)) : send(404, "no such seller")
    }
    send(404, "not found")
  })
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => {
    site.port = server.address().port
    site.origin = "http://127.0.0.1:" + site.port
    site.close = () => new Promise(r => { server.closeAllConnections(); server.close(r) })
    resolve(site)
  }))
}

module.exports = {serve, LISTINGS, ROBOT, NOTICE, ODD}
