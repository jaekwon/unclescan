// The extension in a real Chrome, against the stand-in store in site.js. No request leaves this machine.
//   xvfb-run -a -s "-screen 0 1500x1200x24" node tests/e2e.js
const {serve, LISTINGS} = require("./site.js")
const {chrome, copyOf, extensionId, waitFor, state, panel, sleep} = require("./rig.js")

const fs = require("node:fs"), path = require("node:path")
const out = path.join(__dirname, "out")
// With UNCLESCAN_SHOTS=1 the run also leaves pictures in tests/out, to look the pages over by eye.
const shot = async (page, name) => { if (!process.env.UNCLESCAN_SHOTS) return; fs.mkdirSync(out, {recursive: true}); await page.bringToFront(); await page.screenshot({path: path.join(out, name + ".png")}) }
let passed = 0, failed = 0
function check(name, ok, detail) {
  ok ? passed++ : failed++
  console.log((ok ? "ok    " : "FAIL  ") + name + (ok || detail === undefined ? "" : "\n        " + JSON.stringify(detail)))
}

;(async () => {
  const site = await serve()
  const dir = copyOf(m => { m.content_scripts[0].matches = [site.origin + "/*"] })
  const {browser, close} = await chrome(dir)
  const N = LISTINGS.length
  const background = (from = 0) => site.asked.slice(from).filter(a => a.background)
  const card = (s, asin) => s.cards.find(c => c.asin == asin) || {}
  const shownOf = s => s.cards.filter(c => c.shown).map(c => c.asin).sort()
  const until = (page, fn, ms) => waitFor(async () => { const s = await state(page); return fn(s) ? s : null }, ms)
  try {
    // ---- a search where no result says made in USA (Jae, 2026-12-20: "i can't find any precision scale. none are made in the USA?") ----
    const none = await browser.newPage()
    await none.goto(site.origin + "/s?k=precision+scale")
    let got = await waitFor(() => none.evaluate(() => { const e = document.querySelector("#unclescan-empty"); return e ? e.innerText.replace(/\s+/g, " ") : null }))
    check("when every result is hidden, the page says so where the results were, and why",
      got.ok && got.value.includes("Uncle Scan hid all 5 results on this page.") && got.value.includes("None of their titles says made in USA") && got.value.includes("for 5 of them the title is all it has read"), got.value)
    let s = await state(none)
    check("the bar no longer says that none are made in USA", s.bar == "Showing 0 of 5: no title says made in USA \u00B7 5 not opened yet", s.bar)
    await shot(none, "results-none-say-usa")
    check("the message sits above the results, not in them", await none.evaluate(() => document.querySelector("#unclescan-empty").nextElementSibling == document.querySelector(".s-main-slot")))
    const ways = await none.evaluate(() => [...document.querySelectorAll("#unclescan-empty .unclescan-way")].map(w => ({text: w.textContent, href: w.getAttribute("href"), title: w.title})))
    check("it offers three ways on: show them, search again with made in usa, read them all",
      ways.length == 3 && ways[0].text == "Show all 5 with their labels" && /k=precision\+scale\+made\+in\+usa/.test(ways[1].href || "") && ways[2].text == "Read all 5 unread" && /Conditions of Use/.test(ways[2].title), ways)
    await none.evaluate(() => document.querySelector("#unclescan-empty button").click())
    got = await until(none, x => x.reveal == "hide them again")
    s = got.value || await state(none)
    check("Show all brings every result back, dimmed and labelled, and the message goes",
      got.ok && s.cards.length == 5 && s.cards.every(c => c.shown && c.dim && c.badge) && await none.evaluate(() => !document.querySelector("#unclescan-empty")), s.cards.map(c => [c.asin, c.shown, c.dim, c.badge]))
    await none.click("#unclescan-bar .unclescan-reveal")
    got = await waitFor(() => none.evaluate(() => !!document.querySelector("#unclescan-empty")))
    check("hiding them again brings the message back", got.ok)
    await none.click('#unclescan-bar [data-mode="all"]')
    got = await until(none, x => x.mode == "all")
    check("with Show all the message is not needed", got.ok && await none.evaluate(() => !document.querySelector("#unclescan-empty")) && got.value.cards.every(c => c.shown && !c.dim))
    await none.click('#unclescan-bar [data-mode="strict"]')
    await until(none, x => x.mode == "strict")
    check("none of it asked the store for anything", site.asked.filter(a => a.background).length == 0, site.asked.filter(a => a.background))
    await none.close()

    // ---- a page of results, nothing read yet ----
    const results = await browser.newPage()
    await results.goto(site.origin + "/s?k=skillet")
    got = await until(results, s => s.bar && s.cards.length == N && s.cards.every(c => c.badge))
    s = got.value || await state(results)
    check("the bar is up and every result carries a label", got.ok, s)
    await sleep(1500)
    check("by default nothing is asked of the store behind the shopper's back", background().length == 0, background())
    check("results whose titles say made in USA are shown", shownOf(s).join() == "B0TESTLIE1,B0TESTQUA1,B0TESTUSA1", shownOf(s))
    check("their labels say it is the title alone", card(s, "B0TESTUSA1").badge.includes("Title says made in USA") && card(s, "B0TESTUSA1").byTitle === true, card(s, "B0TESTUSA1"))
    check("a clothing card's title is read past the brand line", card(s, "B0TESTQUA1").cls == "usa", card(s, "B0TESTQUA1"))
    check("\"Assembled in USA\" is USA in part", card(s, "B0TESTASM1").cls == "qualified" && !card(s, "B0TESTASM1").shown, card(s, "B0TESTASM1"))
    check("\"Made in Peru\" is named as such", card(s, "B0TESTPER1").badge.includes("Made in Peru") && !card(s, "B0TESTPER1").shown, card(s, "B0TESTPER1"))
    check("\"Designed in California\" is no claim", card(s, "B0TESTWEA1").cls == "unstated" && /Designed in California/.test(card(s, "B0TESTWEA1").tip), card(s, "B0TESTWEA1"))
    check("the bar counts them", s.bar == `Showing 3 of ${N}: 3 by title alone`, s.bar)
    check("the ad strip is hidden; the heading and the page links stay", s.seen.ad === false && s.seen.pager === true && s.seen.header === true, s.seen)
    check("it offers the same search with \"made in usa\"", /k=skillet\+made\+in\+usa/.test(s.more || ""), s.more)
    check("it offers to read the unread ones", s.read == `read all ${N} unread`, s.read)
    await shot(results, "results-by-title")

    // ---- the three settings ----
    await results.click('#unclescan-bar [data-mode="lenient"]')
    s = (await until(results, x => x.mode == "lenient")).value
    check("+ USA in part adds the assembled one", shownOf(s).includes("B0TESTASM1") && shownOf(s).length == 4, shownOf(s))
    await results.click('#unclescan-bar [data-mode="all"]')
    s = (await until(results, x => x.mode == "all")).value
    check("Show all hides nothing, the ad strip included", shownOf(s).length == N && s.seen.ad === true && s.reveal == null, {shown: shownOf(s).length, seen: s.seen})
    check("Show all counts every kind", s.bar == `${N} listings: 3 by title alone, 1 in part, 1 imported`, s.bar)
    await results.click('#unclescan-bar [data-mode="strict"]')
    s = (await until(results, x => x.mode == "strict")).value
    check("USA only hides them again", shownOf(s).length == 3, shownOf(s))

    // ---- seeing what was hidden, and why ----
    check("the bar says how many are hidden", s.reveal == `show the ${N - 3} hidden`, s.reveal)
    await results.click("#unclescan-bar .unclescan-reveal")
    s = (await until(results, x => x.reveal == "hide them again")).value
    check("the hidden ones come back, dimmed", shownOf(s).length == N && card(s, "B0TESTPER1").dim && !card(s, "B0TESTUSA1").dim, s && card(s, "B0TESTPER1"))
    await results.click("#unclescan-bar .unclescan-reveal")
    s = (await until(results, x => x.reveal != "hide them again")).value
    check("and go away again", shownOf(s).length == 3, shownOf(s))
    await results.click('[data-asin="B0TESTUSA1"] > .unclescan-badge')
    s = (await until(results, x => card(x, "B0TESTUSA1").lines)).value
    check("a click on a label shows what was read", s && /title: .*Made in USA/.test(card(s, "B0TESTUSA1").lines), s && card(s, "B0TESTUSA1").lines)
    await results.click('[data-asin="B0TESTUSA1"] > .unclescan-badge')
    s = (await until(results, x => !card(x, "B0TESTUSA1").lines)).value
    check("a second click folds it", !!s)

    // ---- a listing he opens ----
    const listing = await browser.newPage()
    let mark = site.asked.length
    await listing.goto(site.origin + "/dp/B0TESTUSA1")
    got = await waitFor(() => panel(listing))
    let p = got.value || {}
    check("the listing's page says what it claims", p.cls == "usa" && p.text.includes("Says made in USA") && /bullet: .*Made in USA at our Tennessee foundry/.test(p.text), p)
    check("the box sits right under the title", p.underTitle === true)
    check("the seller's address is not fetched; a link to it is offered", background(mark).length == 0 && /registered address not read yet/.test(p.text) && p.links.some(l => /seller registered/.test(l.text) && /seller=SELLERUS01/.test(l.href)), {bg: background(mark), p})
    check("it links to the brand's import records and the FTC's cases", p.links.some(l => l.href == "https://www.importyeti.com/search?q=Ridge") && p.links.some(l => l.href.startsWith("https://www.ftc.gov/")), p.links)
    s = (await until(results, x => card(x, "B0TESTUSA1").byTitle === false)).value
    check("the results page now shows the full reading for it", s && card(s, "B0TESTUSA1").badge.includes("Says made in USA") && card(s, "B0TESTUSA1").shown, s && card(s, "B0TESTUSA1"))

    // ---- the seller's page he opens ----
    const sellerTab = await browser.newPage()
    await sellerTab.goto(site.origin + "/sp?seller=SELLERUS01")
    got = await waitFor(() => sellerTab.evaluate(() => { const e = document.querySelector("#unclescan-seller"); return e ? e.textContent : null }))
    check("the seller's page is noted: US", got.ok && /registered in US$/.test(got.value), got.value)
    got = await waitFor(async () => { const x = await panel(listing); return x && /business address in the US/.test(x.text) ? x : null })
    check("the open listing takes the seller in and drops the link", got.ok && !got.value.links.some(l => /seller registered/.test(l.text)), got.value)

    // ---- a "Made in USA" flag from a seller in Shenzhen ----
    await listing.goto(site.origin + "/dp/B0TESTLIE1")
    got = await waitFor(async () => { const x = await panel(listing); return x && x.text.includes("Eagle Flag") ? x : null })
    check("before the seller is known the claim stands", (got.value || {}).cls == "usa" && /registered address not read yet/.test(got.value.text), got.value)
    await sellerTab.goto(site.origin + "/gp/help/seller/at-a-glance.html/ref=dp_merchant_link?ie=UTF8&seller=SELLERCN01&asin=B0TESTLIE1")
    got = await waitFor(async () => { const x = await panel(listing); return x && x.cls == "mixed" ? x : null })
    check("once the seller's address is read: Says USA, but…", got.ok && /Says USA, but/.test(got.value.text) && /business address in CN/.test(got.value.text), got.value || await panel(listing))
    await shot(listing, "listing-says-usa-but")
    s = (await until(results, x => card(x, "B0TESTLIE1").cls == "mixed")).value
    check("and the results page hides it", s && !card(s, "B0TESTLIE1").shown, s && card(s, "B0TESTLIE1"))

    // ---- the other layout, and claims that are not this listing's ----
    await listing.goto(site.origin + "/dp/B0TESTQUA1")
    got = await waitFor(async () => { const x = await panel(listing); return x && x.cls == "qualified" ? x : null })
    check("clothing layout: \"of imported and domestic material\" is USA in part", got.ok && /Import Designation: /.test(got.value.text) && /Origin: /.test(got.value.text), got.value || await panel(listing))
    await listing.goto(site.origin + "/dp/B0TESTHON1")
    got = await waitFor(async () => { const x = await panel(listing); return x && x.cls == "usa" ? x : null })
    check("food layout: Country as Labeled: United States", got.ok && /Country as Labeled/.test(got.value.text), got.value || await panel(listing))
    await listing.goto(site.origin + "/dp/B0TESTSIM1")
    got = await waitFor(async () => { const x = await panel(listing); return x && x.text.includes("Origin not stated") ? x : null })
    check("\"Made in USA\" on the ads around a listing is not its claim", got.ok && got.value.cls == "unstated", got.value || await panel(listing))
    await listing.goto(site.origin + "/dp/B0TESTCAM1")
    got = await waitFor(async () => { const x = await panel(listing); return x && x.cls == "foreign" ? x : null })
    check("a maker named for Shenzhen: Likely imported", got.ok && /Likely imported/.test(got.value.text), got.value || await panel(listing))
    s = (await until(results, x => card(x, "B0TESTHON1").shown && !card(x, "B0TESTQUA1").shown)).value
    check("the results page follows: honey in, socks out", !!s && s.bar == `Showing 2 of ${N}: 2 read as made in USA`, s ? s.bar : await state(results))
    check("still not one background request", background().length == 0, background())

    // ---- reading the rest, on his press ----
    mark = site.asked.length
    await results.bringToFront()
    s = await state(results)
    const unread = +/read all (\d+) unread/.exec(s.read || "")[1]
    await results.click("#unclescan-bar .unclescan-read")
    got = await until(results, x => x.read == null && !/^reading/.test(x.bar || ""), 60000)
    s = got.value || await state(results)
    const asked = background(mark)
    const listings = asked.filter(a => /^\/dp\//.test(a.path))
    check("read all reads each unread listing once", got.ok && listings.length == unread && new Set(listings.map(a => a.path)).size == unread, {unread, asked: asked.map(a => a.path), s: s.bar})
    check("a listing that claims it only in its bullets is found", card(s, "B0TESTUSA2").shown && card(s, "B0TESTUSA2").badge.includes("Says made in USA"), card(s, "B0TESTUSA2"))
    check("a listing the store no longer has is not shown", card(s, "B0TESTGONE").cls == "unstated" && !card(s, "B0TESTGONE").shown, card(s, "B0TESTGONE"))
    check("\"Made in the USA or Imported\" is no claim", card(s, "B0TESTHED1").cls == "unstated" && /or imported/i.test(card(s, "B0TESTHED1").tip), card(s, "B0TESTHED1"))
    check("the bullet \"Imported\" is one", card(s, "B0TESTIMP1").cls == "foreign", card(s, "B0TESTIMP1"))
    const gaps = asked.slice(1).map((a, i) => a.at - asked[i].at)
    check("one request at a time, never two within 300 ms", gaps.every(g => g >= 300), gaps)
    check("background requests go without the shopper's sign-in", asked.every(a => !a.cookie) && site.asked.some(a => !a.background && a.cookie), asked.filter(a => a.cookie))
    check("the bar's count is right", s.bar == `Showing 3 of ${N}: 3 read as made in USA`, s.bar)
    await shot(results, "results-all-read")

    // ---- remembered ----
    mark = site.asked.length
    await results.reload()
    got = await until(results, x => x.bar && x.cards.length == N && x.cards.every(c => c.byTitle === false))
    await sleep(800)
    s = await state(results)
    check("a second visit asks nothing and shows the same", got.ok && background(mark).length == 0 && s.read == null && s.bar == `Showing 3 of ${N}: 3 read as made in USA`, {bar: s.bar, read: s.read, bg: background(mark)})

    // ---- the popup, and a robot check ----
    const popup = await browser.newPage()
    await popup.goto(`chrome-extension://${extensionId(dir)}/popup.html`)
    got = await waitFor(() => popup.evaluate(() => /^Remembers \d+ listing/.test(document.querySelector("#kept").textContent) ? document.querySelector("#kept").textContent : null))
    check("the popup says what is remembered", got.ok && got.value == `Remembers ${N} listings and 2 sellers.`, got.value)
    check("the popup shows USA only and background reading off", await popup.evaluate(() => document.querySelector('#modes .on').dataset.mode == "strict" && !document.querySelector("#auto").checked))
    await shot(popup, "popup")
    await popup.click("#forget")
    got = await waitFor(() => popup.evaluate(() => document.querySelector("#kept").textContent == "Remembers 0 listings and 0 sellers."))
    s = (await until(results, x => x.cards.every(c => c.byTitle))).value
    check("Forget them: the results page falls back to titles", got.ok && !!s && shownOf(s).length == 3 && s.read == `read all ${N} unread`, s && {bar: s.bar, read: s.read})

    site.robot = true
    mark = site.asked.length
    await popup.click("#auto")
    await sleep(1200)
    check("a results page he is not looking at reads nothing", background(mark).length == 0, background(mark).map(a => a.path))
    await results.bringToFront()
    s = (await until(results, x => x.note)).value
    check("background reading on, and the store answers with a robot check: it stops and says so", !!s && /robot check/.test(s.note) && /switched off/.test(s.note), s && s.note)
    await sleep(2500)
    check("it asked once and did not try again", background(mark).length == 1, background(mark).map(a => a.path))
    got = await waitFor(() => popup.evaluate(() => document.querySelector("#auto").checked === false))
    check("the popup's switch is off again", got.ok)
    mark = site.asked.length
    await results.click("#unclescan-bar .unclescan-read")
    await sleep(2500)
    s = await state(results)
    check("his own press still works, and stops at the next robot check", background(mark).length == 1 && /robot check/.test(s.note || ""), {n: background(mark).length, note: s.note})
    site.robot = false

    await popup.bringToFront()
    await popup.click('#modes [data-mode="all"]')
    s = (await until(results, x => x.mode == "all")).value
    check("the popup's Show all reaches the open results page", !!s && shownOf(s).length == N, s && s.mode)
  } catch (err) {
    failed++
    console.log("FAIL  the run broke off: " + (err.stack || err))
  } finally {
    await close()
    await site.close()
  }
  console.log(`\n${passed} passed, ${failed} failed`)
  process.exit(failed ? 1 : 0)
})()
