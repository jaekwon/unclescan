// What the browser tests share: a Chrome with the extension loaded, and a way to wait.
const crypto = require("node:crypto")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const puppeteer = require("puppeteer")

const extension = path.join(__dirname, "..", "extension")
const sleep = ms => new Promise(r => setTimeout(r, ms))

// Tries until fn answers with something: {ok, ms, value}.
async function waitFor(fn, ms = 15000, every = 200) {
  const t0 = Date.now()
  let last
  while (Date.now() - t0 < ms) {
    try { last = await fn(); if (last) return {ok: true, ms: Date.now() - t0, value: last} } catch (err) { last = err.message }
    await sleep(every)
  }
  return {ok: false, ms: Date.now() - t0, value: last}
}

// A copy of the extension, with its manifest changed by `edit` (the tests point it at their own site).
function copyOf(edit) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "unclescan-ext-")))
  fs.cpSync(extension, dir, {recursive: true})
  if (edit) {
    const file = path.join(dir, "manifest.json")
    const manifest = JSON.parse(fs.readFileSync(file, "utf8"))
    edit(manifest)
    fs.writeFileSync(file, JSON.stringify(manifest, null, 2))
  }
  return dir
}

// Chrome names an unpacked extension after the folder it was loaded from.
function extensionId(dir) {
  const hex = crypto.createHash("sha256").update(fs.realpathSync(dir)).digest("hex").slice(0, 32)
  return [...hex].map(c => String.fromCharCode(97 + parseInt(c, 16))).join("")
}

// A fresh profile each time: a kept one goes on running an old copy of an unpacked extension.
async function chrome(dir = extension, {width = 1400, height = 1000, args = []} = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "unclescan-profile-"))
  const browser = await puppeteer.launch({
    headless: false, pipe: true, enableExtensions: [dir], userDataDir: profile,
    defaultViewport: {width, height},
    args: ["--no-sandbox", "--disable-backgrounding-occluded-windows", `--window-size=${width},${height + 90}`, "--window-position=0,0", ...args],
  })
  return {
    browser,
    async close() {
      await browser.close().catch(() => {})
      fs.rmSync(profile, {recursive: true, force: true})
      if (dir != extension) fs.rmSync(dir, {recursive: true, force: true})
    },
  }
}

// What Uncle Scan has put on a page of results.
const state = page => page.evaluate(() => {
  const text = e => e ? e.textContent.replace(/\s+/g, " ").trim() : null
  const side = document.querySelector("#unclescan-side"), empty = document.querySelector("#unclescan-empty")
  const part = cls => { const e = side && side.querySelector(".unclescan-" + cls); return e && !e.hidden ? text(e) : null }
  const shown = e => e.getClientRects().length > 0
  const told = (c, asin) => {
    const b = c.querySelector(":scope > .unclescan-badge")
    return {asin, badge: text(b), cls: b ? ([...b.classList].find(x => x.startsWith("unclescan-v-")) || "").slice(12) : null,
      byTitle: b ? b.classList.contains("unclescan-by-title") : null, shown: shown(c), dim: c.classList.contains("unclescan-dim"),
      lines: text(c.querySelector(":scope > .unclescan-lines")), tip: b ? b.title : null}
  }
  const asinOf = t => (/dp(?:\/|%2F|%252F)([A-Z0-9]{10})/.exec([t, ...t.querySelectorAll("a")].map(a => a.getAttribute("href") || "").join(" ")) || [])[1]
  return {
    stats: part("stats"), go: part("go"), note: part("note"), message: empty ? text(empty) : null,
    says: side ? Object.fromEntries([...side.querySelectorAll(".unclescan-tally li")].map(li => [text(li.lastChild), +text(li.firstChild)])) : null,
    mode: side ? ((side.querySelector(".unclescan-on") || {}).dataset || {}).mode || null : null,
    hides: side ? text(side.querySelector('[data-mode="all"] span')) : null,
    more: side && !side.querySelector("a.unclescan-more").hidden ? side.querySelector("a.unclescan-more").getAttribute("href") : null,
    always: side ? side.querySelector(".unclescan-always input").checked : null,
    seen: Object.fromEntries([...document.querySelectorAll("#search [id], #rhf")].filter(e => !/^unclescan/.test(e.id)).map(e => [e.id, shown(e)])),
    cards: [...document.querySelectorAll('[data-component-type="s-search-result"][data-asin]:not([data-asin=""])')].map(c => told(c, c.getAttribute("data-asin"))),
    tiles: [...document.querySelectorAll(".unclescan-tile")].map(t => told(t, asinOf(t))), // sponsored items, wherever they stand
  }
})

// What it has put on a listing's page.
const panel = page => page.evaluate(() => {
  const p = document.querySelector("#unclescan-panel")
  if (!p) return null
  return {cls: ([...p.classList].find(x => x.startsWith("unclescan-v-")) || "").slice(12), text: p.innerText.replace(/\s+/g, " ").trim(),
    links: [...p.querySelectorAll(".unclescan-links a")].map(a => ({text: a.textContent, href: a.getAttribute("href")})),
    underTitle: !!document.querySelector("#title_feature_div") && document.querySelector("#title_feature_div").nextElementSibling == p}
})

module.exports = {extension, sleep, waitFor, copyOf, extensionId, chrome, state, panel}
