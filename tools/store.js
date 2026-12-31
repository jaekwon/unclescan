// Draws the Chrome Web Store pictures into store/: five 1280x800 screenshots and the 440x280 promo tile.
// They show the real extension at work on a demo shop: the stand-in store of tests/site.js, dressed up
// below, with made-up goods, and its German branch. Nothing here goes near Amazon.
// Run on the test machine: xvfb-run -a -s "-screen 0 1500x1200x24" node tools/store.js
// (needs puppeteer, Inter and a color emoji font; then ffmpeg makes the PNGs plain 24-bit, as the store asks)
const fs = require("node:fs"), path = require("node:path"), {execFileSync} = require("node:child_process")
const {serve} = require("../tests/site.js")
const {chrome, copyOf, extensionId, waitFor, state, panel, sleep} = require("../tests/rig.js")
const {svg: icon} = require("./icons.js")

const out = path.join(__dirname, "..", "store")
const W = 1280, H = 800, BAND = 76 // a caption band on top; the page fills the rest
const BLUE = "#0a3161", FONT = `'Inter Variable', Inter, 'Liberation Sans', sans-serif` // single quotes: it goes into style="..." too

// What the demo shop shows for each made-up listing: a picture (an emoji) and a price.
const LOOK = {
  B0TESTUSA1: ["🍳", "$24.90"], B0TESTUSA2: ["🥘", "$34.95"], B0TESTLIE1: ["🇺🇸", "$12.99"], B0TESTQUA1: ["🧦", "$21.00"],
  B0TESTHED1: ["🧦", "$13.99"], B0TESTIMP1: ["🧦", "$9.99"], B0TESTCAM1: ["📷", "$39.99"], B0TESTASM1: ["🗜️", "$89.00"],
  B0TESTPER1: ["🦙", "$18.50"], B0TESTWEA1: ["🔪", "$19.99"], B0TESTGONE: ["🏮", "$15.00"], B0TESTSIM1: ["☕", "$8.99"],
  B0TESTHON1: ["🍯", "$16.49"],
  B0TESTDE01: ["🔪", "49,90 €"], B0TESTDE02: ["🍲", "39,95 €"], B0TESTDE03: ["🇩🇪", "12,99 €"], B0TESTDE04: ["🛠️", "89,00 €"], B0TESTDE05: ["🛁", "24,99 €"],
  B0TESTDE06: ["🕯️", "9,99 €"], B0TESTDE07: ["🐑", "69,00 €"], B0TESTDE08: ["☕", "27,50 €"], B0TESTDE09: ["🍵", "8,90 €"], B0TESTDE10: ["🧦", "13,99 €"],
}

