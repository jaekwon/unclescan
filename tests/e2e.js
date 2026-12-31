// The extension in a real Chrome, against the stand-in store in site.js. No request leaves this machine.
//   xvfb-run -a -s "-screen 0 1500x1200x24" node tests/e2e.js [part ...]
// The parts share nothing (each has its own store and its own Chrome) and run at the same time. Whatever name Chrome
// asks for, www.amazon.de too, is this machine.
const {serve, LISTINGS, ROBOT, NOTICE, ODD} = require("./site.js")
const {chrome, copyOf, extensionId, waitFor, state, panel, sleep} = require("./rig.js")

const fs = require("node:fs"), path = require("node:path")
const out = path.join(__dirname, "out")
const N = LISTINGS.length, ALL = N + 3 // results, and with the three products in the ad strips
const card = (s, asin) => s.cards.find(c => c.asin == asin) || {}
const tile = (s, asin) => s.tiles.find(c => c.asin == asin) || {}
const shownOf = s => s.cards.filter(c => c.shown).map(c => c.asin).sort()
const until = (page, fn, ms) => waitFor(async () => { const s = await state(page); return fn(s) ? s : null }, ms)
const settled = (page, fn, ms) => until(page, fn, ms).then(async r => r.value || await state(page)) // what it came to, or what it is
const labelled = n => s => s.stats && s.cards.length == n && s.tiles.length == 9 && s.cards.concat(s.tiles).every(c => c.badge) // the late strips too
const press = (page, id) => page.click(`#unclescan-side [data-mode="${id}"]`)
const go = (page, opts) => page.click("#unclescan-side .unclescan-go", opts)
const atRest = s => / items on this page$/.test(s.stats || "")
const same = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) == JSON.stringify(Object.entries(b).sort())
// what stands around the results: these stay under a filter, those go when nothing in them passes
const STAY = ["info-bar", "s-refinements", "related", "pager", "help"]
const GO = ["top-ad", "ad-strip", "carousel", "more-1", "more-2", "more-3", "video-ad", "frame-ad", "late-carousel", "late-ad", "rhf"]
const BY_TITLE = {"Title says made in USA": 3, "Title says USA in part": 1, "Made in Peru": 1, "Not checked yet": 11}

