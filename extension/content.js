// content.js: Uncle Scan on Amazon's pages.
//
// By default it reads only pages the shopper opens. On a page of results it judges each result by its
// title and by what it remembers from listings opened before, and hides what does not say "made in USA".
// On a listing's own page it reads everything the listing says, shows it, and remembers the verdict.
// On a seller's page it notes where the business is registered.
//
// Reading listings in the background (one request to amazon.com per result) happens only when the shopper
// presses "read all" or has switched "auto" on. Amazon's Conditions of Use forbid automated tools; if
// Amazon answers with a robot check, Uncle Scan stops and switches auto off. It never retries by itself.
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
  const RISK = "Asks amazon.com for each result's page, one at a time, without your sign-in. " +
    "Amazon's Conditions of Use forbid automated tools; it may answer with a robot check. Uncle Scan then stops."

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
  async function fetchPage(path) {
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
    if (!v.findings.length) box.append(el("div", "unclescan-line", v.titleOnly ? "The title says nothing about where it is made. Open the listing to read the rest." : "The listing says nothing about where it is made."))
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
  const queue = []
  let busy = false, lastStart = 0, seq = 0, pumpTimer = 0, bar = null, stopped = ""

  const verdictOf = item => item.rec || item.byTitle
  const unread = () => [...items.values()].filter(i => !i.rec && i.state != "failed" && [...i.cards].some(c => c.isConnected))

  function pump() {
    clearTimeout(pumpTimer)
    if (busy || !queue.length) return
    if (document.hidden) return // goes on when he looks at the tab again
    const wait = lastStart + GAP - Date.now()
    if (wait > 0) { pumpTimer = setTimeout(pump, wait); return }
    queue.sort((a, b) => (b.first - a.first) || (a.seq - b.seq))
    const item = queue.shift()
    busy = true; lastStart = Date.now(); item.state = "reading"
    paint()
    readInBackground(item).finally(() => { busy = false; paint(); pump() })
  }

  async function readInBackground(item) {
    try {
      const doc = await fetchPage("/dp/" + item.asin)
      if (!doc) {
        item.rec = Object.assign({v: READER, at: Date.now(), asin: item.asin, findings: []}, O.judge([]), {why: "Amazon has no page for it"})
        item.state = "read"
        await save("p:" + item.asin, item.rec)
        return
      }
      const p = X.product(doc)
      item.rec = record(item.asin, p, await examine(p, true))
      item.state = "read"
      await save("p:" + item.asin, item.rec)
    } catch (err) {
      item.error = err.message || String(err)
      item.state = "failed"
      if (err instanceof Blocked) stop(item.error + ". Stopped, and background reading is switched off.", true)
    }
  }

  function readAll() {
    stopped = ""
    for (const item of items.values()) {
      if (item.state == "failed") { item.state = "title"; item.error = null }
      if (item.state == "title" && !item.rec) { item.state = "queued"; queue.push(item) }
    }
    paint(); pump()
  }
  function stop(why, switchOff) {
    queue.length = 0
    for (const item of items.values()) if (item.state == "queued") item.state = "title"
    stopped = why || ""
    if (switchOff && auto) { auto = false; try { chrome.storage.local.set({auto: false}) } catch (err) { /* this page only */ } }
    paint()
  }

  async function sweep() {
    const found = X.cards(document).filter(c => !c.__unclescanItem)
    if (!found.length) return
    const added = []
    for (const card of found) {
      const asin = card.getAttribute("data-asin")
      let item = items.get(asin)
      if (!item) {
        const title = X.cardTitle(card)
        item = {asin, title, cards: new Set(), byTitle: O.judgeTitle(title), rec: null, state: "title", first: O.claims(title) ? 1 : 0, seq: seq++}
        items.set(asin, item); added.push(item)
      }
      item.cards.add(card)
      card.__unclescanItem = item
    }
    paint() // by title at once
    if (added.length) {
      const hits = await load(added.map(i => "p:" + i.asin))
      for (const item of added) if (goodListing(hits["p:" + item.asin]) && !item.rec) { item.rec = hits["p:" + item.asin]; item.state = "read" }
      paint()
    }
    if (auto && !stopped) readAll()
  }

  // Ad strips and carousels between the results: not judged, so not shown while filtering.
  function extras() {
    const out = []
    for (const slot of document.querySelectorAll(".s-main-slot, .s-result-list")) {
      for (const child of slot.children) {
        if (child.matches(X.CARD) || child.querySelector(X.CARD)) continue
        if (child.querySelector(".s-pagination-container, .s-pagination-strip, [class*=pagination]")) continue
        if (child.querySelector('a[href*="/dp/"], a[href*="/sspa/"], a[href*="/gp/slredirect"]')) out.push(child)
      }
    }
    return out
  }

  function drawBadge(card, item) {
    const v = verdictOf(item)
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
    let text = v.mark + " " + v.label + (flagged(v) ? " \u2691" : "")
    if (item.state == "reading") text += " \u00B7 reading\u2026"
    else if (item.state == "queued") text += " \u00B7 waiting"
    else if (item.state == "failed") text += " \u00B7 could not read"
    badge.textContent = text
    badge.title = tip(v) + (item.state == "failed" ? "\nCould not read the listing: " + item.error : "") +
      (v.titleOnly ? "\nJudged by the title alone. Open the listing for the full reading." : "") + "\n(click for the details)"
  }

  function badgeClicked(card, item) {
    const open = card.querySelector(":scope > .unclescan-lines")
    if (open) return open.remove()
    card.querySelector(":scope > .unclescan-badge").after(lines(verdictOf(item)))
  }

  function paint() {
    if (!items.size) return // not a page of results: no bar
    const n = {all: 0, shown: 0, hidden: 0, read: 0, usa: 0, part: 0, titleUsa: 0, titlePart: 0, foreign: 0, failed: 0, queued: 0}
    for (const item of items.values()) {
      const live = [...item.cards].filter(c => c.isConnected)
      if (!live.length) continue
      n.all++
      const v = verdictOf(item)
      if (item.rec) n.read++
      if (item.state == "failed") n.failed++
      if (item.state == "queued" || item.state == "reading") n.queued++
      if (v.verdict == "usa") item.rec ? n.usa++ : n.titleUsa++
      if (v.verdict == "qualified") item.rec ? n.part++ : n.titlePart++
      if (v.verdict == "foreign") n.foreign++
      const ok = O.shows(mode, v.verdict)
      ok ? n.shown++ : n.hidden++
      for (const card of live) {
        card.classList.toggle("unclescan-out", !ok && !reveal)
        card.classList.toggle("unclescan-dim", !ok && reveal)
        drawBadge(card, item)
      }
    }
    for (const extra of extras()) extra.classList.toggle("unclescan-out", mode != "all" && !reveal)
    drawBar(n)
    drawEmpty(n)
  }

  // Every result hidden: say so where the results were, say why, and offer the ways on.
  // (An empty page with the reason only in the bar read as "none are made in the USA".)
  let empty = null
  function drawEmpty(n) {
    const wanted = mode != "all" && !reveal && n.all > 0 && n.shown == 0
    const slot = wanted ? document.querySelector(".s-main-slot, .s-result-list") : null
    if (!slot) { if (empty) { empty.remove(); empty = null } return }
    const unopened = n.all - n.read
    const k = new URL(location.href).searchParams.get("k") || ""
    const sig = [mode, n.all, unopened, n.queued, k].join("|")
    if (empty && empty.__sig == sig && empty.isConnected) return
    if (empty) empty.remove()
    empty = el("div", "unclescan-empty")
    empty.id = "unclescan-empty"
    empty.__sig = sig
    empty.append(el("b", null, "Uncle Scan hid all " + n.all + " results on this page."), el("span", null, unopened
      ? " None of their titles says made in USA, and for " + unopened + " of them the title is all it has read. One made here may not say so in its title."
      : " It has read every one of them, and none says made in USA."))
    const ways = el("div", "unclescan-ways")
    ways.append(button("unclescan-way", "Show all " + n.all + " with their labels", () => { reveal = true; paint() }))
    if (k && !/made in (the )?usa/i.test(k)) {
      const next = new URL("/s", location.origin)
      next.searchParams.set("k", k + " made in usa")
      const a = el("a", "unclescan-way", "Search \u201C" + k + " made in usa\u201D \u2192")
      a.href = next.href
      ways.append(a)
    }
    if (unopened && !n.queued) ways.append(button("unclescan-way", "Read all " + unopened + " unread", () => readAll(), RISK))
    empty.append(ways)
    slot.before(empty)
  }

  function drawBar(n) {
    if (!bar) {
      bar = el("div", "unclescan-bar")
      bar.id = "unclescan-bar"
      const modes = el("span", "unclescan-modes")
      for (const [id, name] of MODES) { const b = button("unclescan-mode", name, () => setMode(id)); b.dataset.mode = id; modes.append(b) }
      bar.append(el("span", "unclescan-name", "\u{1F1FA}\u{1F1F8} Uncle Scan"), modes, el("span", "unclescan-stats"),
        button("unclescan-reveal", "", () => { reveal = !reveal; paint() }),
        button("unclescan-read", "", () => { queue.length || busy ? stop("Stopped.", false) : readAll() }, RISK),
        el("a", "unclescan-more"), el("div", "unclescan-note"))
      document.body.append(bar)
    }
    for (const b of bar.querySelectorAll(".unclescan-mode")) b.classList.toggle("unclescan-on", b.dataset.mode == mode)
    const parts = []
    if (n.usa) parts.push(n.usa + " read as made in USA")
    if (n.titleUsa) parts.push(n.titleUsa + " by title alone")
    if (mode != "strict" && n.part + n.titlePart) parts.push(n.part + n.titlePart + " in part")
    if (mode == "all" && n.foreign) parts.push(n.foreign + " imported")
    // Nothing passes: say what was read. An unopened listing has only had its title read.
    const unopened = n.all - n.read
    const none = unopened ? "no title says made in USA \u00B7 " + unopened + " not opened yet" : "none says made in USA"
    let text = (mode == "all" ? n.all + " listings" : "Showing " + n.shown + " of " + n.all) + (parts.length ? ": " + parts.join(", ") : mode == "all" ? "" : ": " + none)
    if (n.queued) text = "reading " + n.read + " of " + n.all + " \u00B7 " + text
    if (n.failed) text += " \u00B7 " + n.failed + " could not be read"
    bar.querySelector(".unclescan-stats").textContent = text
    const show = bar.querySelector(".unclescan-reveal")
    show.hidden = mode == "all" || (!n.hidden && !reveal)
    show.textContent = reveal ? "hide them again" : "show the " + n.hidden + " hidden"
    const read = bar.querySelector(".unclescan-read")
    const left = unread().length
    read.hidden = !left && !n.queued && !n.failed
    read.textContent = n.queued ? "stop reading" : "read all " + (left + n.failed) + " unread"
    const more = bar.querySelector(".unclescan-more")
    const k = new URL(location.href).searchParams.get("k") || ""
    more.hidden = !k || /made in (the )?usa/i.test(k)
    if (!more.hidden) {
      const next = new URL("/s", location.origin)
      next.searchParams.set("k", k + " made in usa")
      more.href = next.href
      more.textContent = "search \u201C" + k + " made in usa\u201D \u2192"
    }
    const note = bar.querySelector(".unclescan-note")
    note.hidden = !stopped
    note.textContent = stopped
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
  function look() {
    clearTimeout(timer)
    timer = setTimeout(() => {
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
          if (auto && items.size) readAll()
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