// Runs in each page before its own scripts: the demo shop's look. It touches only the shop's elements.
function dress(look, font) {
  const css = `
  html { scrollbar-width: none } html::-webkit-scrollbar { display: none }
  body { margin: 0; font: 14px/1.4 ${font}; background: #eef1f4; color: #1d2329 }
  a { color: #1d2329; text-decoration: none }
  .unclescan-side { scrollbar-width: none } /* as on a Mac */
  .demo-top { display: flex; align-items: center; gap: 22px; height: 54px; padding: 0 24px; background: #fff; border-bottom: 1px solid #dde2e7 }
  .demo-logo { font-weight: 800; font-size: 18px; letter-spacing: -.01em }
  .demo-search { flex: 0 1 480px; height: 32px; border: 1px solid #c9d1d9; border-radius: 16px; padding: 0 16px; display: flex; align-items: center; background: #f7f9fa }
  .demo-note { margin-left: auto; font-size: 12px; color: #6b7682 }
  #search { padding: 14px 24px 90px }
  .s-main-slot { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; align-items: start }
  #unclescan-empty + .s-main-slot { margin-top: 18px }
  .s-desktop-content { gap: 20px } .s-asin { min-height: 0 !important } #s-refinements { font-size: 13px; color: #6b7682 } #s-refinements b { display: block; margin: 0 0 4px; color: #1d2329 }
  .s-main-slot > .s-widget { grid-column: 1 / -1 }
  #info-bar, #s-refinements, #top-ad, #carousel, #more-1, #more-2, #more-3, #video-ad, #late-carousel, #late-ad, #related, #help, #rhf { display: none }
  #results-header h2 { display: inline; font-size: 16px; margin: 0 8px 0 0 } #results-header span { color: #6b7682; font-size: 13px }
  #ad-strip, #ad-strip a { font-size: 12px; color: #6b7682 }
  #pager { text-align: center; font-size: 13px }
  .s-result-item[data-asin=""] { display: none }
  .s-result-item.s-asin { background: #fff; border-radius: 10px; padding: 10px; box-shadow: 0 1px 2px rgba(0,0,0,.08) }
  .demo-img { height: 88px; display: flex; align-items: center; justify-content: center; font-size: 52px; background: #f5f7f9; border-radius: 8px; margin: 6px 0 8px }
  .s-result-item h2 { font-size: 14px; font-weight: 600; margin: 0 0 4px; line-height: 1.3 }
  .a-price { font-weight: 700; font-size: 16px }
  #dp { padding: 18px 24px }
  #ppd { display: grid; grid-template-columns: 300px 1fr 220px; gap: 28px; align-items: start }
  .demo-hero { height: 300px; display: flex; align-items: center; justify-content: center; font-size: 150px; background: #fff; border-radius: 12px }
  #productTitle { font-size: 24px; line-height: 1.25 } #title { margin: 0 0 10px }
  #bylineInfo { color: #2a6db0; font-size: 13px }
  #feature-bullets h1, #productFactsDesktopExpander h3 { font-size: 16px; margin: 18px 0 6px }
  #productOverview_feature_div table { border-collapse: collapse; margin: 8px 0 } #productOverview_feature_div td { padding: 2px 14px 2px 0 }
  #prodDetails th { text-align: left; padding-right: 14px; color: #6b7682 }
  #rightCol { background: #fff; border-radius: 12px; padding: 16px; font-size: 13px }
  .demo-buy { font-size: 22px; font-weight: 700; margin-bottom: 10px }
  .demo-cart { display: block; text-align: center; padding: 8px; margin: 10px 0 12px; border-radius: 18px; background: #1d2329; color: #fff; font-weight: 600 }
  #sellerProfileTriggerId { color: #2a6db0 }`
  if (!/^https?:$/.test(location.protocol)) return // the shop's pages only, not the popup or the picture pages
  document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style")
    style.textContent = css
    document.head.append(style)
    // the shop has no ad strips, and filters of its own under the box
    const strips = () => { for (const e of document.querySelectorAll("#top-ad, #ad-strip, #carousel, #video-ad, #frame-ad, #late-carousel, #late-ad, #rhf")) e.remove() }
    strips(); new MutationObserver(strips).observe(document.body, {childList: true, subtree: true})
    const filters = document.getElementById("s-refinements"), german = location.hostname.endsWith(".de")
    if (filters) filters.innerHTML = german ? "<b>Preis</b><a>Bis 25 €</a><a>25 bis 50 €</a><a>Ab 50 €</a>" : "<b>Price</b><a>Under $25</a><a>$25 to $50</a><a>Over $50</a>"
    const q = new URLSearchParams(location.search).get("k")
    const top = document.createElement("div")
    top.className = "demo-top"
    for (const [cls, text] of [["demo-logo", "Demo Shop"], ["demo-search", q || "made in usa"], ["demo-note", "A demo shop: the goods are made up"]]) {
      const e = document.createElement("span"); e.className = cls; e.textContent = text; top.append(e)
    }
    document.body.prepend(top)
    for (const card of document.querySelectorAll('[data-component-type="s-search-result"][data-asin]')) {
      const l = look[card.getAttribute("data-asin")]
      if (!l) continue
      const img = document.createElement("div"); img.className = "demo-img"; img.textContent = l[0]
      card.querySelector(".sg-col-inner").prepend(img)
      card.querySelector(".a-price").textContent = l[1]
    }
    const asin = document.getElementById("ASIN"), l = asin && look[asin.value]
    if (l) {
      const hero = document.createElement("div"); hero.className = "demo-hero"; hero.textContent = l[0]
      document.getElementById("ppd").prepend(hero)
      const right = document.getElementById("rightCol")
      const price = document.createElement("div"); price.className = "demo-buy"; price.textContent = l[1]
      const cart = document.createElement("span"); cart.className = "demo-cart"; cart.textContent = "Add to cart"
      right.prepend(price, cart)
    }
  })
}

