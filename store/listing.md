# Uncle Scan on the Chrome Web Store: what goes in each field

Everything the developer dashboard asks for, in the order its tabs ask. The pictures beside this file are
drawn by `make store` (on the test machine) from the real extension on a demo shop.

## Package

`unclescan.zip`, made by `make zip`: the `extension/` folder with `LICENSE.md` beside the manifest.

## Store listing tab

**Title** and **Summary** come from the manifest: "Uncle Scan"; "On Amazon, keeps only what says it is made in the
USA, sponsored items too, and shows what each listing says about where it is made."

**Description:**

```
Amazon has no filter for where a thing is made. Uncle Scan adds one, and reads the fine print for you.

ON A PAGE OF RESULTS
Every item gets a label, sponsored ones too, and a box at the top of the left column has three buttons:
• USA only: opens each item's page for you and keeps what says it is made in the USA, with nothing against it
• + USA in part: also "assembled in USA" or "made with imported materials"
• Show all: hide nothing, label everything (how a page starts: nothing goes until you press)
The box counts what the items say, and names where the imported ones come from when the listing or its seller's address tells. Press a single label to check just that item.

ON A LISTING YOU OPEN
A box under the title gives the verdict and every line it rests on, with links to the brand's import records and to the FTC's cases.

THE LABELS
• Says made in USA: the seller's own unqualified claim (by FTC rule, "all or virtually all")
• USA in part: one step named (assembled, sewn, printed) or imported materials admitted
• Says USA, but…: the listing contradicts itself, or the seller or maker is registered abroad
• Made in …, Imported: the country when the listing names it, otherwise where its seller or maker is ("likely" when only that says so)
• Origin not stated: nothing, or only "Designed in California", or the stock phrase "Made in the USA or Imported"

WHAT DOESN'T COUNT
"American-made quality you can trust", "USA company" and "ships from our USA warehouse" say nothing about where a thing was made, and Uncle Scan doesn't count them. A US claim from a seller registered abroad is shown as a contradiction, not a pass.

WHAT IT CAN'T DO
It reads what the seller wrote and where the seller is registered. It can't see the factory: a seller who lies plainly from a US address will pass. The import records are the next check; the label on the thing in your hand is the last.

PRIVATE
• Runs on amazon.com only, and asks for no permission but storage
• No server, no account, no analytics, no ads
• What it learns stays in your browser; "Forget them" in the popup deletes it

CHECKING, AND AMAZON'S RULES
Uncle Scan asks nothing of Amazon until you press a filter or a label, or tick "Do this on every search". It then opens each item's page, and the seller's where that settles something, one at a time and without your sign-in. Amazon's Conditions of Use forbid automated tools, and the site may answer with a robot check, at which point Uncle Scan stops and switches "every search" off.

The screenshots show a demo shop with made-up goods.
Uncle Scan is not affiliated with or endorsed by Amazon.
Source code and license: https://github.com/jaekwon/unclescan
```

**Category:** Shopping. **Language:** English (United States).

**Graphic assets:**

- Store icon: `extension/icons/icon128.png`
- Screenshots, in this order: `1-usa-only.png`, `2-every-item-labelled.png`, `3-listing.png`,
  `4-nothing-passes.png`, `5-popup.png` (1280x800, 24-bit PNG)
- Small promo tile: `promo-440x280.png` (the store shows items without one after those with one)
- Marquee and video: none

**Additional fields:** Homepage URL `https://github.com/jaekwon/unclescan`; Support URL
`https://github.com/jaekwon/unclescan/issues`; Official URL none; Mature content: no.

## Privacy tab

**Single purpose:**

```
Uncle Scan labels the search results and listings on Amazon's US site by what they say about where the product is made, and can hide the ones that do not say they are made in the USA.
```

**Permission justification, storage:**

```
Keeps, in this browser only, the filter the user pressed last, whether every search page is checked by itself, and the verdicts already worked out (listings for 30 days, sellers' countries for 90 days), so a listing read once is labelled at once the next time. Nothing is synced or sent anywhere; the popup's "Forget them" deletes it.
```

**Host permission justification** (the content script on `https://www.amazon.com/*`):

```
The extension's only job is on Amazon's US site: its content script reads the search results, listings and seller pages the user opens there to find what each listing says about where it is made, and draws its labels, filter box and verdict box on those pages. It runs on no other site.
```

**Remote code:** "No, I am not using remote code."

**Data usage, what it collects:** tick **Web history** (it keeps the listings it has read, with title and
time, for 30 days) and **Website content** (it reads the text of the Amazon pages the user opens). Google's
user data FAQ says data kept only on the device must be declared too. Nothing else applies: no personal,
health, financial, authentication or location data, no communications, no user activity.

**Certify** all three: not sold or transferred to third parties; not used or transferred for purposes
unrelated to the single purpose; not used to determine creditworthiness or for lending.

**Privacy policy URL:** `https://github.com/jaekwon/unclescan/blob/main/PRIVACY.md`

## Distribution tab

Free of charge; Visibility **Public**; all regions.

## Test instructions tab (for the reviewer)

```
No sign-in needed. On https://www.amazon.com search for "wool socks made in usa": each item gets a label, and a box at the top of the left column has the buttons USA only, + USA in part and Show all. Press USA only: the listings are read one by one, and those that do not say made in USA disappear. Show all brings them back with their labels. Open any listing to see the verdict box under its title. "Do this on every search" is off by default.
```