const PARTS = {
  // Jae, 2026-12-22: "it filters everything out. also it still shows any 'more results'"; "items seem to disappear
  // even before i click anything?"; "the white space left sidebar larger easier to use"; "imported from where?";
  // "also make it work for sponsored items"
  async search({site, browser, ok, shot, background}) {
    const page = await browser.newPage()
    await page.goto(site.origin + "/s?k=precision+scale")
    let s = await settled(page, labelled(5))
    ok("nothing goes before he presses: results, ad strips and \"More results\" are all there", s.cards.concat(s.tiles).every(c => c.shown && !c.dim) && GO.concat(STAY).every(id => s.seen[id] === true), s.seen)
    ok("every item says it is not checked, sponsored ones too", s.cards.concat(s.tiles).every(c => c.badge == "? Not checked yet \u00B7 check it" && c.byTitle), s.cards.concat(s.tiles).map(c => c.badge))
    ok("the box counts each product once", s.stats == "8 items on this page" && same(s.says, {"Not checked yet": 8}), {stats: s.stats, says: s.says})
    ok("Show all is on, nothing runs and nothing was asked of the store", s.mode == "all" && s.go == null && s.always === false && background().length == 0, s)
    await shot(page, "search-start")

    const at = () => page.evaluate(() => { const r = q => { const b = document.querySelector(q).getBoundingClientRect(); return {left: b.left, top: b.top, width: b.width, bottom: b.bottom} }
      return {side: r("#unclescan-side"), filters: r("#s-refinements"), column: r("#left-column"), buttons: [...document.querySelectorAll("#unclescan-side .unclescan-mode")].map(b => b.offsetHeight)} })
    const fills = p => Math.abs(p.side.left - p.column.left) < 1.5 && Math.abs(p.side.width - p.column.width) < 1.5
    let p = await at()
    ok("the box fills the left column, above Amazon's filters and over none of them", fills(p) && p.side.bottom <= p.filters.top, p)
    ok("its buttons are large", p.buttons.length == 3 && p.buttons.every(h => h >= 48), p.buttons)
    await page.evaluate(() => scrollTo(0, 700))
    p = (await waitFor(async () => { const q = await at(); return Math.abs(q.side.top - 8) < 1 && q })).value || await at()
    ok("scrolled down it stays in view, in the same column", Math.abs(p.side.top - 8) < 1 && fills(p), p)
    await shot(page, "search-scrolled")
    await page.evaluate(() => scrollTo(0, 0))
    p = (await waitFor(async () => { const q = await at(); return q.side.top > 8 && q })).value || await at()
    ok("back at the top it is back in its place", fills(p) && p.side.top > 8 && p.side.bottom <= p.filters.top, p)

    await press(page, "strict")
    s = await settled(page, x => /^Checking: [1-7] of 8 done$/.test(x.stats || ""))
    ok("USA only: it starts to check, counts, and can be stopped", s.mode == "strict" && /^Checking: [1-7] of 8 done$/.test(s.stats) && s.go == "Stop", {stats: s.stats, go: s.go})
    s = await settled(page, x => atRest(x) && x.go == null, 25000)
    ok("none says USA: every result and every sponsored item goes", s.cards.concat(s.tiles).every(c => !c.shown), s.cards.concat(s.tiles).filter(c => c.shown))
    ok("so do \"More results\", ad strips, carousels, video and frames, the late ones too, and a heading over nothing", GO.concat("results-header").every(id => s.seen[id] === false), s.seen)
    ok("Amazon's filters, related searches, page links and help stay", STAY.every(id => s.seen[id] === true), s.seen)
    ok("the box says imported from where", same(s.says, {"Imported, seller in China": 3, "Likely imported, maker in China": 1, "Imported, country not named": 1, "Origin not stated": 3}) && s.hides == "8 hidden now", {says: s.says, hides: s.hides})
    ok("each item was asked for once, and a seller of three of them once", background().length == 10 && background().filter(a => a.path.startsWith("/sp?")).length == 2, background().map(a => a.path))
    ok("the page says that none passes, where the results were", /^None of these 8 items says made in USA\./.test(s.message || "") && await page.evaluate(() => document.querySelector("#unclescan-empty").nextElementSibling == document.querySelector(".s-main-slot")), s.message)
    const ways = await page.evaluate(() => [...document.querySelectorAll("#unclescan-empty .unclescan-way")].map(w => [w.textContent, w.getAttribute("href")]))
    ok("it offers to show them, or to search again with made in usa", ways.length == 2 && ways[0][0] == "Show all 8 with their labels" && /k=precision\+scale\+made\+in\+usa/.test(ways[1][1] || ""), ways)
    await shot(page, "search-none")
    await page.evaluate(() => document.querySelector("#unclescan-empty button").click())
    s = await settled(page, x => x.mode == "all")
    ok("shown again, each with its label, and the message goes", s.cards.concat(s.tiles).every(c => c.shown && !c.dim) && s.message == null && GO.every(id => s.seen[id] === true), s.seen)
    ok("a sponsored item's label says it as a result's does", tile(s, "B0TESTADS1").badge == "\u2715 Imported, seller in China" && card(s, "B0TESTIMP1").badge == "\u2715 Imported, seller in China" && tile(s, "B0TESTVID1").badge == "\u2715 Imported, country not named", s.tiles.map(t => t.badge))
    await shot(page, "search-labelled")
  },

  // One label pressed: that one is checked, and answers there.
  async labels({site, browser, ok, shot, background}) {
    const page = await browser.newPage(), dp = () => background().map(a => a.path.replace(/.*(dp\/|seller=)/, ""))
    const label = (asin, opts) => page.click(`.s-main-slot [data-asin="${asin}"] > .unclescan-badge`, opts)
    await page.goto(site.origin + "/s?k=skillet")
    await settled(page, labelled(N))
    await label("B0TESTSIM1")
    let s = await settled(page, x => card(x, "B0TESTSIM1").byTitle === false)
    await sleep(700)
    ok("a press on a label checks that one and no other", dp().join() == "B0TESTSIM1" && card(s, "B0TESTSIM1").badge == "? Origin not stated", dp())
    ok("and the answer opens under it", /says nothing about where it is made/.test(card(s, "B0TESTSIM1").lines || ""), card(s, "B0TESTSIM1"))
    await label("B0TESTIMP1", {count: 2})
    s = await settled(page, x => /seller in/.test(card(x, "B0TESTIMP1").badge || ""))
    ok("imported from where: its seller is looked up too, and a double press is one press", dp().slice(1).join() == "B0TESTIMP1,SELLERCN02" && card(s, "B0TESTIMP1").badge == "\u2715 Imported, seller in China", dp())
    ok("the answer quotes the listing and the seller's address, and links to the brand's import records", /Import Designation: \u201CImported\u201D/.test(card(s, "B0TESTIMP1").lines || "") && /business address in China/.test(card(s, "B0TESTIMP1").lines) &&
      await page.evaluate(() => document.querySelector('[data-asin="B0TESTIMP1"] .unclescan-lines a').href == "https://www.importyeti.com/search?q=COZYY"), card(s, "B0TESTIMP1").lines)
    await page.click("#carousel li:nth-child(2) > .unclescan-badge")
    s = await settled(page, x => tile(x, "B0TESTADS2").byTitle === false)
    ok("a sponsored item answers the same way, wherever else it stands too", s.tiles.filter(t => t.asin == "B0TESTADS2").length == 3 && s.tiles.filter(t => t.asin == "B0TESTADS2").every(t => t.badge.includes("Says made in USA")), s.tiles)
    await shot(page, "labels")
    await page.click('[data-asin="B0TESTPER1"] > .unclescan-badge')
    s = await settled(page, x => card(x, "B0TESTPER1").lines)
    ok("where the title already says it, the label shows that and asks nothing", /title: .*Made in Peru/.test(card(s, "B0TESTPER1").lines || "") && !dp().includes("B0TESTPER1"), card(s, "B0TESTPER1"))
    await page.click('[data-asin="B0TESTPER1"] > .unclescan-badge')
    ok("a second press folds it", (await until(page, x => !card(x, "B0TESTPER1").lines)).ok)
    ok("nothing on the page went", (await state(page)).cards.every(c => c.shown))
  },

  async titles({site, browser, ok, background}) {
    const page = await browser.newPage()
    await page.goto(site.origin + "/s?k=skillet")
    let s = await settled(page, labelled(N))
    ok("the box counts what the titles say", s.stats == ALL + " items on this page" && same(s.says, BY_TITLE), s.says)
    ok("a title's claim is labelled as the title's", card(s, "B0TESTUSA1").badge.includes("Title says made in USA \u00B7 check it") && card(s, "B0TESTUSA1").byTitle === true, card(s, "B0TESTUSA1"))
    ok("a clothing card's title is read past the brand line", card(s, "B0TESTQUA1").cls == "made", card(s, "B0TESTQUA1"))
    ok("\"Assembled in USA\" is USA in part", card(s, "B0TESTASM1").cls == "part", card(s, "B0TESTASM1"))
    ok("\"Made in Peru\" is named as such", card(s, "B0TESTPER1").badge == "\u2715 Made in Peru", card(s, "B0TESTPER1"))
    ok("\"Designed in California\" settles nothing", /Not checked yet/.test(card(s, "B0TESTWEA1").badge) && /Designed in California/.test(card(s, "B0TESTWEA1").tip), card(s, "B0TESTWEA1"))
    ok("it offers the same search with \"made in usa\"", /k=skillet\+made\+in\+usa/.test(s.more || ""), s.more)
    // Amazon swaps the page's results in place: another product in the same card
    await page.evaluate(() => { const c = document.querySelector('[data-asin="B0TESTSIM1"]'); c.setAttribute("data-asin", "B0TESTNEW1"); c.querySelector("h2 span").textContent = "New Mug, Made in China"; document.querySelector("#related").append(" ") })
    s = await settled(page, x => card(x, "B0TESTNEW1").cls == "foreign")
    ok("a card that gets another product is judged again", card(s, "B0TESTNEW1").badge == "\u2715 Made in China", card(s, "B0TESTNEW1"))
    // a strip that gets a second product: each is labelled, not the strip
    await page.evaluate(() => document.querySelector("#ad-strip .s-widget-container").insertAdjacentHTML("beforeend", ' <a href="/dp/B0TESTADS2">Flag socks</a>'))
    s = await settled(page, x => x.tiles.length == 10)
    ok("a strip that gets a second product has a label on each, none on the strip", await page.evaluate(() => document.querySelectorAll("#ad-strip a > .unclescan-badge").length == 2 && document.querySelectorAll("#ad-strip .unclescan-badge").length == 2), s.tiles.length)
    // the left column drawn anew, as when a filter of Amazon's is pressed
    await page.evaluate(() => { const c = document.querySelector("#left-column"); c.innerHTML = c.querySelector(".a-section").outerHTML })
    ok("a left column drawn anew gets the box back", (await waitFor(() => page.evaluate(() => { const c = document.querySelector("#left-column"); return c.firstElementChild.id == "unclescan-holder" && c.querySelectorAll("#unclescan-side").length == 1 }))).ok)
    await page.evaluate(() => { window.__writes = 0; new MutationObserver(m => { window.__writes += m.length }).observe(document.body, {childList: true, subtree: true}) })
    await sleep(1500)
    ok("a page at rest is left at rest", await page.evaluate(() => window.__writes) == 0, await page.evaluate(() => window.__writes))
    await page.evaluate(() => { document.querySelector(".s-desktop-content").style.transform = "translateZ(0)"; scrollTo(0, 700) })
    const top = () => page.evaluate(() => { const b = document.querySelector("#unclescan-side").getBoundingClientRect(), c = document.querySelector("#left-column").getBoundingClientRect(); return {top: Math.round(b.top), off: Math.round(b.left - c.left), wide: Math.round(b.width - c.width)} })
    ok("it stays in view even where the page moves what is fixed in the column", (await waitFor(async () => { const t = await top(); return t.top == 8 && !t.off && !t.wide })).ok, await top())
    await page.evaluate(() => scrollTo(0, 0))
    ok("and goes back into the column", (await waitFor(() => page.evaluate(() => document.querySelector("#unclescan-holder").contains(document.querySelector("#unclescan-side"))))).ok)
    await page.evaluate(() => document.querySelector("#left-column").remove())
    s = await page.evaluate(() => new Promise(r => setTimeout(() => { const b = document.querySelector("#unclescan-side").getBoundingClientRect(); r({left: b.left, right: b.right, bottom: innerHeight - b.bottom, wide: b.width}) }, 800)))
    ok("without a left column the box stands in the lower left corner", s.left == 12 && s.bottom == 12 && s.wide == 260, s)
    ok("none of it asked the store for anything", background().length == 0, background())
  },

  async listings({site, browser, ok, shot, background}) {
    const results = await browser.newPage()
    await results.goto(site.origin + "/s?k=skillet")
    await until(results, labelled(N))
    const listing = await browser.newPage(), box = fn => waitFor(async () => { const p = await panel(listing); return p && fn(p) ? p : null })
    await listing.goto(site.origin + "/dp/B0TESTUSA1")
    let p = (await box(() => true)).value || {}
    ok("the listing's page says what it claims", p.cls == "made" && p.text.includes("Says made in USA") && /bullet: .*Made in the USA at our Tennessee foundry/.test(p.text), p)
    ok("the box sits right under the title", p.underTitle === true)
    ok("the seller's address is not fetched; a link to it is offered", /registered address not read yet/.test(p.text) && p.links.some(l => /seller registered/.test(l.text) && /seller=SELLERUS01/.test(l.href)), p)
    ok("it links to the brand's import records and the FTC's cases", p.links.some(l => l.href == "https://www.importyeti.com/search?q=Ridge") && p.links.some(l => l.href.startsWith("https://www.ftc.gov/")), p.links)
    let s = await settled(results, x => card(x, "B0TESTUSA1").byTitle === false)
    ok("the results page now shows the full reading for it", card(s, "B0TESTUSA1").badge.includes("Says made in USA"), card(s, "B0TESTUSA1"))

    const seller = await browser.newPage()
    await seller.goto(site.origin + "/sp?seller=SELLERUS01")
    let got = await waitFor(() => seller.evaluate(() => { const e = document.querySelector("#unclescan-seller"); return e ? e.textContent : null }))
    ok("the seller's page is noted: the USA", got.ok && /registered in the USA$/.test(got.value), got.value)
    got = await box(x => /business address in the USA/.test(x.text))
    ok("the open listing takes the seller in and drops the link", got.ok && !got.value.links.some(l => /seller registered/.test(l.text)), got.value)

    // a "Made in USA" flag from a seller in Shenzhen
    await listing.goto(site.origin + "/dp/B0TESTLIE1")
    got = await box(x => x.text.includes("Eagle Flag"))
    ok("before the seller is known the claim stands", got.ok && got.value.cls == "made" && /registered address not read yet/.test(got.value.text), got.value)
    await seller.goto(site.origin + "/gp/help/seller/at-a-glance.html/ref=dp_merchant_link?ie=UTF8&seller=SELLERCN01&asin=B0TESTLIE1")
    got = await box(x => x.cls == "mixed")
    ok("once the seller's address is read: Says USA, but…", got.ok && /Says USA, but/.test(got.value.text) && /business address in China/.test(got.value.text), got.value)
    await shot(listing, "listing-says-usa-but")
    s = await settled(results, x => card(x, "B0TESTLIE1").cls == "mixed")
    ok("and the results page says so too", card(s, "B0TESTLIE1").cls == "mixed", card(s, "B0TESTLIE1"))

    // imported, from a listing that names no country
    await listing.goto(site.origin + "/dp/B0TESTIMP1")
    got = await box(x => x.cls == "foreign")
    ok("a listing that only says Imported: country not named", got.ok && got.value.text.includes("Imported, country not named"), got.value)
    await seller.goto(site.origin + "/sp?seller=SELLERCN02")
    got = await box(x => /seller in China/.test(x.text))
    s = await settled(results, x => /seller in China/.test(card(x, "B0TESTIMP1").badge || ""))
    ok("its seller's page opened: seller in China, there and on the results page", got.ok && /seller in China/.test(card(s, "B0TESTIMP1").badge || ""), {listing: got.value, card: card(s, "B0TESTIMP1")})

    // the other layout, and claims that are not this listing's
    await listing.goto(site.origin + "/dp/B0TESTQUA1")
    got = await box(x => x.cls == "part")
    ok("clothing layout: \"of imported and domestic material\" is USA in part", got.ok && /Import Designation: /.test(got.value.text) && /Origin: /.test(got.value.text), got.value)
    await listing.goto(site.origin + "/dp/B0TESTHON1")
    got = await box(x => x.cls == "made")
    ok("food layout: Country as Labeled: United States", got.ok && /Country as Labeled/.test(got.value.text), got.value)
    await listing.goto(site.origin + "/dp/B0TESTSIM1")
    got = await box(x => x.text.includes("Origin not stated"))
    ok("\"Made in USA\" on the ads around a listing is not its claim", got.ok && got.value.cls == "unstated", got.value)
    await listing.goto(site.origin + "/dp/B0TESTCAM1")
    got = await box(x => x.cls == "foreign")
    ok("a maker named for Shenzhen: Likely imported, maker in China", got.ok && /Likely imported, maker in China/.test(got.value.text), got.value)
    s = await settled(results, x => card(x, "B0TESTCAM1").cls == "foreign")
    ok("the results page follows and hides nothing", s.cards.every(c => c.shown) && same(s.says, {"Says made in USA": 2, "USA in part": 1, "Title says USA in part": 1, "Says USA, but\u2026": 1,
      "Made in Peru": 1, "Imported, seller in China": 1, "Likely imported, maker in China": 1, "Origin not stated": 1, "Not checked yet": 7}), s.says)
    ok("not one background request", background().length == 0, background())
  },

  async checking({site, browser, dir, ok, shot, background}) {
    const page = await browser.newPage()
    await page.goto(site.origin + "/s?k=skillet")
    await until(page, labelled(N))
    await press(page, "strict")
    let s = await settled(page, x => x.cards.filter(c => c.byTitle === false).length >= 2)
    ok("at the press only what a title rules out goes at once; the unread stay until they are read", !card(s, "B0TESTPER1").shown && card(s, "B0TESTHON1").shown && card(s, "B0TESTHON1").badge == "? Waiting to be checked", card(s, "B0TESTHON1"))
    await go(page)
    s = await settled(page, x => /^Check the other \d+$/.test(x.go || ""))
    await sleep(900)
    const paused = background().length
    await sleep(1000)
    ok("Stop stops it, and the unread stay on the page", background().length == paused && paused < 9 && /^Check the other \d+$/.test(s.go || "") && card(await state(page), "B0TESTHON1").shown, {paused, now: background().length, go: s.go})
    await page.click('[data-asin="B0TESTHED1"] > .unclescan-badge')
    s = await settled(page, x => card(x, "B0TESTHED1").byTitle === false)
    ok("one he presses on answers where it stands, though it does not pass", card(s, "B0TESTHED1").shown && card(s, "B0TESTHED1").dim && /or Imported/.test(card(s, "B0TESTHED1").lines || "") && !card(s, "B0TESTHON1").dim, card(s, "B0TESTHED1"))
    const mine = await browser.newPage()
    await page.bringToFront() // a click in a covered tab never lands
    await go(page, {count: 2})
    s = await settled(page, x => /^Checking/.test(x.stats || ""))
    ok("a double press on it starts it, and does not stop it again", /^Checking/.test(s.stats || "") && s.go == "Stop", {stats: s.stats, go: s.go})
    await mine.goto(site.origin + "/dp/B0TESTHON1") // he opens one that is still waiting in line
    await waitFor(() => panel(mine)); await page.bringToFront()
    s = await settled(page, x => atRest(x) && x.go == null, 30000)
    const asked = background(), dp = asked.filter(a => /^\/dp\//.test(a.path)).map(a => a.path.slice(4, 14))
    ok("each item is read once, but not the one whose title says Peru, nor the one he opened himself", dp.length == ALL - 2 && new Set(dp).size == ALL - 2 && !dp.includes("B0TESTPER1") && !dp.includes("B0TESTHON1"), dp)
    ok("titles that claim USA are checked first", dp.filter(a => a != "B0TESTHED1").slice(0, 4).sort().join() == "B0TESTASM1,B0TESTLIE1,B0TESTQUA1,B0TESTUSA1", dp)
    ok("only what says made in USA is left of the results", shownOf(s).join() == "B0TESTHON1,B0TESTUSA1,B0TESTUSA2", shownOf(s))
    ok("and of the sponsored items", s.tiles.filter(t => t.shown).map(t => t.asin).join() == "B0TESTADS2,B0TESTADS2,B0TESTADS2", s.tiles.filter(t => t.shown))
    ok("a strip with one left in it stays; the others go, and \"More results\" too", ["carousel", "late-carousel", "late-ad", "results-header"].every(id => s.seen[id]) && ["top-ad", "ad-strip", "video-ad", "frame-ad", "more-1", "more-2", "more-3", "rhf"].every(id => s.seen[id] === false), s.seen)
    ok("the box counts them, by what they say and from where", same(s.says, {"Says made in USA": 4, "USA in part": 2, "Says USA, but\u2026": 1, "Imported, seller in China": 2, "Made in Peru": 1,
      "Likely imported, maker in China": 1, "Imported, country not named": 1, "Origin not stated": 4}), s.says)
    ok("a claim made only in the bullets is found", card(s, "B0TESTUSA2").badge.includes("Says made in USA"), card(s, "B0TESTUSA2"))
    ok("a listing the store no longer has is not shown", card(s, "B0TESTGONE").cls == "unstated" && !card(s, "B0TESTGONE").shown && /no page for it/.test(card(s, "B0TESTGONE").tip), card(s, "B0TESTGONE"))
    ok("\"Made in the USA or Imported\" is no claim", card(s, "B0TESTHED1").cls == "unstated" && !card(s, "B0TESTHED1").shown, card(s, "B0TESTHED1"))
    const sellers = asked.filter(a => a.path.startsWith("/sp?")).map(a => a.path.slice(-10))
    ok("each seller is asked for once, those of the imported when all is read", sellers.length == 4 && new Set(sellers).size == 4 && asked[asked.length - 1].path.endsWith("SELLERCN02"), sellers)
    const gaps = asked.slice(1).map((a, i) => a.at - asked[i].at)
    ok("one request at a time, sellers' pages too, never two within 300 ms", gaps.every(g => g >= 300), gaps)
    await shot(page, "checking-done")
    await press(page, "lenient")
    s = await settled(page, x => x.mode == "lenient")
    ok("+ USA in part adds those two at once", shownOf(s).join() == "B0TESTASM1,B0TESTHON1,B0TESTQUA1,B0TESTUSA1,B0TESTUSA2" && background().length == asked.length, shownOf(s))

    const mark = site.asked.length
    await page.reload()
    s = await settled(page, x => labelled(N)(x) && !x.says["Not checked yet"])
    ok("a second visit shows everything, with what is remembered", s.cards.every(c => c.shown) && s.mode == "all" && s.says["Says made in USA"] == 4, s.says)
    await press(page, "strict")
    s = await settled(page, x => shownOf(x).length == 3)
    await sleep(800)
    ok("a press then filters at once and asks nothing", background(mark).length == 0 && shownOf(s).length == 3 && s.go == null, {go: s.go, bg: background(mark)})
    ok("what it asks for itself goes without the shopper's sign-in", asked.every(a => !a.cookie) && site.asked.some(a => !a.background && a.cookie), asked.filter(a => a.cookie))

    const popup = await browser.newPage()
    await popup.goto(`chrome-extension://${extensionId(dir)}/popup.html`)
    const kept = text => waitFor(() => popup.evaluate(t => document.querySelector("#kept").textContent == t, text))
    ok("the popup says what is remembered", (await kept(`Remembers ${ALL - 1} listings and 4 sellers.`)).ok, await popup.evaluate(() => document.querySelector("#kept").textContent))
    ok("checking every search is off until it is ticked", await popup.evaluate(() => !document.querySelector("#auto").checked))
    await shot(popup, "popup")
    await popup.click("#forget")
    s = await settled(page, x => same(x.says, BY_TITLE))
    ok("Forget them: the results page falls back to titles", same(s.says, BY_TITLE) && (await kept("Remembers 0 listings and 0 sellers.")).ok, s.says)
  },

  // Jae, 2026-12-31: "can you make it work for europe too? each country."
  async europe({site, browser, dir, ok, shot, background}) {
    const at = (host, path) => `http://www.amazon.${host}:${site.port}${path}`, shop = async path => { const page = await browser.newPage(); await page.goto(at("de", path)); return page }
    const box = page => page.evaluate(() => { const s = document.querySelector("#unclescan-side"); return s && {name: s.querySelector(".unclescan-name").textContent, land: s.querySelector("select").value, buttons: [...s.querySelectorAll(".unclescan-mode b")].map(b => b.textContent)} })
    const pick = (page, code) => page.select("#unclescan-side select", code)
    const page = await shop("/s?k=messer")
    let s = await settled(page, labelled(10))
    let b = await box(page)
    ok("amazon.de looks for Germany, in a box of its own name", b.land == "DE" && b.name == "\u{1F1E9}\u{1F1EA} Onkel Scan" && b.buttons.join() == "Germany only,+ Germany in part,Show all", b)
    ok("titles are judged for Germany", same(s.says, {"Title says made in Germany": 2, "Made in Italy": 1, "Not checked yet": 10}) && /k=messer\+made\+in\+germany/.test(s.more || ""), {says: s.says, more: s.more})
    await shot(page, "europe-start")
    await press(page, "strict")
    s = await settled(page, x => atRest(x) && x.go == null, 25000)
    ok("Germany only: what says so in German stays, results and sponsored", shownOf(s).join() == "B0TESTDE01,B0TESTDE02" && s.tiles.filter(t => t.shown).every(t => t.asin == "B0TESTDEA2"), shownOf(s))
    ok("the rest is told apart: other countries, the EU at large, a German brand, the US listing's \"Imported\"", same(s.says, {"Says made in Germany": 3, "Germany in part": 1, "Says Germany, but\u2026": 1, "Made in Italy": 1, "Made in T\u00fcrkiye": 1,
      "Made in Austria": 1, "Made in China": 1, "Made in the EU, country not named": 1, "Origin not stated": 3}), s.says)
    ok("\"Weitere Ergebnisse\" goes like \"More results\"", ["more-1", "more-2", "more-3"].every(id => s.seen[id] === false) && s.seen["results-header"], s.seen)
    await shot(page, "europe-germany")

    const other = await shop("/s?k=messer") // a second tab, which follows
    await until(other, labelled(10)); await page.bringToFront()
    let mark = site.asked.length
    await pick(page, "AT")
    s = await settled(page, x => x.says["Says made in Austria"])
    await sleep(900)
    b = await box(page)
    ok("Austria picked, which has no Amazon of its own: judged anew at once, and nothing asked", shownOf(s).join() == "B0TESTDE07" && background(mark).length == 0 && b.buttons[0] == "Austria only" && s.says["Made in Germany"] == 4 && s.says["Germany in part"] == 1, {b, says: s.says, asked: background(mark)})
    ok("the other tab follows", (await waitFor(async () => (await box(other)).land == "AT")).ok, await box(other))
    ok("with nothing left it says which country, and offers that search", await pick(page, "PT").then(() => until(page, x => /^None of these 13 items says made in Portugal\./.test(x.message || ""))).then(r => r.ok && /k=messer\+made\+in\+portugal/.test(r.value.more)), (await state(page)).message)
    mark = site.asked.length
    await pick(page, "EUROPE")
    s = await settled(page, x => atRest(x) && x.go == null && x.says["Says made in Italy"], 15000)
    ok("anywhere in Europe: the EU and each country in it count, T\u00fcrkiye and China do not", shownOf(s).join() == "B0TESTDE01,B0TESTDE02,B0TESTDE06,B0TESTDE07,B0TESTDE08", shownOf(s))
    ok("only what that opens up is asked for: the Italian listing and its seller", background(mark).map(a => a.path).join() == "/dp/B0TESTDE08,/sp?seller=SELLERIT01", background(mark).map(a => a.path))
    await shot(page, "europe-anywhere")
    await page.reload()
    ok("the pick is remembered for amazon.de", (await waitFor(async () => (await box(page)).land == "EUROPE")).ok, await box(page))
    await pick(page, "DE")

    const listing = await shop("/dp/B0TESTDE03"), shows = fn => waitFor(async () => { const p = await panel(listing); return p && fn(p) ? p : null })
    let p = await shows(x => /Says Germany, but/.test(x.text))
    ok("a listing's page speaks of Germany; US import records and FTC cases stay in the US", p.ok && p.value.links.map(l => l.text).join() == "Look for ones made in Germany \u2192" && /business address in China/.test(p.value.text), p.value)
    await shot(listing, "europe-listing")
    const seller = await shop("/-/en/sp?seller=SELLERCN02")
    const note = q => waitFor(() => q.evaluate(() => (document.querySelector("#unclescan-seller") || {}).textContent))
    p = await note(seller)
    ok("a seller's page in another language is read: the country is in its address", p.ok && p.value == "Onkel Scan noted: this seller's business is registered in China. A listing of theirs that says \u201cmade in Germany\u201d will be marked \u201cSays Germany, but\u2026\u201d", p.value)
    await seller.goto(at("de", "/sp?seller=SELLERIT01"))
    p = await note(seller)
    ok("a seller elsewhere in Europe is no contradiction", p.ok && p.value == "Onkel Scan noted: this seller's business is registered in Italy", p.value)

    const starts = {com: "USA", "co.uk": "UK", de: "Germany", fr: "France", it: "Italy", es: "Spain", nl: "Netherlands", se: "Sweden", pl: "Poland", "com.be": "Belgium", ie: "Ireland", "com.tr": "T\u00fcrkiye"}
    const got = Object.fromEntries(await Promise.all(Object.keys(starts).map(async host => {
      const tab = await browser.newPage()
      await tab.goto(at(host, "/s?k=mug"))
      return [host, ((await waitFor(() => box(tab), 25000)).value || {}).buttons]
    })))
    ok("each store starts with its own country", Object.entries(starts).every(([host, name]) => got[host] && got[host][0] == name + " only"), got)
  },

  async refusals({site, browser, dir, ok, shot, background}) {
    const open = async q => { const page = await browser.newPage(); await page.goto(site.origin + "/s?k=" + q); await until(page, x => x.stats && x.tiles.length == 9 && x.cards.every(c => c.badge)); return page }
    const always = page => page.click("#unclescan-side .unclescan-always input")
    const remembered = page => page.evaluate(() => document.querySelectorAll(".unclescan-badge:not(.unclescan-by-title)").length)
    for (const [name, answer] of [["a robot check", ROBOT], ["the AI agent notice", NOTICE]]) {
      site.answer = answer
      const page = await open("skillet"), mark = site.asked.length
      await always(page)
      let s = await settled(page, x => /robot check\. Stopped/.test(x.note || ""))
      await sleep(1500)
      ok(`every search, and ${name} comes: it asks once, stops, says so and unticks itself`, background(mark).length == 1 && /switched off/.test(s.note || "") && (await state(page)).always === false, {n: background(mark).length, note: s.note})
      s = await state(page)
      ok(`after ${name} nothing is hidden for it or remembered of it`, shownOf(s).length == N - 2 && await remembered(page) == 0, {shown: shownOf(s).length})
      const again = site.asked.length
      await go(page); await sleep(1500)
      ok("his own press asks again, once", background(again).length == 1, background(again).map(a => a.path))
      await page.close()
    }
    site.answer = ODD
    let page = await open("scale"), mark = site.asked.length
    await press(page, "strict")
    let s = await settled(page, x => /Three in a row/.test(x.note || ""))
    await sleep(1200)
    ok("three answers that are no listings: it stops", background(mark).length == 3 && /not a listing/.test(s.note || ""), {n: background(mark).length, note: s.note})
    s = await state(page)
    ok("those stay on the page, marked, and are not remembered", shownOf(s).length == 5 && s.cards.concat(s.tiles).some(c => c.badge == "? Could not be checked \u00B7 try again") && same(s.says, {"Not checked yet": 5, "Could not be checked": 3}) && await remembered(page) == 0, s.says)
    await shot(page, "refusals-odd")

    site.answer = null
    await always(page)
    s = await settled(page, x => atRest(x) && x.go == null, 20000)
    ok("ticked, it checks the page it is ticked on, the failed ones too", shownOf(s).length == 0 && s.always === true && s.note == null && /None of these 8/.test(s.message || ""), {says: s.says, note: s.note})
    ok("the risk stands beside the box", await page.evaluate(() => /Conditions of Use forbid automated tools/.test(document.querySelector("#unclescan-side .unclescan-fine").innerText)))
    mark = site.asked.length
    const next = await open("skillet")
    s = await settled(next, x => /^Checking/.test(x.stats || ""))
    ok("the next search starts by itself, with the filter picked last", /^Checking/.test(s.stats || "") && s.mode == "strict" && background(mark).length > 0, {stats: s.stats, mode: s.mode})
    await page.bringToFront(); await sleep(900)
    const away = site.asked.length
    await sleep(1200)
    ok("but only while he looks at it", site.asked.length == away, {meanwhile: site.asked.length - away})
    await next.bringToFront()
    const popup = await browser.newPage()
    await popup.goto(`chrome-extension://${extensionId(dir)}/popup.html`)
    ok("the popup's switch follows the box's", (await waitFor(() => popup.evaluate(() => document.querySelector("#auto").checked))).ok)
    await popup.click("#auto")
    ok("and the box's follows the popup's", (await until(next, x => x.always === false && !/^Checking/.test(x.stats || ""))).ok)
  },
}

async function run(name) {
  const lines = [], count = {passed: 0, failed: 0}, t0 = Date.now()
  const ok = (what, good, detail) => {
    good ? count.passed++ : count.failed++
    lines.push((good ? "ok    " : "FAIL  ") + what + (good || detail === undefined ? "" : "\n        " + JSON.stringify(detail)))
  }
  const site = await serve(), dir = copyOf(m => { const c = m.content_scripts[0]; c.matches = c.matches.map(x => x.replace("https:", "http:")).concat(site.origin + "/*") })
  const {browser, close} = await chrome(dir, {args: ["--host-resolver-rules=MAP * 127.0.0.1"]})
  const background = (from = 0) => site.asked.slice(from).filter(a => a.background)
  // With UNCLESCAN_SHOTS=1 the run also leaves pictures in tests/out, to look the pages over by eye.
  const shot = async (page, file) => { if (!process.env.UNCLESCAN_SHOTS) return; fs.mkdirSync(out, {recursive: true}); await page.bringToFront(); await page.screenshot({path: path.join(out, file + ".png")}) }
  try { await PARTS[name]({site, browser, dir, ok, shot, background}) } catch (err) { ok("the part ran to its end", false, err.stack || String(err)) }
  await close(); await site.close()
  console.log(`\n== ${name} (${Math.round((Date.now() - t0) / 1000)} s)\n` + lines.join("\n"))
  return count
}

const wanted = process.argv.slice(2)
Promise.all((wanted.length ? wanted : Object.keys(PARTS)).map(run)).then(counts => {
  const sum = key => counts.reduce((a, c) => a + c[key], 0)
  console.log(`\n${sum("passed")} passed, ${sum("failed")} failed`)
  process.exit(sum("failed") ? 1 : 0)
})
