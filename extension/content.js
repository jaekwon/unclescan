// content.js: Uncle Scan on Amazon's pages.
//
// On a page of results every item, sponsored ones too, gets a label, and a box in the left column holds the
// filters. Nothing is hidden, and nothing is asked of Amazon, until the shopper presses a filter or has ticked
// "every search". Then each item's page is read in the background, one request at a time, and what does not pass
// goes. On a listing's own page it reads everything the listing says, shows it, and remembers the verdict. On a
// seller's page it notes where the business is registered.
//
// Amazon's Conditions of Use forbid automated tools; if Amazon answers with a robot check, Uncle Scan stops and
// unticks "every search". It never retries by itself.
;(function () {
  "use strict"
  const O = globalThis.UncleScanOrigin, X = globalThis.UncleScanExtract
  if (!O || !X || window.top !== window || globalThis.__unclescanRunning) return
  globalThis.__unclescanRunning = true

  const DAY = 864e5
  const READER = 3 // raise when origin.js or extract.js reads something new: remembered readings are then dropped
  const KEEP = {listing: 30 * DAY, seller: 90 * DAY}
  const GAP = 400 // ms between background requests, one at a time
  const MODES = [["strict", "USA only", "checks every item, hides the rest"],
    ["lenient", "+ USA in part", "keeps \u201Cassembled in USA\u201D too"], ["all", "Show all", "hides nothing"]]
  const RISK = "Checking opens each item's page in the background, and its seller's if it only says \u201CImported\u201D: " +
    "about a second each, without your sign-in. Amazon's Conditions of Use forbid automated tools; if it answers with a robot check, this stops."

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
  // What is kept is what was read; the verdict is worked out anew, so a better label reaches old readings too.
  const recall = rec => Object.assign({}, rec, O.judge(rec.findings), rec.findings.length ? {} : {why: rec.why})

  let mode = "all" // what this page shows. A page starts with everything on it.
  let auto = false // "every search": each page of results starts by itself, with the filter picked last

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
    const doc = await fetchPage("/sp?seller=" + encodeURIComponent(id)), s = doc && X.seller(doc)
    if (doc && !s) throw new Error("the answer was not a seller's page")
    const rec = {at: Date.now(), name: s ? s.name : null, country: s ? s.country : null}
    await save("s:" + id, rec)
    return rec
  }

  // Imported, and the listing does not say from where.
  const nowhere = v => v.verdict == "foreign" && !v.named
  // A listing's verdict from its page. ask: its seller's page may be asked for where that settles something: a claim
  // of USA to test, or an import from nowhere ("later" leaves those; a run comes back to them when all is read).
  async function examine(p, ask) {
    const first = O.judgeProduct(p, p.amazonSells ? {amazon: true} : null)
    if (!p.sellerId) return Object.assign(first, {sellerRead: p.amazonSells})
    let s = await sellerKnown(p.sellerId)
    if (!s && ask && (O.shows("lenient", first.verdict) || (ask != "later" && nowhere(first)))) s = await sellerFetched(p.sellerId)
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
  function button(cls, text, onclick) {
    const b = el("button", cls, text)
    b.type = "button"
    b.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); onclick(ev) })
    return b
  }
  // A double press is one press: what its first half starts, its second must not stop.
  const once = fn => ev => { if (ev.detail < 2) fn() }
  const put = (e, text) => { if (e.textContent != text) e.textContent = text }
  const keep = what => { try { chrome.storage.local.set(what).catch(() => {}) } catch (err) { /* for this page only */ } }
  function away(text, href, title) { // a link out, in a tab of its own
    const a = el("a", null, text)
    a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"
    if (title) a.title = title
    a.addEventListener("click", ev => ev.stopPropagation())
    return a
  }
  const records = brand => away("Import records for " + brand + " \u2197", "https://www.importyeti.com/search?q=" + encodeURIComponent(brand),
    "US customs sea-freight records: who ships to this brand, and from where")
  function lines(v) {
    const box = el("div", "unclescan-lines")
    if (v.findings.every(f => f.tier == "info")) box.append(el("div", "unclescan-line", "The listing says nothing about where it is made."))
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
  // asin -> {asin, cards, byTitle, first, asked, rec, state: title|queued|reading|read|failed, seller: null|queued|reading|failed, error}
  const items = new Map()
  const adopted = new Set() // what carries a label: Amazon's results, and the products in the strips around them
  let running = false // his press, or auto, is having the page checked
  let begun = false, halted = false, busy = false, bad = 0, note = ""

  const live = item => [...item.cards].filter(c => c.isConnected)
  const verdictOf = item => item.rec || item.byTitle
  // Nobody knows yet: the listing is unread and its title says nothing, as nearly every title does (120 of 120
  // on recorded result pages, 2026-12-22). No filter hides such an item; that would call it imported unread.
  const unknown = item => !item.rec && item.byTitle.verdict == "unstated"
  // Worth reading, unless the title already names another country.
  const unread = item => !item.rec && !(item.byTitle.verdict == "foreign" && item.byTitle.named)
  // Read, imported, from nowhere, and its seller's address might tell.
  const vague = item => !!item.rec && nowhere(item.rec) && !!item.rec.sellerId && !item.rec.sellerRead

  // The next to ask about: what he pressed on; listings before sellers; titles that claim USA; then what he sees,
  // from the top of the window down; then what is out of sight; then what is scrolled past.
  function take() {
    let best = null, least = Infinity
    for (const item of items.values()) {
      const listing = item.state == "queued"
      if (!listing && item.seller != "queued") continue
      const card = live(item)[0]
      if (!card) { if (listing) item.state = "title"; item.seller = null; continue }
      const r = card.getBoundingClientRect(), unseen = !r.width || r.right < 0 || r.left > innerWidth
      const rank = (item.asked ? -1e9 : 0) + (listing ? 0 : 1e8) + (r.bottom < 0 && !unseen ? 2e7 : 0) + (item.first ? 0 : 1e7 / 2) +
        (unseen ? 1e6 : r.top) + r.left / 1e4
      if (rank < least) { best = item; least = rank }
    }
    return best
  }

  function pump() {
    if (busy || document.hidden) return // goes on when he looks at the tab again
    const item = take()
    if (!item) { if (running) { running = false; paint() } return }
    busy = true
    ;(item.state == "queued" ? readListing(item) : readAddress(item)).finally(() => { busy = false; paint(); pump() })
    paint()
  }

  async function readListing(item) {
    item.state = "reading"
    try {
      const doc = await fetchPage("/dp/" + item.asin)
      if (!doc) {
        item.rec = Object.assign({v: READER, at: Date.now(), asin: item.asin, findings: []}, O.judge([]), {why: "Amazon has no page for it"})
      } else {
        const p = X.product(doc)
        if (!p.title) throw new Error("the answer was not a listing") // never remembered as "does not say"
        item.rec = record(item.asin, p, await examine(p, "later"))
      }
      item.state = "read"; bad = 0
      if (vague(item) && (running || item.asked)) item.seller = "queued"
      await save("p:" + item.asin, item.rec)
    } catch (err) { item.state = "failed"; refused(item, err) }
  }
  async function readAddress(item) {
    const id = item.rec.sellerId
    item.seller = "reading"
    try {
      const s = await sellerKnown(id) || await sellerFetched(id)
      bad = 0
      settle(id, s)
      if (item.seller == "reading") item.seller = null
    } catch (err) { item.seller = "failed"; refused(item, err) }
  }
  // One seller's address, known now: everything of theirs that came from nowhere is judged again.
  function settle(id, s) {
    for (const item of items.values()) if (vague(item) && item.rec.sellerId == id) {
      item.rec = Object.assign({}, item.rec, O.withSeller(item.rec.findings, {name: s.name, country: s.country}), {sellerRead: true})
      item.seller = null
      save("p:" + item.asin, item.rec)
    }
  }
  function refused(item, err) {
    item.error = err.message || String(err)
    if (err instanceof Blocked) stop(item.error + (auto ? ". Stopped, and \u201Cevery search\u201D is switched off." : ". Stopped."), true)
    // a refusal in words this does not know, or no network (a TypeError, which says nothing of Amazon)
    else if (++bad >= 3) stop("Three in a row could not be read (" + item.error + "). Stopped.", !(err instanceof TypeError))
  }

  // his: he pressed for it, so the ones that failed are tried again too. By itself it never retries.
  function checkAll(his) {
    if (his) { note = ""; bad = 0; halted = false; for (const item of items.values()) item.asked = false }
    running = begun = true
    for (const item of items.values()) {
      if (!live(item).length) continue
      if (unread(item) && (item.state == "title" || (his && item.state == "failed"))) { item.error = null; item.state = "queued" }
      if (vague(item) && (!item.seller || (his && item.seller == "failed"))) item.seller = "queued"
    }
    paint(); pump()
  }
  // He pressed on one: that one next, and its answer stays where he pressed, whatever it says.
  function checkOne(item) {
    note = ""; bad = 0
    item.asked = true
    if (item.state == "title" || item.state == "failed") { item.error = null; item.state = "queued" }
    else if (vague(item) && item.seller != "reading") item.seller = "queued"
    paint(); pump()
  }
  function stop(why, switchOff) {
    for (const item of items.values()) {
      if (item.state == "queued") item.state = "title"
      if (item.seller == "queued") item.seller = null
    }
    running = false; halted = true; note = why
    if (switchOff && auto) { auto = false; keep({auto}) }
    paint()
  }
  function choose(next) {
    mode = next; keep({mode})
    if (mode == "all") paint()
    else checkAll(true)
  }
  function setAuto(on) {
    auto = on; keep({auto})
    if (!on) return stop("", false)
    if (mode == "all") choose("strict")
    else checkAll(true)
  }

  async function sweep() {
    const found = X.items(document), here = new Set(found.map(f => f.box)), added = []
    for (const box of adopted) if (!here.has(box)) release(box)
    for (const {box, asin, title, tile} of found) {
      const was = box.__unclescanItem
      if (was && was.asin == asin) continue
      if (was) release(box) // Amazon put another product into the same box
      let item = items.get(asin)
      if (!item) {
        item = {asin, cards: new Set(), byTitle: O.judgeTitle(title), first: O.claims(title), asked: false, rec: null, state: "title", seller: null, error: null}
        items.set(asin, item); added.push(item)
      }
      item.cards.add(box); adopted.add(box)
      box.__unclescanItem = item
      if (tile) box.classList.add("unclescan-tile")
    }
    paint() // every time: strips and headings load late, long after the last result
    if (!added.length) return
    const hits = await load(added.map(i => "p:" + i.asin))
    for (const item of added) if (goodListing(hits["p:" + item.asin]) && !item.rec) { item.rec = recall(hits["p:" + item.asin]); item.state = "read" }
    paint()
    if (auto && !halted) checkAll(false)
  }
  function release(box) {
    box.__unclescanItem.cards.delete(box); box.__unclescanItem = null; adopted.delete(box)
    for (const e of box.querySelectorAll(":scope > .unclescan-badge, :scope > .unclescan-lines")) e.remove()
    box.classList.remove("unclescan-tile", "unclescan-out", "unclescan-dim")
  }

  // What Uncle Scan cannot judge (a banner without a product, a video or a frame it may not read) and strips with
  // nothing left in them: put away while a filter is on, with "More results", headings over nothing, and the
  // recommendations at the foot.
  const MORE = /^(more results|m\u00E1s resultados)\b/i
  const ADVERT = '.AdHolder, video, iframe, [cel_widget_id*="SAFE_FRAME"], [cel_widget_id^="ape-"], [data-component-type^="sbv-"], [data-component-type="s-searchgrid-carousel"]'
  const KEPT = ".unclescan-tile:not(.unclescan-out)" // a product in a strip that passes, or is not checked yet

  // From a link or a heading up to the whole strip it sits in: as far as nothing in `stop` goes with it.
  function strip(e, region, stop) {
    while (e.parentElement && e.parentElement != region && !e.parentElement.querySelector(stop)) e = e.parentElement
    return e
  }
  function tidy(filtering) {
    const gone = new Set(), region = X.region(document)
    if (filtering && region) {
      const stop = [X.JUDGED, X.FURNITURE, X.HEADING, KEPT].join(", ")
      for (const e of region.querySelectorAll(X.PRODUCT + ", " + ADVERT))
        if (!e.closest([X.JUDGED, X.FURNITURE, KEPT].join(", ")) && !e.querySelector(stop)) gone.add(strip(e, region, stop))
      // With the strips gone the results are one list: "More results" goes, and so does a heading with nothing under it.
      const heads = []
      let seen = 0
      for (const e of region.querySelectorAll(X.HEADING + ", " + X.JUDGED)) {
        const last = heads[heads.length - 1]
        if (e.matches(X.JUDGED)) { if (!e.classList.contains("unclescan-out")) { seen++; if (last) last.under++ } continue }
        if (last && last.box.contains(e)) continue // the inner half of the same heading
        heads.push({box: strip(e, region, [X.JUDGED, X.FURNITURE, KEPT].join(", ")), text: X.words(e), under: 0})
      }
      if (heads.length) heads[0].under = seen // "Results" heads them all
      for (const h of heads) if (!h.under || MORE.test(h.text)) gone.add(h.box)
      const foot = document.querySelector("#rhf") // "Related to items you've viewed"
      if (foot) gone.add(foot)
    }
    for (const e of document.querySelectorAll(".unclescan-away")) if (!gone.has(e)) e.classList.remove("unclescan-away")
    for (const e of gone) e.classList.add("unclescan-away")
  }

  function drawBadge(card, item) {
    const v = verdictOf(item), dark = unknown(item)
    const sig = [item.asin, item.state, item.seller, v.label, v.at, item.error, item.asked].join("|")
    let badge = card.querySelector(":scope > .unclescan-badge")
    if (badge && badge.__sig == sig) return
    if (!badge) {
      badge = button("unclescan-badge", "", () => badgeClicked(card))
      card.prepend(badge)
    }
    badge.__sig = sig
    const open = card.querySelector(":scope > .unclescan-lines")
    if (open) open.remove()
    badge.className = "unclescan-badge unclescan-v-" + v.verdict + (v.titleOnly ? " unclescan-by-title" : "")
    const doing = {reading: "checking\u2026", queued: "waiting to be checked", failed: "could not be checked"}[item.state] ||
      (item.seller == "reading" ? "looking up its seller\u2026" : "")
    badge.textContent = v.mark + " " + (dark && doing ? doing[0].toUpperCase() + doing.slice(1) : v.label + (flagged(v) ? " \u2691" : "") + (doing ? " \u00B7 " + doing : ""))
    const offer = unread(item) && {title: "check it", failed: "try again"}[item.state]
    if (offer) badge.append(" \u00B7 ", el("u", null, offer))
    badge.title = tip(v) + (item.state == "failed" ? "\nCould not read the listing: " + item.error : "") + (item.rec ? "\n(click for the details)" : "")
    // he pressed for this one: the answer opens where he pressed
    if (item.asked && item.rec) badge.after(answer(v))
    if (item.asked && item.state == "failed") badge.after(el("div", "unclescan-lines", "Could not read the listing: " + item.error + "."))
  }
  function answer(v) {
    const box = lines(v)
    if (nowhere(v) && v.brand) box.append(records(v.brand))
    return box
  }
  function badgeClicked(card) {
    const item = card.__unclescanItem
    if (unread(item)) return checkOne(item)
    const open = card.querySelector(":scope > .unclescan-lines")
    if (open) return open.remove()
    card.querySelector(":scope > .unclescan-badge").after(answer(verdictOf(item)))
    if (vague(item)) checkOne(item) // imported from where? its seller may tell
  }

  // Runs on every change of the page, so nothing in it may touch the page when there is nothing new to say.
  const KINDS = ["usa", "qualified", "mixed", "foreign", "unstated", "failed", "unread"]
  function paint() {
    if (!adopted.size) { // not a page of results
      for (const e of [side, holder, empty]) if (e) e.remove()
      return
    }
    const filtering = mode != "all"
    const n = {all: 0, hidden: 0, unread: 0, failed: 0, busy: 0, sellers: new Set(), says: new Map()}
    for (const item of items.values()) {
      const cards = live(item)
      if (!cards.length) continue
      const v = verdictOf(item), dark = unknown(item), ok = dark || O.shows(mode, v.verdict), out = !ok && !item.asked
      n.all++
      if (out) n.hidden++
      if (unread(item)) item.state == "failed" ? n.failed++ : n.unread++
      if (running && (item.state == "queued" || item.state == "reading")) n.busy++
      if (running && (item.seller == "queued" || item.seller == "reading")) n.sellers.add(item.rec.sellerId)
      const kind = !dark ? v.verdict : item.state == "failed" ? "failed" : "unread"
      const says = !dark ? v.label : kind == "failed" ? "Could not be checked" : "Not checked yet"
      const line = n.says.get(says) || {says, kind, count: 0}
      line.count++; n.says.set(says, line)
      for (const card of cards) {
        card.classList.toggle("unclescan-out", out)
        card.classList.toggle("unclescan-dim", !ok && !out)
        drawBadge(card, item)
      }
    }
    tidy(filtering)
    drawSide(n)
    drawEmpty(n)
  }

  function searchUsa() {
    const k = new URL(location.href).searchParams.get("k") || ""
    if (!k || /made in (the )?usa/i.test(k)) return null
    const next = new URL("/s", location.origin)
    next.searchParams.set("k", k + " made in usa")
    return {href: next.href, text: "Search \u201C" + k + " made in usa\u201D \u2192"}
  }

  // ---- the box: on top of Amazon's own left column ----
  let side = null, holder = null, frame = 0
  let loose = false // something around the column moves what is fixed in it (a transform): the box is then fixed from the body
  function build() {
    holder = el("div"); holder.id = "unclescan-holder"
    side = el("div", "unclescan-side"); side.id = "unclescan-side"
    const modes = el("div", "unclescan-modes"), always = el("label", "unclescan-always"), box = el("input"), track = el("div", "unclescan-track")
    for (const [id, name, does] of MODES) {
      const b = button("unclescan-mode", "", () => choose(id))
      b.dataset.mode = id
      b.append(el("b", null, name), el("span", null, does))
      modes.append(b)
    }
    track.append(el("i"))
    box.type = "checkbox"
    box.addEventListener("change", () => setAuto(box.checked))
    always.append(box, el("span", null, "Do this on every search"))
    side.append(el("div", "unclescan-name", "\u{1F1FA}\u{1F1F8} Uncle Scan"), modes, el("div", "unclescan-stats"), track,
      button("unclescan-go", "", once(() => running ? stop("", false) : checkAll(true))), el("div", "unclescan-note"), el("ul", "unclescan-tally"),
      always, el("a", "unclescan-more"), el("div", "unclescan-fine", RISK))
    const move = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (side.isConnected) place() }) }
    addEventListener("scroll", move, {passive: true})
    addEventListener("resize", move, {passive: true})
  }

  const TOP = 8
  function leftColumn() {
    const filters = document.querySelector("#s-refinements"), col = filters && (filters.closest(".sg-col-inner") || filters.parentElement)
    const r = col && col.getBoundingClientRect()
    return r && r.width >= 150 && r.width <= 480 && r.left + r.width / 2 < innerWidth / 2 ? col : null
  }
  // In the column's flow, above Amazon's filters, until the window's top reaches it; from there it stays in view
  // however far he scrolls, down to the end of the results. Without a left column: the window's lower left corner.
  function place() {
    const col = leftColumn(), set = (e, name, value) => { if (e.style[name] != value) e.style[name] = value }
    let stuck = false, at = null
    if (col) {
      if (holder.parentElement != col) col.prepend(holder)
      at = holder.getBoundingClientRect(); stuck = at.top < TOP
      const home = stuck && loose ? document.body : holder
      if (side.parentElement != home) home.append(side)
    } else {
      holder.remove()
      if (side.parentElement != document.body) document.body.append(side)
    }
    side.classList.toggle("unclescan-float", !col)
    side.classList.toggle("unclescan-stuck", stuck)
    const tall = side.offsetHeight, end = stuck ? X.region(document).getBoundingClientRect().bottom : 0
    const px = x => Math.round(x * 10) / 10 + "px"
    set(holder, "height", stuck ? px(tall) : "")
    set(side, "left", stuck ? px(at.left) : "")
    set(side, "width", stuck ? px(at.width) : "")
    const top = Math.min(TOP, end - tall)
    set(side, "top", stuck ? px(top) : "")
    if (stuck && !loose && Math.abs(side.getBoundingClientRect().top - top) > 2) { loose = true; document.body.append(side) }
  }

  function drawSide(n) {
    if (!side) build()
    const part = cls => side.querySelector(".unclescan-" + cls)
    for (const b of side.querySelectorAll(".unclescan-mode")) {
      b.classList.toggle("unclescan-on", b.dataset.mode == mode)
      if (b.dataset.mode == "all") put(b.lastChild, n.hidden ? n.hidden + " hidden now" : "hides nothing")
    }
    const asking = n.sellers.size, left = n.unread + n.failed
    put(part("stats"), n.busy ? "Checking: " + (n.all - n.busy) + " of " + n.all + " done" :
      asking ? "All read. Asking where " + (asking == 1 ? "one seller is" : asking + " sellers are") + "\u2026" : n.all + (n.all == 1 ? " item" : " items") + " on this page")
    part("track").hidden = !n.busy
    const wide = Math.round(100 * (n.all - n.busy) / n.all) + "%"
    if (part("track").firstChild.style.width != wide) part("track").firstChild.style.width = wide
    const work = n.busy || asking
    part("go").hidden = !work && !(begun && left)
    put(part("go"), work ? "Stop" : n.unread ? "Check the other " + left : left == 1 ? "Try the one again" : "Try the " + left + " again")
    part("note").hidden = !note
    put(part("note"), note)
    const says = [...n.says.values()].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.count - a.count)
    const sig = JSON.stringify(says), list = part("tally")
    if (list.__sig != sig) {
      list.__sig = sig
      list.replaceChildren(...says.map(s => { const li = el("li", "unclescan-k-" + s.kind); li.append(el("b", null, s.count), el("span", null, s.says)); return li }))
    }
    part("always").querySelector("input").checked = auto
    const more = searchUsa()
    part("more").hidden = !more
    if (more && part("more").href != more.href) { part("more").href = more.href; put(part("more"), more.text) }
    place()
  }

  // Everything judged and hidden: say so where the results were, and offer the ways on.
  let empty = null
  function drawEmpty(n) {
    const first = n.all && n.hidden == n.all ? document.querySelector(X.JUDGED) : null
    if (!first) { if (empty) { empty.remove(); empty = null } return }
    const more = searchUsa(), sig = [mode, n.all, more && more.href].join("|")
    if (empty && empty.__sig == sig && empty.isConnected) return
    if (empty) empty.remove()
    empty = el("div", "unclescan-empty")
    empty.id = "unclescan-empty"
    empty.__sig = sig
    const ways = el("div", "unclescan-ways")
    ways.append(button("unclescan-way", n.all == 1 ? "Show it with its label" : "Show all " + n.all + " with their labels", () => choose("all")))
    if (more) { const a = el("a", "unclescan-way", more.text); a.href = more.href; ways.append(a) }
    empty.append(el("b", null, (n.all == 1 ? "The one item here does not say" : "None of these " + n.all + " items says") + " made in USA" + (mode == "lenient" ? ", not even in part" : "") + "."), ways)
    ;(first.closest(".s-main-slot, .s-result-list") || first.parentElement).before(empty)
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
      if (err instanceof Blocked && auto) { auto = false; keep({auto}) }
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
    const link = (text, href, title) => links.append(away(text, href, title))
    if (p.sellerId && !rec.sellerRead) link("Where is the seller registered? \u2192", "/sp?seller=" + encodeURIComponent(p.sellerId),
      "Opens the seller's page. Uncle Scan reads the business address there and this box updates.")
    if (p.brand) links.append(records(p.brand))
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
      s.country ? "Uncle Scan noted: this seller's business is registered in " + O.land(s.country) + (us ? "" : ". A listing of theirs that says \u201Cmade in USA\u201D will be marked \u201CSays USA, but\u2026\u201D")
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
    auto = kept.auto === true
    if (auto) mode = MODES.some(m => m[0] == kept.mode) ? kept.mode : "strict"
    look()
    new MutationObserver(look).observe(document.body, {childList: true, subtree: true})
    document.addEventListener("visibilitychange", () => { if (!document.hidden) pump() })
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area != "local") return
        if (changes.auto && (changes.auto.newValue === true) != auto) {
          auto = changes.auto.newValue === true
          if (items.size) auto ? (mode == "all" ? choose("strict") : checkAll(true)) : stop("", false)
          if (auto && shownProduct) listing(true).catch(() => {})
        }
        let touched = false
        for (const key of Object.keys(changes)) {
          // a listing he has just opened in another tab: its result here now carries the full reading
          if (key.startsWith("p:")) {
            const item = items.get(key.slice(2)), rec = changes[key].newValue
            if (item && goodListing(rec)) { item.rec = recall(rec); item.state = "read"; touched = true }
            if (item && !rec) { item.rec = null; item.state = "title"; item.seller = null; item.asked = false; touched = true }
          }
          // a seller just looked up: what is theirs in this tab is judged again
          if (key.startsWith("s:") && changes[key].newValue) { settle(key.slice(2), changes[key].newValue); touched = true }
          if (key.startsWith("s:") && shownProduct && shownProduct.sellerId == key.slice(2) && changes[key].newValue) listing(true).catch(() => {})
        }
        if (touched) paint()
      })
    } catch (err) { /* the popup's switch will not reach this page; the box's still does */ }
  })
})()