// One picture: a caption band over what the page showed.
const band = (title, sub) => `<div style="height:${BAND}px;box-sizing:border-box;background:${BLUE};color:#fff;display:flex;align-items:center;gap:16px;padding:0 34px;font-family:${FONT}">
  <b style="font-size:27px;letter-spacing:-.01em">${title}</b><span style="font-size:17px;opacity:.82">${sub}</span></div>`
const png = buf => "data:image/png;base64," + buf.toString("base64")

async function compose(page, file, width, height, html) {
  await page.setViewport({width, height, deviceScaleFactor: 1})
  await page.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0;width:${width}px;height:${height}px;overflow:hidden">${html}</body>`)
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => Promise.all([...document.images].map(i => i.decode())))
  const tmp = path.join(out, ".tmp.png")
  await page.screenshot({path: tmp})
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", tmp, "-pix_fmt", "rgb24", path.join(out, file)])
  fs.rmSync(tmp)
  console.log("made store/" + file)
}

;(async () => {
  fs.mkdirSync(out, {recursive: true})
  const site = await serve()
  const dir = copyOf(m => { m.content_scripts[0].matches = [site.origin + "/*", "http://www.amazon.de/*"] })
  const id = extensionId(dir)
  const {browser, close} = await chrome(dir, {width: W, height: H - BAND, args: ["--host-resolver-rules=MAP * 127.0.0.1"]})
  const fail = why => { throw new Error(why) }
  try {
    const page = await browser.newPage()
    await page.setViewport({width: W, height: H - BAND, deviceScaleFactor: 1})
    await page.evaluateOnNewDocument(dress, LOOK, FONT)
    const shot = () => page.screenshot()

    // The shopper has looked at a seller's page and opened a few listings: Uncle Scan remembers what they said.
    await page.goto(site.origin + "/sp?seller=SELLERCN01")
    ;(await waitFor(() => page.$("#unclescan-seller"))).ok || fail("no seller note")
    for (const asin of ["B0TESTUSA1", "B0TESTUSA2", "B0TESTQUA1", "B0TESTIMP1", "B0TESTCAM1", "B0TESTHON1", "B0TESTLIE1"]) {
      await page.goto(site.origin + "/dp/" + asin)
      ;(await waitFor(() => panel(page))).ok || fail("no verdict box on " + asin)
    }
    const p = await panel(page)
    p.cls == "mixed" || fail("the flag's listing is not marked Says USA, but: " + p.text)
    await sleep(300)
    const listing = await shot()

    // A search for "made in usa": everything labelled, some read and some not; then the rest checked and the filter on.
    await page.goto(site.origin + "/s?k=made+in+usa")
    let got = await waitFor(async () => { const s = await state(page); return s.stats && s.cards.length == 13 && s.cards.every(c => c.badge) && s }, 20000)
    got.ok || fail("results not labelled: " + JSON.stringify(got.value))
    await sleep(1200)
    const all = await shot()
    await page.click('#unclescan-side [data-mode="strict"]')
    got = await waitFor(async () => { const s = await state(page); return s.go == null && s.cards.filter(c => c.shown).length == 3 && / on this page$/.test(s.stats) && s }, 20000)
    got.ok || fail("not three left: " + JSON.stringify(await state(page)))
    await sleep(400)
    const usaOnly = await shot(), says = JSON.stringify(got.value.says)

    // The German branch, every item read and all of them shown.
    await page.goto(`http://www.amazon.de:${site.port}/s?k=haushalt`)
    ;(await waitFor(async () => (await state(page)).stats)).ok || fail("no box")
    await page.click('#unclescan-side [data-mode="strict"]')
    got = await waitFor(async () => { const s = await state(page); return s.go == null && s.cards.filter(c => c.shown).length == 2 && / on this page$/.test(s.stats) && s }, 20000)
    got.ok || fail("not two left in the German branch: " + JSON.stringify(await state(page)))
    await page.click('#unclescan-side [data-mode="all"]')
    await sleep(400)
    const german = await shot()

    // The popup, as it opens from the toolbar.
    await page.setViewport({width: 368, height: 760, deviceScaleFactor: 1})
    await page.goto(`chrome-extension://${id}/popup.html`)
    await waitFor(() => page.evaluate(() => /Remembers \d+ listings/.test(document.getElementById("kept").textContent)))
    const box = await page.evaluate(() => { const r = document.body.getBoundingClientRect(); return {width: Math.ceil(r.width), height: Math.ceil(r.height)} })
    const popup = await page.screenshot({clip: {x: 0, y: 0, width: box.width, height: Math.min(box.height, 760)}})

    // The pictures, made on a page of their own (the popup page forbids inline images, and the shop is dressed).
    const art = await browser.newPage()
    const img = buf => `<img src="${png(buf)}" style="display:block">`
    await compose(art, "1-usa-only.png", W, H, band("USA only", "of 13 results for “made in usa”, three say so") + img(usaOnly))
    await compose(art, "2-every-item-labelled.png", W, H, band("Every item gets a label", "solid when its listing was read, dashed when only the title was") + img(all))
    await compose(art, "3-listing.png", W, H, band("Says USA, but…", "a listing you open is read line by line, and the seller’s address is checked") + img(listing))
    await compose(art, "4-europe.png", W, H, band("Europe too", "each store looks for its own country, or for any you pick") + img(german))
    const why = [
      ["Three buttons on the page", "USA only, + USA in part, or show all with labels."],
      ["Plain labels", "Says made in USA, USA in part, Says USA but…, Imported, Origin not stated."],
      ["Stays in your browser", "Runs on Amazon's American and European stores only. No server, no account, no tracking."],
    ].map(([t, s]) => `<div style="margin:0 0 26px"><div style="font-size:24px;font-weight:700;margin-bottom:4px">${t}</div><div style="font-size:18px;color:#3a434d;line-height:1.4">${s}</div></div>`).join("")
    await compose(art, "5-popup.png", W, H, band("The popup", "what the labels mean, and the switch for every search") +
      `<div style="height:${H - BAND}px;background:#eef1f4;display:flex;align-items:center;justify-content:center;gap:80px;font-family:${FONT};color:#1d2329">
        <div style="width:470px">${why}</div>
        <img src="${png(popup)}" style="display:block;border-radius:10px;box-shadow:0 10px 34px rgba(10,49,97,.28);max-height:${H - BAND - 40}px">
      </div>`)
    await compose(art, "promo-440x280.png", 440, 280,
      `<div style="width:440px;height:280px;background:${BLUE};color:#fff;display:flex;align-items:center;gap:22px;padding:0 30px;box-sizing:border-box;font-family:${FONT}">
        ${icon.replace("<svg ", '<svg width="124" height="124" style="flex:none" ')}
        <div><div style="font-size:40px;font-weight:800;letter-spacing:-.02em;line-height:1">Uncle Scan</div>
        <div style="font-size:17px;line-height:1.35;margin-top:12px;opacity:.9">Reads the fine print<br>on “Made in …”</div></div>
      </div>`)
    console.log("the box on the first picture: " + says)
  } finally {
    await close()
    await site.close()
  }
})().catch(err => { console.error(err); process.exit(1) })
