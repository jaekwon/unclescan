// content.js: Uncle Scan on Amazon's pages.
//
// By default it reads only pages the shopper opens. On a page of results it judges each result by its
// title and by what it remembers from listings opened before, and hides what is known not to say "made in
// USA". A result nobody has read yet stays, marked "Not checked yet".
// On a listing's own page it reads everything the listing says, shows it, and remembers the verdict.
// On a seller's page it notes where the business is registered.
//
// Reading listings in the background (one request to amazon.com per result) happens only when the shopper
// presses "check all" or has ticked "always". Amazon's Conditions of Use forbid automated tools; if Amazon
// answers with a robot check, Uncle Scan stops and unticks "always". It never retries by itself.
;(function () {
  "use strict"
  const O = globalThis.UncleScanOrigin, X = globalThis.UncleScanExtract
  if (!O || !X || window.top !== window || globalThis.__unclescanRunning) return
  globalThis.__unclescanRunning = true

  const DAY = 864e5
  const READER = 3 // raise when origin.js changes what it concludes: remembered verdicts are then dropped
  const KEEP = {listing: 30 * DAY, seller: 90 * DAY}
  const GAP = 400 // ms between background requests, one at a time
  const MODES = [["strict", "USA only"], ["lenient", "+ USA in part"], ["all", "Show all"]]
  const RISK = "Opens each unread listing for you in the background, one at a time, without your sign-in. " +
    "Amazon's Conditions of Use forbid automated tools; if it answers with a robot check, Uncle Scan stops."

  // ---- what is kept between pages ----
  const mem = new Map()
  async function load(keys) {
    try { return await chrome.storage.local.get(keys) } catch (err) {
      const out = {}; for (const k of keys) if (mem.has(k)) out[k] = mem.get(k); return out
    }
  }
  async function save(key, value) {
    mem.set(key, value)
    try { await chrome.storage.local.set({[key]: value}) } catch (err) { /* the extension was reloaded under this page */ }
    if (Math.random() < 0.02) prune()
  }
  async function prune() {
    try {
      const all = await chrome.storage.local.get(null)
      const old = Object.entries(all).filter(([k]) => k.startsWith("p:")).sort((a, b) => (a[1].at || 0) - (b[1].at || 0))
      if (old.length > 3000) await chrome.storage.local.remove(old.slice(0, old.length - 2500).map(([k]) => k))
    } catch (err) { /* nothing to prune from */ }
  }
  const good = (rec, keep) => !!rec && Date.now() - rec.at < keep
  const goodListing = rec => good(rec, KEEP.listing) && rec.v == READER

  let mode = "strict", auto = false, reveal = false

  // ---- asking Amazon in the background (only on his press, or with auto on) ----
  class Blocked extends Error {}
  let lastAsked = 0
  async function fetchPage(path) {
    const wait = lastAsked + GAP - Date.now()
    if (wait > 0) await new Promise(r => setTimeout(r, wait))
    lastAsked = Date.now()
    const res = await fetch(path, {credentials: "omit"})
    if (res.status == 404) return null
    if (res.status == 429 || res.status == 503) throw new Blocked("Amazon answered " + res.status)
    if (!res.ok) throw new Error("Amazon answered " + res.status)
    const doc = new DOMParser().parseFromString(await res.text(), "text/html")
    if (X.blocked(doc)) throw new Blocked("Amazon answered with a robot check")
    return doc
  }
  async function sellerKnown(id) {
    if (!id) return null
    const hit = (await load(["s:" + id]))["s:" + id]
    return good(hit, KEEP.seller) ? hit : null
  }
  async function sellerFetched(id) {
    const doc = await fetchPage("/sp?seller=" + encodeURIComponent(id))
    const s = doc ? X.seller(doc) : null
    const rec = {at: Date.now(), name: s ? s.name : null, country: s ? s.country : null}
    await save("s:" + id, rec)
    return rec
  }

  // A listing's verdict from its page. mayFetch: the seller's page may be asked for if it is not remembered.
  async function examine(p, mayFetch) {
    const first = O.judgeProduct(p, p.amazonSells ? {amazon: true} : null)
    if (!p.sellerId) return Object.assign(first, {sellerRead: p.amazonSells})
    let s = await sellerKnown(p.sellerId)
    if (!s && mayFetch && O.shows("lenient", first.verdict)) s = await sellerFetched(p.sellerId)
    if (s) return Object.assign(O.judgeProduct(p, {shown: p.sellerShown, name: s.name, country: s.country}), {sellerRead: true})
    first.findings.push({tier: "info", field: "seller", quote: p.sellerShown || p.sellerId, note: "registered address not read yet"})
    return Object.assign(first, {sellerRead: false})
  }
  const record = (asin, p, result) => Object.assign({v: READER, at: Date.now(), asin, brand: p.brand,
    sellerId: p.sellerId, title: (p.title || "").slice(0, 160)}, result)

  // ---- small page-building helpers (page text goes in as text, never as markup) ----
  function el(tag, cls, text) {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (text != null) e.textContent = text
    return e
  }
  function button(cls, text, onclick, title) {
    const b = el("button", cls, text)
    b.type = "button"
    if (title) b.title = title
    b.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); onclick(ev) })
    return b
  }
  function lines(v) {
    const box = el("div", "unclescan-lines")
    if (!v.findings.length) box.append(el("div", "unclescan-line", v.titleOnly ? "Its title does not say where it is made. Check all, or open the listing, to read the rest." : "The listing says nothing about where it is made."))
    for (const f of v.findings) {
      const line = el("div", "unclescan-line unclescan-t-" + f.tier)
      line.append(el("b", null, f.field + ": "), el("span", null, "\u201C" + f.quote + "\u201D"))
      if (f.note) line.append(el("i", null, " (" + f.note + ")"))
      box.append(line)
    }
    return box
  }
  const tip = v => v.label + (v.why ? "\n" + v.why : "") + (v.findings.length ? "\n" : "") +
    v.findings.map(f => "\u2022 " + f.field + ": \u201C" + f.quote + "\u201D" + (f.note ? " (" + f.note + ")" : "")).join("\n")
  const flagged = v => v.findings.some(f => f.flag)

  // =================== a page of results ===================
  // asin -> {asin, title, cards, byTitle, rec, state: title|queued|reading|read|failed, error, first, seq}
  const items = new Map()
  let queue = []
  let busy = false, seq = 0, bar = null, note = "", halted = false, bad = 0

  const live = item => [...item.cards].filter(c => c.isConnected)
  const verdictOf = item => item.rec || item.byTitle
  // Nobody knows yet: the listing is unread and its title says nothing, as nearly every title does (120 of 120
  // on recorded result pages, 2026-12-22). No filter hides such a result; that would call it imported unread.
  const unknown = item => !item.rec && item.byTitle.verdict == "unstated"
  // Worth checking: unread, unless the title already names another country.
  const unread = () => [...items.values()].filter(i => !i.rec && i.byTitle.verdict != "foreign" && live(i).length)

  // The next to check: titles that claim USA, then from the top of the window down, then what is scrolled past.
  function take() {
    queue = queue.filter(i => !i.rec && (live(i).length || ((i.state = "title"), false))) // opened by him meanwhile, or gone from the page
    let best = null, least = Infinity
    for (const item of queue) {
      const rank = item.seq + (item.first ? 0 : 1e5) + (live(item)[0].getBoundingClientRect().bottom < 0 ? 1e6 : 0)
      if (rank < least) { best = item; least = rank }
    }
    queue = queue.filter(i => i != best)
    return best
  }

  function pump() {
    if (busy || !queue.length) return
    if (document.hidden) return // goes on when he looks at the tab again
    const item = take()
    if (!item) return paint()
    busy = true; item.state = "reading"
    paint()
    readInBackground(item).finally(() => { busy = false; paint(); pump() })
  }

  async function readInBackground(item) {
    try {
      const doc = await fetchPage("/dp/" + item.asin)
      if (!doc) {
        item.rec = Object.assign({v: READER, at: Date.now(), asin: item.asin, findings: []}, O.judge([]), {why: "Amazon has no page for it"})
      } else {
        const p = X.product(doc)
        if (!p.title) throw new Error("the answer was not a listing") // never remembered as "does not say"
        item.rec = record(item.asin, p, await examine(p, true))
      }
      item.state = "read"; bad = 0
      await save("p:" + item.asin, item.rec)
    } catch (err) {
      item.error = err.message || String(err)
      item.state = "failed"
      if (err instanceof Blocked) stop(item.error + ". Stopped, and checking by itself is switched off.", true)
      // a refusal in words this does not know, or no network (a TypeError, which says nothing of Amazon)
      else if (++bad >= 3) stop("Three in a row could not be read (" + item.error + "). Stopped.", !(err instanceof TypeError))
    }
  }

  // his: he pressed for it, so the ones that failed are tried again too. By itself it never retries.
  function checkAll(his) {
    if (his) { note = ""; halted = false; bad = 0 }
    for (const item of unread()) {
      if (item.state == "failed" && his) item.state = "title"
      if (item.state == "title") { item.error = null; item.state = "queued"; queue.push(item) }
    }
    paint(); pump()
  }
  function stop(why, switchOff) {
    for (const item of queue) item.state = "title"
    queue = []
    note = why; halted = true
    if (switchOff && auto) { auto = false; try { chrome.storage.local.set({auto: false}) } catch (err) { /* this page only */ } }
    paint()
  }
  function setAuto(on) {
    auto = on
    try { chrome.storage.local.set({auto: on}) } catch (err) { /* this page only */ }
    if (!on) return stop("", false)
    checkAll(true)
    note = "Every search page you open is now checked by itself. Amazon's Conditions of Use forbid automated tools; if it answers with a robot check, Uncle Scan stops and switches this off."
    paint()
  }

  async function sweep() {
    const added = []
    for (const card of X.cards(document)) {
      const asin = card.getAttribute("data-asin"), was = card.__unclescanItem
      if (was && was.asin == asin) continue
      if (was) was.cards.delete(card) // Amazon put another product into the same card
      let item = items.get(asin)
      if (!item) {
        const title = X.cardTitle(card)
        item = {asin, title, cards: new Set(), byTitle: O.judgeTitle(title), rec: null, state: "title", first: O.claims(title) ? 1 : 0, seq: seq++}
        items.set(asin, item); added.push(item)
      }
      item.cards.add(card)
      card.__unclescanItem = item
    }
    paint() // every time: strips and headings load late, long after the last result
    if (!added.length) return
    const hits = await load(added.map(i => "p:" + i.asin))
    for (const item of added) if (goodListing(hits["p:" + item.asin]) && !item.rec) { item.rec = hits["p:" + item.asin]; item.state = "read" }
    paint()
    if (auto && !halted) checkAll(false)
  }

  // What Amazon puts between, above and below the results: ad strips, carousels, video ads, the recommendations
  // at the foot. Uncle Scan has not judged them, so while a filter is on they are put away.
  const JUDGED = X.CARD + ':not([data-asin=""])'
  const HEADING = '[data-component-type="s-messaging-widget-results-header"], .s-messaging-widget-results-header'
  const MORE = /^(more results|m\u00E1s resultados)\b/i
  const FURNITURE = '#s-refinements, [data-component-type="s-result-info-bar"], [class*="pagination"], #unclescan-empty' // always stays
  const PRODUCT = 'a[href*="/dp/"], a[href*="/gp/product/"], a[href*="/gp/aw/d/"], a[href*="/sspa/"], a[href*="/gp/slredirect"], a[href*="//aax-"]'
  const ADVERT = '.AdHolder, video, iframe, [cel_widget_id*="SAFE_FRAME"], [cel_widget_id^="ape-"], [data-component-type^="sbv-"], [data-component-type="s-searchgrid-carousel"]'

  // From a link or a heading up to the whole strip it sits in: as far as nothing in `stop` goes with it.
  function strip(e, region, stop) {
    while (e.parentElement && e.parentElement != region && !e.parentElement.querySelector(stop)) e = e.parentElement
    return e
  }
  function tidy(filtering) {
    const away = new Set()
    const region = document.querySelector("#search") || (document.querySelector(JUDGED) || {}).parentElement
    if (filtering && region) {
      for (const e of region.querySelectorAll(PRODUCT + ", " + ADVERT))
        if (!e.closest(JUDGED) && !e.closest(FURNITURE)) away.add(strip(e, region, JUDGED + ", " + FURNITURE + ", " + HEADING))
      // With the strips gone the results are one list: "More results" goes, and so does a heading with nothing under it.
      const heads = []
      let seen = 0
      for (const e of region.querySelectorAll(HEADING + ", " + JUDGED)) {
        const last = heads[heads.length - 1]
        if (e.matches(JUDGED)) { if (!e.classList.contains("unclescan-out")) { seen++; if (last) last.under++ } continue }
        if (last && last.box.contains(e)) continue // the inner half of the same heading
        heads.push({box: strip(e, region, JUDGED + ", " + FURNITURE), text: X.words(e), under: 0})
      }
      if (heads.length) heads[0].under = seen // "Results" heads them all
      for (const h of heads) if (!h.under || MORE.test(h.text)) away.add(h.box)
      const foot = document.querySelector("#rhf") // "Related to items you've viewed"
      if (foot) away.add(foot)
    }
    for (const e of document.querySelectorAll(".unclescan-away")) if (!away.has(e)) e.classList.remove("unclescan-away")
    for (const e of away) e.classList.add("unclescan-away")
  }

  function drawBadge(card, item) {
    const v = verdictOf(item), dark = unknown(item)
    const sig = item.state + "|" + v.verdict + "|" + v.label + "|" + (v.at || "") + "|" + (item.error || "")
    let badge = card.querySelector(":scope > .unclescan-badge")
    if (badge && badge.__sig == sig) return
    if (!badge) {
      badge = button("unclescan-badge", "", () => badgeClicked(card, item))
      card.prepend(badge)
    }
    badge.__sig = sig
    const open = card.querySelector(":scope > .unclescan-lines")
    if (open) open.remove()
    badge.className = "unclescan-badge unclescan-v-" + v.verdict + (v.titleOnly ? " unclescan-by-title" : "")
    const doing = {reading: "checking\u2026", queued: "waiting to be checked", failed: "could not be checked"}[item.state]
    const label = dark && doing ? doing[0].toUpperCase() + doing.slice(1) : v.label + (flagged(v) ? " \u2691" : "") + (doing ? " \u00B7 " + doing : "")
    badge.textContent = v.mark + " " + label
    badge.title = tip(v) + (item.state == "failed" ? "\nCould not read the listing: " + item.error : "") +
      (v.titleOnly && !dark ? "\nJudged by the title alone. Open the listing for the full reading." : "") + "\n(click for the details)"
  }

  function badgeClicked(card, item) {
    const open = card.querySelector(":scope > .unclescan-lines")
    if (open) return open.remove()
    card.querySelector(":scope > .unclescan-badge").after(lines(verdictOf(item)))
  }

  // Runs on every change of the page, so nothing in it may touch the page when there is nothing new to say.
  const TALLY = {usa: "usa", qualified: "part", mixed: "mixed", foreign: "foreign", unstated: "silent"}
  function paint() {
    if (!items.size) return // not a page of results: no bar
    const filtering = mode != "all" && !reveal
    const n = {all: 0, hidden: 0, read: 0, busy: 0, usa: 0, byTitle: 0, part: 0, mixed: 0, foreign: 0, silent: 0, unknown: 0, failed: 0}
    for (const item of items.values()) {
      const cards = live(item)
      if (!cards.length) continue
      const v = verdictOf(item), ok = unknown(item) || O.shows(mode, v.verdict)
      n.all++
      if (item.rec) n.read++
      if (item.state == "queued" || item.state == "reading") n.busy++
      n[!unknown(item) ? TALLY[v.verdict] : item.state == "failed" ? "failed" : "unknown"]++
      if (v.verdict == "usa" && !item.rec) n.byTitle++
      if (!ok) n.hidden++
      for (const card of cards) {
        card.classList.toggle("unclescan-out", !ok && filtering)
        card.classList.toggle("unclescan-dim", !ok && !filtering)
        drawBadge(card, item)
      }
    }
    tidy(filtering)
    drawBar(n)
    drawEmpty(n)
  }

  function against(n) { // what the results that do not pass say
    const out = []
    if (n.part) out.push(n.part + " in part")
    if (n.mixed) out.push(n.mixed + (n.mixed == 1 ? " contradicts itself" : " contradict themselves"))
    if (n.foreign) out.push(n.foreign + " imported")
    if (n.silent) out.push(n.silent + (n.silent == 1 ? " doesn't say" : " don't say"))
    return out
  }
  // "2 say made in USA · 5 imported · 38 don't say · 1 not checked yet"
  function tally(n) {
    const out = against(n), byTitle = !n.byTitle ? "" : " (" + (n.byTitle == n.usa ? "" : n.byTitle + " ") + "by title)"
    if (n.usa) out.unshift(n.usa + (n.usa == 1 ? " says" : " say") + " made in USA" + byTitle)
    else if (!n.unknown && !n.failed) out.unshift("none says made in USA")
    if (n.unknown) out.push(n.unknown + " not checked yet")
    if (n.failed) out.push(n.failed + " could not be checked")
    return out.join(" \u00B7 ")
  }
  function searchUsa() {
    const k = new URL(location.href).searchParams.get("k") || ""
    if (!k || /made in (the )?usa/i.test(k)) return null
    const next = new URL("/s", location.origin)
    next.searchParams.set("k", k + " made in usa")
    return {href: next.href, text: "search \u201C" + k + " made in usa\u201D \u2192"}
  }

  // Every result judged and hidden: say so where the results were, with the count, and offer the ways on.
  let empty = null
  function drawEmpty(n) {
    const first = mode != "all" && !reveal && n.all && n.hidden == n.all ? document.querySelector(JUDGED) : null
    if (!first) { if (empty) { empty.remove(); empty = null } return }
    const more = searchUsa(), said = against(n).join(" \u00B7 ")
    const sig = [mode, n.all, said, more && more.href].join("|")
    if (empty && empty.__sig == sig && empty.isConnected) return
    if (empty) empty.remove()
    empty = el("div", "unclescan-empty")
    empty.id = "unclescan-empty"
    empty.__sig = sig
    empty.append(el("b", null, (n.all == 1 ? "The one result here does not say" : "None of these " + n.all + " results says") + " made in USA" + (mode == "lenient" ? ", not even in part" : "") + "."), el("span", null, " " + said + "."))
    const ways = el("div", "unclescan-ways")
    ways.append(button("unclescan-way", n.all == 1 ? "Show it with its label" : "Show all " + n.all + " with their labels", () => { reveal = true; paint() }))
    if (more) { const a = el("a", "unclescan-way", more.text.replace("search", "Search")); a.href = more.href; ways.append(a) }
    empty.append(ways)
    ;(first.closest(".s-main-slot, .s-result-list") || first.parentElement).before(empty)
  }

  const put = (e, text) => { if (e.textContent != text) e.textContent = text }
  function drawBar(n) {
    if (!bar || !bar.isConnected) {
      bar = el("div", "unclescan-bar")
      bar.id = "unclescan-bar"
      const modes = el("span", "unclescan-modes")
      for (const [id, name] of MODES) { const b = button("unclescan-mode", name, () => setMode(id)); b.dataset.mode = id; modes.append(b) }
      const always = el("label", "unclescan-always"), box = el("input")
      box.type = "checkbox"
      box.addEventListener("change", () => setAuto(box.checked))
      always.append(box, el("span", null, "always"))
      always.title = "Check every search page by itself. " + RISK
      bar.append(el("span", "unclescan-name", "\u{1F1FA}\u{1F1F8} Uncle Scan"), modes, el("span", "unclescan-stats"),
        button("unclescan-read", "", () => queue.length || busy ? stop("", false) : checkAll(true), RISK), always,
        button("unclescan-reveal", "", () => { reveal = !reveal; paint() }),
        el("a", "unclescan-more"), el("div", "unclescan-note"))
      document.body.append(bar)
    }
    const part = cls => bar.querySelector(".unclescan-" + cls)
    for (const b of bar.querySelectorAll(".unclescan-mode")) b.classList.toggle("unclescan-on", b.dataset.mode == mode)
    put(part("stats"), (n.busy ? "Checking, " + n.read + " of " + n.all + " done: " : n.all + " result" + (n.all == 1 ? "" : "s") + ": ") + tally(n))
    part("reveal").hidden = mode == "all" || (!n.hidden && !reveal)
    put(part("reveal"), reveal ? "hide them again" : "show the " + n.hidden + " hidden")
    part("read").hidden = !n.busy && !unread().length
    put(part("read"), n.busy ? "stop checking" : n.read ? "check the rest" : "check all")
    part("always").querySelector("input").checked = auto
    put(part("always").querySelector("span"), part("read").hidden ? "always check" : "always")
    const more = searchUsa()
    part("more").hidden = !more
    if (more && part("more").href != more.href) { part("more").href = more.href; put(part("more"), more.text) }
    part("note").hidden = !note
    put(part("note"), note)
  }

  function setMode(next) {
    mode = next; reveal = false
    try { chrome.storage.local.set({mode}) } catch (err) { /* kept for this page only */ }
    paint()
  }

  // =================== a listing's own page ===================
  let panel = null, panelFor = "", shownProduct = null
  async function listing(again) {
    const p = X.product(document)
    if (!p.title) return
    const sig = (p.asin || "") + "|" + p.title
    if (sig == panelFor && !again) return
    panelFor = sig; shownProduct = p
    let result
    try { result = await examine(p, auto) } catch (err) {
      if (err instanceof Blocked && auto) { auto = false; try { chrome.storage.local.set({auto: false}) } catch (e) { /* this page only */ } }
      result = await examine(p, false)
      result.findings.push({tier: "info", field: "seller", quote: p.sellerShown || "", note: "could not read the seller's page: " + err.message})
    }
    if (panelFor != sig) return
    const rec = record(p.asin, p, result)
    if (p.asin) save("p:" + p.asin, rec)
    drawPanel(p, rec)
  }

  function drawPanel(p, rec) {
    if (panel) panel.remove()
    panel = el("div", "unclescan-panel unclescan-v-" + rec.verdict)
    panel.id = "unclescan-panel"
    const head = el("div", "unclescan-head")
    head.append(el("span", "unclescan-verdict", rec.mark + " " + rec.label), el("span", "unclescan-name", "Uncle Scan"))
    panel.append(head)
    if (rec.why) panel.append(el("div", "unclescan-why", rec.why))
    panel.append(lines(rec))
    const links = el("div", "unclescan-links")
    const link = (text, href, title) => { const a = el("a", null, text); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; if (title) a.title = title; links.append(a) }
    if (p.sellerId && !rec.sellerRead) link("Where is the seller registered? \u2192", "/sp?seller=" + encodeURIComponent(p.sellerId),
      "Opens the seller's page. Uncle Scan reads the business address there and this box updates.")
    if (p.brand) link("Import records for " + p.brand + " \u2197", "https://www.importyeti.com/search?q=" + encodeURIComponent(p.brand),
      "US customs sea-freight records: who ships to this brand, and from where")
    link("FTC Made in USA cases \u2197", "https://www.ftc.gov/news-events/topics/tools-consumers/made-usa", "Brands the FTC caught lying about it")
    const short = (p.title || "").replace(/[,|(\[].*$/, "").split(/\s+/).slice(0, 6).join(" ")
    if (short) { const next = new URL("/s", location.origin); next.searchParams.set("k", short + " made in usa"); link("Look for US-made ones \u2192", next.href) }
    panel.append(links, el("div", "unclescan-fine", "Reads what the seller wrote and where the seller is registered. It cannot see the factory."))
    const anchor = document.querySelector("#title_feature_div, #titleSection, #title")
    if (anchor) anchor.after(panel)
    else { panel.classList.add("unclescan-floating"); document.body.append(panel) }
  }

  // =================== a seller's page ===================
  let sellerNoted = ""
  function sellerPage() {
    const id = new URL(location.href).searchParams.get("seller")
    if (!id || sellerNoted == id) return
    const s = X.seller(document)
    if (!s) return
    sellerNoted = id
    save("s:" + id, {at: Date.now(), name: s.name, country: s.country})
    const box = document.querySelector("#page-section-detail-seller-info")
    const old = document.querySelector("#unclescan-seller")
    if (old) old.remove()
    const us = s.country == "US"
    const note = el("div", "unclescan-panel unclescan-v-" + (s.country ? (us ? "usa" : "foreign") : "unstated"),
      s.country ? "Uncle Scan noted: this seller's business is registered in " + s.country + (us ? "" : ". A listing of theirs that says \u201Cmade in USA\u201D will be marked \u201CSays USA, but\u2026\u201D")
        : "Uncle Scan found no business address on this page.")
    note.id = "unclescan-seller"
    if (box) box.before(note)
  }

  // =================== start, and keep up with a page that changes under us ===================
  const onListing = () => /\/(?:dp|gp\/product|gp\/aw\/d)\/[A-Z0-9]{10}/.test(location.pathname)
  const onSeller = () => /^\/sp\b|\/seller\/at-a-glance/.test(location.pathname)
  let timer = 0
  // At most four times a second, however busy the page; a wait that restarted at every change might never end.
  function look() {
    if (timer) return
    timer = setTimeout(() => {
      timer = 0
      if (onListing()) listing(false).catch(() => {})
      if (onSeller()) sellerPage()
      sweep().catch(() => {})
    }, 250)
  }

  load(["mode", "auto"]).then(kept => {
    if (kept.mode && MODES.some(m => m[0] == kept.mode)) mode = kept.mode
    auto = kept.auto === true
    look()
    new MutationObserver(look).observe(document.body, {childList: true, subtree: true})
    document.addEventListener("visibilitychange", () => { if (!document.hidden) pump() })
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area != "local") return
        if (changes.mode && changes.mode.newValue != mode) { mode = changes.mode.newValue || "strict"; reveal = false; paint() }
        if (changes.auto && (changes.auto.newValue === true) != auto) {
          auto = changes.auto.newValue === true
          if (items.size) auto ? checkAll(true) : stop("", false)
          if (auto && shownProduct) listing(true).catch(() => {})
        }
        let touched = false
        for (const key of Object.keys(changes)) {
          // a listing he has just opened in another tab: its result here now carries the full reading
          if (key.startsWith("p:")) {
            const item = items.get(key.slice(2)), rec = changes[key].newValue
            if (item && goodListing(rec)) { item.rec = rec; item.state = "read"; touched = true }
            if (item && !rec) { item.rec = null; item.state = "title"; touched = true }
          }
          // a seller he has just looked up: the listing in this tab is judged again
          if (key.startsWith("s:") && shownProduct && shownProduct.sellerId == key.slice(2) && changes[key].newValue) listing(true).catch(() => {})
        }
        if (touched) paint()
      })
    } catch (err) { /* the popup's switches will not reach this page; the bar's still do */ }
  })
})()
