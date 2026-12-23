// extract.js: takes a listing's own words out of an Amazon page. Works on the page in the tab and on a
// page fetched in the background and parsed (so nothing here may need layout).
;(function (root) {
  "use strict"

  // Text of an element without its scripts and styles.
  function words(el) {
    if (!el) return ""
    let node = el
    if (el.querySelector && el.querySelector("script,style,noscript,template")) {
      node = el.cloneNode(true)
      node.querySelectorAll("script,style,noscript,template").forEach(n => n.remove())
    }
    return (node.textContent || "").replace(/[\u200b-\u200f\ufeff]/g, "").replace(/\s+/g, " ").trim()
  }

  // Amazon answers a robot with a puzzle or an apology instead of the page.
  function blocked(doc) {
    if (doc.querySelector('form[action*="validateCaptcha"], form[action*="/errors/validateCaptcha"]')) return true
    const title = (doc.title || "").toLowerCase()
    if (title.includes("robot check") || title.includes("something went wrong")) return true
    const body = doc.body ? (doc.body.textContent || "").slice(0, 3000).toLowerCase() : ""
    return body.includes("not a robot") || body.includes("automated access to amazon data") ||
      body.includes("unauthorized ai agent")
  }

  // The sections that speak of this listing, not of the others advertised around it.
  const BULLETS = "#feature-bullets li, #featurebullets_feature_div li, #productFactsDesktopExpander li, " +
    "#productFactsDesktop_feature_div li"
  const ROWS = "#productOverview_feature_div tr, #prodDetails tr, #productDetails_feature_div tr, " +
    "#item_details tr, #voyagerNorthstarATFData_feature_div tr, #technicalSpecifications_feature_div tr, " +
    "#productDetails_techSpec_section_1 tr, #productDetails_detailBullets_sections1 tr"
  const FACTS = ".product-facts-detail"
  const DETAIL_BULLETS = "#detailBullets_feature_div li, #detailBulletsWrapper_feature_div li"
  const PROSE = ["#productDescription", "#aplus_feature_div", "#aplusBrandStory_feature_div",
    "#important-information", "#bookDescription_feature_div"]
  const REVIEWS = '#cm-cr-dp-review-list [data-hook="review-body"], #cm-cr-dp-review-list [data-hook="review-collapsed"], ' +
    '[data-hook="review"] [data-hook="review-body"]'
  const LONGEST = 20000

  function product(doc) {
    const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)]
    const texts = [], rows = [], said = new Set()
    const text = (field, t) => {
      if (!t || t.length < 2 || said.has(t)) return
      said.add(t); texts.push({field, text: t.slice(0, LONGEST)})
    }
    const row = (key, value) => {
      key = key.replace(/[\s:]+$/, "").trim(); value = value.replace(/^[\s:]+/, "").trim()
      if (key && value && key.length < 80 && !rows.some(r => r.key == key && r.value == value)) rows.push({key, value: value.slice(0, 600)})
    }

    const title = words(q("#productTitle") || q("#title"))
    text("title", title)
    qa(BULLETS).forEach(li => text("bullet", words(li)))
    qa(ROWS).forEach(tr => { if (tr.children.length == 2) row(words(tr.children[0]), words(tr.children[1])) })
    qa(FACTS).forEach(d => {
      const left = d.querySelector(".a-col-left"), right = d.querySelector(".a-col-right")
      if (left && right) row(words(left), words(right))
    })
    qa(DETAIL_BULLETS).forEach(li => {
      const bold = li.querySelector(".a-text-bold")
      if (!bold) return
      const key = words(bold)
      row(key, words(li).slice(key.length))
    })
    PROSE.forEach(s => qa(s).forEach(el => text(s == "#productDescription" ? "description" : "from the brand", words(el))))

    const link = q("#sellerProfileTriggerId")
    let sellerId = null, sellerShown = null
    if (link) {
      sellerShown = words(link)
      const m = /[?&]seller=([A-Z0-9]+)/.exec(link.getAttribute("href") || "")
      sellerId = m ? m[1] : null
    }
    const merchant = words(q("#merchantInfoFeature_feature_div") || q("#merchant-info") ||
      q("#shipFromSoldByAbbreviatedODF_feature_div") || q("#shipsFromSoldBy_feature_div"))
    const amazonSells = !sellerId && /\bamazon(?:\.com)?\b/i.test(merchant)

    const byline = words(q("#bylineInfo"))
    const brand = byline.replace(/^Visit the\s+/i, "").replace(/\s+Store$/i, "").replace(/^Brand:\s*/i, "").trim() ||
      (rows.find(r => /^brand(?: name)?$/i.test(r.key)) || {}).value || null

    const asinInput = q("#ASIN") || q('input[name="ASIN"]')
    const canonical = q('link[rel="canonical"]')
    const fromLink = canonical && /\/dp\/([A-Z0-9]{10})/.exec(canonical.getAttribute("href") || "")
    const asin = (asinInput && asinInput.value) || (fromLink && fromLink[1]) || null

    const reviews = qa(REVIEWS).map(words).filter(Boolean).slice(0, 20)
    return {asin, title, brand, sellerId, sellerShown, amazonSells, texts, rows, reviews}
  }

  // The seller's own page: "Business Name:", "Business Address:" and its lines, the last one a country code.
  function seller(doc) {
    const box = doc.querySelector("#page-section-detail-seller-info")
    if (!box) return null
    const spans = [...box.querySelectorAll("span")].filter(s => !s.querySelector("span")).map(words).filter(Boolean)
    let name = null
    const address = []
    for (let i = 0; i < spans.length; i++) {
      if (/^business name:?$/i.test(spans[i])) name = spans[i + 1] && !/^business address:?$/i.test(spans[i + 1]) ? spans[i + 1] : null
      if (/^business address:?$/i.test(spans[i])) { address.push(...spans.slice(i + 1)); break }
    }
    const last = address[address.length - 1] || ""
    return {name, address, country: /^[A-Z]{2}$/.test(last) ? last : null}
  }

  // ---- a page of search results ----
  const JUDGED = '[data-component-type="s-search-result"][data-asin]:not([data-asin=""])'
  const HEADING = '[data-component-type="s-messaging-widget-results-header"], .s-messaging-widget-results-header'
  const FURNITURE = '#s-refinements, [data-component-type="s-result-info-bar"], [class*="pagination"], #unclescan-holder, #unclescan-empty'
  const PRODUCT = 'a[href*="/dp/"], a[href*="/gp/product/"], a[href*="/gp/aw/d/"], a[href*="/sspa/"], a[href*="/gp/slredirect"], a[href*="//aax-"]'

  const region = doc => doc.querySelector("#search") || (doc.querySelector(JUDGED) || {}).parentElement || null

  // The product a link leads to. An ad's link carries it inside its own address, encoded once or twice.
  function asinIn(href) {
    let s = String(href || "")
    for (let i = 0; i < 3; i++) {
      const m = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?![A-Z0-9])/.exec(s)
      if (m) return m[1]
      s = s.replace(/%25/g, "%").replace(/%2F/gi, "/")
    }
    return null
  }

  // Everything for sale on the page: [{box, asin, title, tile}]. A result is a box of Amazon's own; a product in a
  // sponsored strip, a carousel or a video ad ("tile") is whatever holds it and nothing of another product.
  function items(doc) {
    const within = region(doc), out = []
    if (!within) return out
    for (const box of doc.querySelectorAll(JUDGED))
      out.push({box, asin: box.getAttribute("data-asin"), title: words(box.querySelector('[data-cy="title-recipe"]') || box.querySelector("h2")), tile: false})
    const apart = [JUDGED, FURNITURE, HEADING].join(", "), links = [], boxes = new Set()
    for (const a of within.querySelectorAll(PRODUCT)) {
      const asin = a.closest(JUDGED + ", " + FURNITURE) ? null : asinIn(a.getAttribute("href"))
      if (asin) links.push({a, asin})
    }
    for (const {a, asin} of links) {
      if ([...boxes].some(b => b.contains(a))) continue
      let box = a.closest('[data-asin]:not([data-asin=""]), li')
      if (!box || box == within || !within.contains(box) || box.querySelector(apart)) {
        box = a
        for (let up = a.parentElement; up && up != within; up = up.parentElement) {
          if (up.querySelector(apart) || links.some(l => l.asin != asin && up.contains(l.a))) break
          box = up
        }
      }
      boxes.add(box)
      const own = box.getAttribute("data-asin") || ""
      out.push({box, asin: /^[A-Z0-9]{10}$/.test(own) ? own : asin, title: tileTitle(box), tile: true})
    }
    return out
  }
  // The longest thing its links, headings or picture say.
  function tileTitle(box) {
    const said = [box, ...box.querySelectorAll("*")].map(e => e.matches("a, h2, h3, h4") ? words(e) : e.matches("img[alt]") ? e.getAttribute("alt").trim() : "")
    return said.filter(t => t.length < 400).sort((a, b) => b.length - a.length)[0] || ""
  }

  const api = {words, blocked, product, seller, region, asinIn, items, JUDGED, FURNITURE, HEADING, PRODUCT}
  if (typeof module == "object" && module.exports) module.exports = api
  else root.UncleScanExtract = api
})(typeof globalThis != "undefined" ? globalThis : this)
