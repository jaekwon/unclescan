// The popup: the switch for every search, what the labels mean, and the memory of what was read.
// The filters themselves are in the box on Amazon's search pages.
"use strict"
const auto = document.getElementById("auto")
const said = document.getElementById("said")
const kept = document.getElementById("kept")

async function count() {
  const all = await chrome.storage.local.get(null)
  const listings = Object.keys(all).filter(k => k.startsWith("p:")).length
  const sellers = Object.keys(all).filter(k => k.startsWith("s:")).length
  kept.textContent = "Remembers " + listings + " listing" + (listings == 1 ? "" : "s") + " and " + sellers + " seller" + (sellers == 1 ? "" : "s") + "."
}

auto.addEventListener("change", async () => {
  await chrome.storage.local.set({auto: auto.checked})
  said.textContent = auto.checked ? "On. Open search pages start checking now."
    : "Off. Nothing is asked of Amazon unless you ask for it."
})

document.getElementById("forget").addEventListener("click", async () => {
  const all = await chrome.storage.local.get(null)
  const keys = Object.keys(all).filter(k => k.startsWith("p:") || k.startsWith("s:"))
  await chrome.storage.local.remove(keys)
  await count()
  said.textContent = "Forgot " + keys.length + ". Each listing is read again when you next open it."
})

chrome.storage.local.get({auto: false}).then(s => { auto.checked = s.auto === true })
chrome.storage.onChanged.addListener((changes, area) => {
  if (area != "local") return
  if (changes.auto) auto.checked = changes.auto.newValue === true
  count()
})
count()
