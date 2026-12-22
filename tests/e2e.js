// The extension in a real Chrome, against the stand-in store in site.js. No request leaves this machine.
//   xvfb-run -a -s "-screen 0 1500x1200x24" node tests/e2e.js [part ...]
// The parts share nothing (each has its own store and its own Chrome) and run at the same time.
const {serve, LISTINGS, ROBOT, NOTICE, ODD} = require("./site.js")
const {chrome, copyOf, extensionId, waitFor, state, panel, sleep} = require("./rig.js")

const fs = require("node:fs"), path = require("node:path")
const out = path.join(__dirname, "out")
const N = LISTINGS.length
const card = (s, asin) => s.cards.find(c => c.asin == asin) || {}
const shownOf = s => s.cards.filter(c => c.shown).map(c => c.asin).sort()
const until = (page, fn, ms) => waitFor(async () => { const s = await state(page); return fn(s) ? s : null }, ms)
const labelled = n => s => s.bar && s.cards.length == n && s.cards.every(c => c.badge)
const message = page => page.evaluate(() => { const e = document.querySelector("#unclescan-empty"); return e ? e.innerText.replace(/\s+/g, " ") : null })
const mode = (page, id) => page.click(`#unclescan-bar [data-mode="${id}"]`).then(() => until(page, s => s.mode == id)).then(r => r.value)
const check = page => page.click("#unclescan-bar .unclescan-read")
// what stands around the results: these stay under a filter, those go
const STAY = ["info-bar", "s-refinements", "results-header", "related", "pager", "help"]
const GO = ["top-ad", "ad-strip", "carousel", "more-1", "more-2", "more-3", "video-ad", "late-carousel", "late-ad", "rhf"]
// by title alone: three say USA, one says assembled, one says Peru, eight say nothing
const BY_TITLE = `${N} results: 3 say made in USA (by title) \u00B7 1 in part \u00B7 1 imported \u00B7 8 not checked yet`

