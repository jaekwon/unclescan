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
  const bar = document.querySelector("#unclescan-bar")
  const part = cls => { const e = bar && bar.querySelector(cls); return e && !e.hidden ? text(e) : null }
  const seen = id => { const e = document.getElementById(id); return e ? e.getClientRects().length > 0 : null }
  const cards = [...document.querySelectorAll('[data-component-type="s-search-result"][data-asin]')].filter(c => c.getAttribute("data-asin"))
  return {
    bar: part(".unclescan-stats"), reveal: part(".unclescan-reveal"), read: part(".unclescan-read"), note: part(".unclescan-note"),
    mode: bar ? ((bar.querySelector(".unclescan-on") || {}).dataset || {}).mode || null : null,
    more: bar && !bar.querySelector(".unclescan-more").hidden ? bar.querySelector(".unclescan-more").getAttribute("href") : null,
    always: bar ? bar.querySelector(".unclescan-always input").checked : null,
    seen: Object.fromEntries([...document.querySelectorAll("#search [id], #rhf")].filter(e => !/^unclescan/.test(e.id)).map(e => [e.id, seen(e.id)])),
    cards: cards.map(c => {
      const b = c.querySelector(":scope > .unclescan-badge")
      return {asin: c.getAttribute("data-asin"), badge: text(b),
        cls: b ? ([...b.classList].find(x => x.startsWith("unclescan-v-")) || "").slice(12) : null,
        byTitle: b ? b.classList.contains("unclescan-by-title") : null,
        shown: getComputedStyle(c).display != "none", dim: c.classList.contains("unclescan-dim"),
        lines: text(c.querySelector(":scope > .unclescan-lines")), tip: b ? b.title : null}
    }),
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
