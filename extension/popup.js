// The popup: the same three-way switch as the bar on Amazon's pages, the background-reading switch,
// and the memory of what was read.
"use strict"
const NAMES = {strict: "USA only", lenient: "USA only, plus USA in part", all: "everything, labelled"}
const modes = document.getElementById("modes")
const auto = document.getElementById("auto")
const said = document.getElementById("said")
const kept = document.getElementById("kept")

function mark(mode) {
  for (const b of modes.querySelectorAll("button")) b.classList.toggle("on", b.dataset.mode == mode)
}

async function count() {
  const all = await chrome.storage.local.get(null)
  const listings = Object.keys(all).filter(k => k.startsWith("p:")).length
  const sellers = Object.keys(all).filter(k => k.startsWith("s:")).length
  kept.textContent = "Remembers " + listings + " listing" + (listings == 1 ? "" : "s") + " and " + sellers + " seller" + (sellers == 1 ? "" : "s") + "."
}

modes.addEventListener("click", async ev => {
  const b = ev.target.closest("button")
  if (!b) return
  await chrome.storage.local.set({mode: b.dataset.mode})
  mark(b.dataset.mode)
  said.textContent = "Now showing " + NAMES[b.dataset.mode] + ". Open Amazon tabs follow at once."
})

auto.addEventListener("change", async () => {
  await chrome.storage.local.set({auto: auto.checked})
  said.textContent = auto.checked ? "Background reading is on. Open Amazon result pages start reading now."
    : "Background reading is off. Nothing is asked of Amazon unless you open it."
})

document.getElementById("forget").addEventListener("click", async () => {
  const all = await chrome.storage.local.get(null)
  const keys = Object.keys(all).filter(k => k.startsWith("p:") || k.startsWith("s:"))
  await chrome.storage.local.remove(keys)
  await count()
  said.textContent = "Forgot " + keys.length + ". Each listing is read again when you next open it."
})

chrome.storage.local.get({mode: "strict", auto: false}).then(s => { mark(s.mode); auto.checked = s.auto === true })
chrome.storage.onChanged.addListener((changes, area) => {
  if (area != "local") return
  if (changes.auto) auto.checked = changes.auto.newValue === true
  if (changes.mode) mark(changes.mode.newValue)
  count()
})
count()