const PARTS = {
  // Jae, 2026-12-22: "it filters everything out. also it still shows any 'more results'"
  async search({site, browser, ok, shot, background}) {
    const page = await browser.newPage()
    await page.goto(site.origin + "/s?k=precision+scale")
    let s = (await until(page, labelled(5))).value || await state(page)
    ok("results nobody has checked stay on the page", shownOf(s).length == 5 && s.cards.every(c => !c.dim), s.cards)
    ok("and say so", s.cards.every(c => c.badge == "? Not checked yet" && c.byTitle) && s.bar == "5 results: 5 not checked yet", s.bar)
    ok("so there is no \"none\" message", await message(page) == null)
    await waitFor(() => page.evaluate(() => !!document.querySelector("#late-ad")))
    s = (await until(page, x => x.seen["late-ad"] === false && x.seen["late-carousel"] === false)).value || await state(page)
    ok("\"More results\", ad strips and carousels are gone, the late ones too", GO.every(id => s.seen[id] === false), s.seen)
    ok("the first heading, related searches, page links and help stay", STAY.every(id => s.seen[id] === true), s.seen)
    ok("nothing was asked of the store", background().length == 0, background())
    await shot(page, "search-unchecked")
    s = await mode(page, "all")
    ok("Show all brings all of it back", GO.concat(STAY).every(id => s.seen[id] === true), s.seen)
    await mode(page, "strict")

    await check(page)
    s = (await until(page, x => /^5 results: none/.test(x.bar || ""), 20000)).value || await state(page)
    ok("checked, and none says USA: all are hidden", shownOf(s).length == 0 && s.bar == "5 results: none says made in USA \u00B7 2 imported \u00B7 3 don't say", {bar: s.bar, shown: shownOf(s)})
    ok("the page says so, with the count", /^None of these 5 results says made in USA\. 2 imported \u00B7 3 don't say\./.test(await message(page) || ""), await message(page))
    ok("no heading is left over nothing", s.seen["results-header"] === false && GO.every(id => s.seen[id] === false) && s.seen.pager && s.seen.related, s.seen)
    ok("the message sits where the results were", await page.evaluate(() => document.querySelector("#unclescan-empty").nextElementSibling == document.querySelector(".s-main-slot")))
    const ways = await page.evaluate(() => [...document.querySelectorAll("#unclescan-empty .unclescan-way")].map(w => [w.textContent, w.getAttribute("href")]))
    ok("it offers to show them, or to search again with made in usa", ways.length == 2 && ways[0][0] == "Show all 5 with their labels" && /k=precision\+scale\+made\+in\+usa/.test(ways[1][1] || ""), ways)
    await shot(page, "search-none")
    await page.evaluate(() => document.querySelector("#unclescan-empty button").click())
    s = (await until(page, x => x.reveal == "hide them again")).value || await state(page)
    ok("shown again they are dimmed and labelled, and the message goes", s.cards.every(c => c.shown && c.dim && c.badge) && await message(page) == null, s.cards)
    await page.click("#unclescan-bar .unclescan-reveal")
    ok("hiding them again brings the message back", (await waitFor(() => message(page))).ok)
  },

  async filters({site, browser, ok, shot, background}) {
    const page = await browser.newPage()
    await page.goto(site.origin + "/s?k=skillet")
    let s = (await until(page, labelled(N))).value || await state(page)
    ok("USA only hides what a title rules out, and nothing else", s.cards.filter(c => !c.shown).map(c => c.asin).sort().join() == "B0TESTASM1,B0TESTPER1", shownOf(s))
    ok("the bar counts every kind", s.bar == BY_TITLE, s.bar)
    ok("a title's claim is labelled as the title's", card(s, "B0TESTUSA1").badge.includes("Title says made in USA") && card(s, "B0TESTUSA1").byTitle === true, card(s, "B0TESTUSA1"))
    ok("a clothing card's title is read past the brand line", card(s, "B0TESTQUA1").cls == "usa", card(s, "B0TESTQUA1"))
    ok("\"Assembled in USA\" is USA in part", card(s, "B0TESTASM1").cls == "qualified", card(s, "B0TESTASM1"))
    ok("\"Made in Peru\" is named as such", card(s, "B0TESTPER1").badge.includes("Made in Peru"), card(s, "B0TESTPER1"))
    ok("\"Designed in California\" settles nothing", card(s, "B0TESTWEA1").shown && card(s, "B0TESTWEA1").badge == "? Not checked yet" && /Designed in California/.test(card(s, "B0TESTWEA1").tip), card(s, "B0TESTWEA1"))
    ok("it offers the same search with \"made in usa\"", /k=skillet\+made\+in\+usa/.test(s.more || ""), s.more)
    ok("it offers to check, and \"always\" is not ticked", s.read == "check all" && s.always === false, {read: s.read, always: s.always})
    await shot(page, "filters-by-title")
    s = await mode(page, "lenient")
    ok("+ USA in part adds the assembled one", shownOf(s).length == N - 1 && card(s, "B0TESTASM1").shown, shownOf(s))
    s = await mode(page, "all")
    ok("Show all hides nothing", shownOf(s).length == N && s.reveal == null, shownOf(s))
    s = await mode(page, "strict")
    ok("the bar says how many are hidden", s.reveal == "show the 2 hidden", s.reveal)
    await page.click("#unclescan-bar .unclescan-reveal")
    s = (await until(page, x => x.reveal == "hide them again")).value
    ok("the hidden ones come back, dimmed", s && shownOf(s).length == N && card(s, "B0TESTPER1").dim && !card(s, "B0TESTUSA1").dim && !card(s, "B0TESTSIM1").dim, s && s.cards)
    await page.click("#unclescan-bar .unclescan-reveal")
    s = (await until(page, x => x.reveal != "hide them again")).value
    ok("and go away again", s && shownOf(s).length == N - 2, s && shownOf(s))
    await page.click('[data-asin="B0TESTUSA1"] > .unclescan-badge')
    s = (await until(page, x => card(x, "B0TESTUSA1").lines)).value
    ok("a click on a label shows what was read", s && /title: .*Made in USA/.test(card(s, "B0TESTUSA1").lines), s && card(s, "B0TESTUSA1").lines)
    await page.click('[data-asin="B0TESTUSA1"] > .unclescan-badge')
    ok("a second click folds it", (await until(page, x => !card(x, "B0TESTUSA1").lines)).ok)
    await page.click('[data-asin="B0TESTSIM1"] > .unclescan-badge')
    s = (await until(page, x => card(x, "B0TESTSIM1").lines)).value
    ok("on an unchecked one it says what was not read", s && /title does not say/.test(card(s, "B0TESTSIM1").lines), s && card(s, "B0TESTSIM1").lines)
    // Amazon swaps the page's results in place: another product in the same card
    await page.evaluate(() => { const c = document.querySelector('[data-asin="B0TESTSIM1"]'); c.setAttribute("data-asin", "B0TESTNEW1"); c.querySelector("h2 span").textContent = "New Mug, Made in China"; document.querySelector("#related").append(" ") })
    s = (await until(page, x => card(x, "B0TESTNEW1").cls == "foreign")).value
    ok("a card that gets another product is judged again", s && !card(s, "B0TESTNEW1").shown && card(s, "B0TESTNEW1").badge.includes("Made in China"), s && card(s, "B0TESTNEW1"))
    await page.evaluate(() => { window.__writes = 0; new MutationObserver(m => { window.__writes += m.length }).observe(document.body, {childList: true, subtree: true}) })
    await sleep(1500)
    ok("a page at rest is left at rest", await page.evaluate(() => window.__writes) == 0, await page.evaluate(() => window.__writes))
    ok("none of it asked the store for anything", background().length == 0, background())
  },

  async listings({site, browser, ok, shot, background}) {
    const results = await browser.newPage()
    await results.goto(site.origin + "/s?k=skillet")
    await until(results, labelled(N))
    const listing = await browser.newPage(), box = fn => waitFor(async () => { const p = await panel(listing); return p && fn(p) ? p : null })
    await listing.goto(site.origin + "/dp/B0TESTUSA1")
    let p = (await box(() => true)).value || {}
    ok("the listing's page says what it claims", p.cls == "usa" && p.text.includes("Says made in USA") && /bullet: .*Made in USA at our Tennessee foundry/.test(p.text), p)
    ok("the box sits right under the title", p.underTitle === true)
    ok("the seller's address is not fetched; a link to it is offered", /registered address not read yet/.test(p.text) && p.links.some(l => /seller registered/.test(l.text) && /seller=SELLERUS01/.test(l.href)), p)
    ok("it links to the brand's import records and the FTC's cases", p.links.some(l => l.href == "https://www.importyeti.com/search?q=Ridge") && p.links.some(l => l.href.startsWith("https://www.ftc.gov/")), p.links)
    let s = (await until(results, x => card(x, "B0TESTUSA1").byTitle === false)).value
    ok("the results page now shows the full reading for it", s && card(s, "B0TESTUSA1").badge.includes("Says made in USA") && card(s, "B0TESTUSA1").shown, s && card(s, "B0TESTUSA1"))

    const seller = await browser.newPage()
    await seller.goto(site.origin + "/sp?seller=SELLERUS01")
    let got = await waitFor(() => seller.evaluate(() => { const e = document.querySelector("#unclescan-seller"); return e ? e.textContent : null }))
    ok("the seller's page is noted: US", got.ok && /registered in US$/.test(got.value), got.value)
    got = await box(x => /business address in the US/.test(x.text))
    ok("the open listing takes the seller in and drops the link", got.ok && !got.value.links.some(l => /seller registered/.test(l.text)), got.value)

    // a "Made in USA" flag from a seller in Shenzhen
    await listing.goto(site.origin + "/dp/B0TESTLIE1")
    got = await box(x => x.text.includes("Eagle Flag"))
    ok("before the seller is known the claim stands", got.ok && got.value.cls == "usa" && /registered address not read yet/.test(got.value.text), got.value)
    await seller.goto(site.origin + "/gp/help/seller/at-a-glance.html/ref=dp_merchant_link?ie=UTF8&seller=SELLERCN01&asin=B0TESTLIE1")
    got = await box(x => x.cls == "mixed")
    ok("once the seller's address is read: Says USA, but…", got.ok && /Says USA, but/.test(got.value.text) && /business address in CN/.test(got.value.text), got.value)
    await shot(listing, "listing-says-usa-but")
    s = (await until(results, x => card(x, "B0TESTLIE1").cls == "mixed")).value
    ok("and the results page hides it", s && !card(s, "B0TESTLIE1").shown, s && card(s, "B0TESTLIE1"))

    // the other layout, and claims that are not this listing's
    await listing.goto(site.origin + "/dp/B0TESTQUA1")
    got = await box(x => x.cls == "qualified")
    ok("clothing layout: \"of imported and domestic material\" is USA in part", got.ok && /Import Designation: /.test(got.value.text) && /Origin: /.test(got.value.text), got.value)
    await listing.goto(site.origin + "/dp/B0TESTHON1")
    got = await box(x => x.cls == "usa")
    ok("food layout: Country as Labeled: United States", got.ok && /Country as Labeled/.test(got.value.text), got.value)
    await listing.goto(site.origin + "/dp/B0TESTSIM1")
    got = await box(x => x.text.includes("Origin not stated"))
    ok("\"Made in USA\" on the ads around a listing is not its claim", got.ok && got.value.cls == "unstated", got.value)
    await listing.goto(site.origin + "/dp/B0TESTCAM1")
    got = await box(x => x.cls == "foreign")
    ok("a maker named for Shenzhen: Likely imported", got.ok && /Likely imported/.test(got.value.text), got.value)
    s = (await until(results, x => card(x, "B0TESTCAM1").cls == "foreign")).value || await state(results)
    ok("the results page follows: honey stays; socks, mug and camera go; the unread stay",
      card(s, "B0TESTHON1").shown && ["B0TESTQUA1", "B0TESTSIM1", "B0TESTCAM1"].every(a => !card(s, a).shown) && card(s, "B0TESTUSA2").shown, shownOf(s))
    ok("and counts them", s.bar == `${N} results: 2 say made in USA \u00B7 2 in part \u00B7 1 contradicts itself \u00B7 2 imported \u00B7 1 doesn't say \u00B7 5 not checked yet`, s.bar)
    ok("not one background request", background().length == 0, background())
  },

  async checking({site, browser, dir, ok, shot, background}) {
    const page = await browser.newPage()
    await page.goto(site.origin + "/s?k=skillet")
    await until(page, labelled(N))
    await check(page)
    let s = (await until(page, x => x.cards.filter(c => c.byTitle === false).length >= 2)).value || await state(page)
    ok("while it checks it says so and can be stopped", /^Checking, \d+ of 13 done: /.test(s.bar || "") && s.read == "stop checking", {bar: s.bar, read: s.read})
    await check(page)
    s = (await until(page, x => x.read == "check the rest")).value || await state(page)
    await sleep(900)
    const paused = background().length
    await sleep(1000)
    ok("stop stops it, and the unread stay on the page", background().length == paused && paused < 9 && s.read == "check the rest" && card(await state(page), "B0TESTHON1").shown, {paused, now: background().length, read: s.read})
    const mine = await browser.newPage()
    await page.bringToFront() // a click in a covered tab never lands
    await check(page)
    await mine.goto(site.origin + "/dp/B0TESTHON1") // he opens one that is still waiting in line
    await waitFor(() => panel(mine)); await page.bringToFront()
    s = (await until(page, x => x.read == null && !/^Checking/.test(x.bar || ""), 30000)).value || await state(page)
    const asked = background(), dp = asked.filter(a => /^\/dp\//.test(a.path)).map(a => a.path.slice(4, 14))
    ok("each listing is read once, but not the one whose title says Peru, nor the one he opened himself", dp.length == N - 2 && new Set(dp).size == N - 2 && !dp.includes("B0TESTPER1") && !dp.includes("B0TESTHON1"), dp)
    ok("titles that claim USA are checked first", dp.slice(0, 4).sort().join() == "B0TESTASM1,B0TESTLIE1,B0TESTQUA1,B0TESTUSA1", dp)
    ok("only what says made in USA is left", shownOf(s).join() == "B0TESTHON1,B0TESTUSA1,B0TESTUSA2", shownOf(s))
    ok("the bar's count is right", s.bar == `${N} results: 3 say made in USA \u00B7 2 in part \u00B7 1 contradicts itself \u00B7 3 imported \u00B7 4 don't say`, s.bar)
    ok("a claim made only in the bullets is found", card(s, "B0TESTUSA2").badge.includes("Says made in USA"), card(s, "B0TESTUSA2"))
    ok("a listing the store no longer has is not shown", card(s, "B0TESTGONE").cls == "unstated" && !card(s, "B0TESTGONE").shown, card(s, "B0TESTGONE"))
    ok("\"Made in the USA or Imported\" is no claim", card(s, "B0TESTHED1").cls == "unstated" && /or imported/i.test(card(s, "B0TESTHED1").tip), card(s, "B0TESTHED1"))
    ok("the bullet \"Imported\" is one", card(s, "B0TESTIMP1").cls == "foreign", card(s, "B0TESTIMP1"))
    const gaps = asked.slice(1).map((a, i) => a.at - asked[i].at)
    ok("one request at a time, sellers' pages too, never two within 300 ms", gaps.every(g => g >= 300), gaps)
    await shot(page, "checking-done")

    const mark = site.asked.length
    await page.reload()
    s = (await until(page, x => labelled(N)(x) && x.read == null)).value || await state(page)
    await sleep(800)
    ok("a second visit asks nothing and shows the same", background(mark).length == 0 && shownOf(s).length == 3, {bar: s.bar, read: s.read, bg: background(mark)})
    ok("what it asks for itself goes without the shopper's sign-in", asked.every(a => !a.cookie) && site.asked.some(a => !a.background && a.cookie), asked.filter(a => a.cookie))

    const popup = await browser.newPage()
    await popup.goto(`chrome-extension://${extensionId(dir)}/popup.html`)
    const kept = text => waitFor(() => popup.evaluate(t => document.querySelector("#kept").textContent == t, text))
    ok("the popup says what is remembered", (await kept(`Remembers ${N - 1} listings and 3 sellers.`)).ok, await popup.evaluate(() => document.querySelector("#kept").textContent))
    ok("the popup shows USA only, and checking by itself off", await popup.evaluate(() => document.querySelector("#modes .on").dataset.mode == "strict" && !document.querySelector("#auto").checked))
    await shot(popup, "popup")
    await popup.click("#forget")
    s = (await until(page, x => x.bar == BY_TITLE)).value
    ok("Forget them: the results page falls back to titles", !!s && shownOf(s).length == N - 2 && s.read == "check all" && (await kept("Remembers 0 listings and 0 sellers.")).ok, s && s.bar)
    await popup.click('#modes [data-mode="all"]')
    ok("the popup's Show all reaches the open results page", (await until(page, x => x.mode == "all" && shownOf(x).length == N)).ok)
  },

  async refusals({site, browser, dir, ok, shot, background}) {
    const open = async q => { const page = await browser.newPage(); await page.goto(site.origin + "/s?k=" + q); await until(page, x => x.bar && x.cards.every(c => c.badge)); return page }
    const always = page => page.click("#unclescan-bar .unclescan-always input")
    const remembered = page => page.evaluate(() => document.querySelectorAll(".unclescan-badge:not(.unclescan-by-title)").length)
    for (const [name, answer] of [["a robot check", ROBOT], ["the AI agent notice", NOTICE]]) {
      site.answer = answer
      const page = await open("skillet"), mark = site.asked.length
      await always(page)
      let s = (await until(page, x => /robot check/.test(x.note || "") && /Stopped/.test(x.note))).value || await state(page)
      await sleep(1500)
      ok(`always, and ${name} comes: it asks once, stops, says so and unticks itself`, background(mark).length == 1 && /switched off/.test(s.note || "") && (await state(page)).always === false, {n: background(mark).length, note: s.note})
      s = await state(page)
      ok(`after ${name} nothing is hidden for it or remembered of it`, shownOf(s).length == N - 2 && await remembered(page) == 0, {shown: shownOf(s).length})
      const again = site.asked.length
      await check(page); await sleep(1500)
      ok("his own press asks again, once", background(again).length == 1, background(again).map(a => a.path))
      await page.close()
    }
    site.answer = ODD
    let page = await open("scale"), mark = site.asked.length
    await check(page)
    let s = (await until(page, x => /Three in a row/.test(x.note || ""))).value || await state(page)
    await sleep(1200)
    ok("three answers that are no listings: it stops", background(mark).length == 3 && /not a listing/.test(s.note || ""), {n: background(mark).length, note: s.note})
    s = await state(page)
    ok("those stay on the page, marked, and are not remembered", shownOf(s).length == 5 && s.cards.filter(c => c.badge == "? Could not be checked").length == 3 && s.bar == "5 results: 2 not checked yet \u00B7 3 could not be checked", {bar: s.bar, cards: s.cards.map(c => c.badge)})
    await shot(page, "refusals-odd")

    site.answer = null
    await always(page)
    s = (await until(page, x => /none says made in USA/.test(x.bar || ""), 15000)).value || await state(page)
    ok("always checks the page it is ticked on, the failed ones too, and names the risk", shownOf(s).length == 0 && s.always === true && /Conditions of Use/.test(s.note || ""), {bar: s.bar, note: s.note})
    mark = site.asked.length
    const next = await open("skillet")
    await until(next, x => /^Checking/.test(x.bar || ""))
    await page.bringToFront(); await sleep(900)
    const away = site.asked.length
    await sleep(1200)
    ok("the next search is checked without a press, but only while he looks at it", background(mark).length > 0 && site.asked.length == away, {asked: background(mark).length, meanwhile: site.asked.length - away})
    await next.bringToFront()
    const popup = await browser.newPage()
    await popup.goto(`chrome-extension://${extensionId(dir)}/popup.html`)
    ok("the popup's switch follows the bar's", (await waitFor(() => popup.evaluate(() => document.querySelector("#auto").checked))).ok)
    await popup.click("#auto")
    ok("and the bar's follows the popup's", (await until(next, x => x.always === false && !/^Checking/.test(x.bar || ""))).ok)
  },
}

async function run(name) {
  const lines = [], count = {passed: 0, failed: 0}, t0 = Date.now()
  const ok = (what, good, detail) => {
    good ? count.passed++ : count.failed++
    lines.push((good ? "ok    " : "FAIL  ") + what + (good || detail === undefined ? "" : "\n        " + JSON.stringify(detail)))
  }
  const site = await serve(), dir = copyOf(m => { m.content_scripts[0].matches = [site.origin + "/*"] })
  const {browser, close} = await chrome(dir)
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
