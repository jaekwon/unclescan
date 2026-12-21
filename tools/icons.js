// Draws the icon (a magnifying glass over stripes and a star) at each size the browser asks for.
// Run on the test machine: node tools/icons.js   (needs puppeteer; writes extension/icons/icon<N>.png)
const puppeteer = require("puppeteer")
const path = require("node:path")
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs><clipPath id="lens"><circle cx="54" cy="54" r="34"/></clipPath></defs>
  <rect width="128" height="128" rx="24" fill="#232f3e"/>
  <g clip-path="url(#lens)">
    <rect x="16" y="16" width="80" height="80" fill="#fff"/>
    <g fill="#b22234"><rect x="16" y="20" width="80" height="10"/><rect x="16" y="40" width="80" height="10"/><rect x="16" y="60" width="80" height="10"/><rect x="16" y="80" width="80" height="10"/></g>
    <rect x="16" y="16" width="40" height="44" fill="#3c3b6e"/>
    <path d="M38 25l3.5 10.8h11.3l-9.1 6.6 3.5 10.8-9.2-6.7-9.2 6.7 3.5-10.8-9.1-6.6h11.3z" fill="#fff"/>
  </g>
  <circle cx="54" cy="54" r="34" fill="none" stroke="#febd69" stroke-width="9"/>
  <path d="M80 80l28 28" stroke="#febd69" stroke-width="15" stroke-linecap="round"/>
</svg>`
;(async () => {
  const browser = await puppeteer.launch({headless: "new", args: ["--no-sandbox"]})
  const page = await browser.newPage()
  for (const size of [16, 32, 48, 128]) {
    await page.setViewport({width: size, height: size, deviceScaleFactor: 1})
    await page.setContent(`<body style="margin:0;background:transparent">${svg.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body>`)
    await page.screenshot({path: path.join(__dirname, "..", "extension", "icons", `icon${size}.png`), omitBackground: true})
  }
  await browser.close()
})()
