# Uncle Scan

A browser extension for Amazon. It checks the results of a search and keeps only the listings that say they are made
in the USA. On a listing's own page it shows, line by line, what the listing says about where it is made and
what speaks against it.

Who asked for what, and what Claude decided on its own, is in [AUTHORSHIP.md](AUTHORSHIP.md).

## Why it is needed

Amazon has no filter for where a thing is made. In December 2026 its search pages offered filters for brand,
seller, reviews, delivery and deals, none for origin (five searches looked at), and most listings carried no origin field at all (of 31
listings read then, 11 had one: clothing's "Import Designation" and food's "Country as Labeled"). What a
listing does say is spread over its title, its bullets, its detail rows and the brand's own text, and much of
it only sounds like a claim:

| The listing says | What it means | Label |
| --- | --- | --- |
| Made in USA, American-made, Product of USA | the seller's unqualified claim; by the FTC's rule, all or virtually all | Says made in USA |
| Made in USA **of imported and domestic material**, **with global components** | made here, with something taken back | USA in part |
| **Assembled** in USA, sewn, printed, packaged in USA | one step of the work | USA in part |
| Made in USA, and the seller is registered in Shenzhen; or the listing also says Imported | a contradiction | Says USA, but… |
| Imported, Made in China, Country as Labeled: Brazil | not made here | Imported / Made in … |
| a maker named "Shenzhen … Co., Ltd.", nothing else | not made here, most likely | Likely imported |
| **Made in the USA or Imported** (Amazon's own stock phrase) | the seller did not say | Origin not stated |
| **Designed** in California, USA company, ships from USA, American-made **trust** | says nothing about where it is made | Origin not stated |

## What it does

- **A page of results.** Every result gets a label. Amazon's page says nothing about origin and a title
  hardly ever does (none of 120 on 12 recorded result pages), so most start as "Not checked yet" and stay
  on the page: no filter hides what nobody has read. **check all**, in the bar at the foot, opens each listing
  for you and the ones that do not pass go, one by one; **always** beside it does that on every search page.
  The bar switches between **USA only**, **+ USA in part** and **Show all**, counts what each result says, and
  brings the hidden ones back, dimmed, at a click. A click on a label shows what was read. While a filter is
  on, what Uncle Scan has not judged is put away: ad strips, carousels, video ads, the recommendations at the
  foot, and the "More results" headings between them. When no result passes, a message where the results were
  says so with the count, and offers to show them or to search again with "made in usa".
- **A listing you open.** A box under the title gives the verdict and every line it rests on, with links to
  the brand's import records (ImportYeti), the FTC's Made in USA cases, and a search for US-made ones. The
  verdict is remembered for 30 days, so that listing's result is fully labelled from then on.
- **A seller's page you open.** Uncle Scan notes the country of the seller's registered business address
  (Amazon shows it there) and remembers it for 90 days. A listing that says "made in USA" from a seller
  registered abroad becomes "Says USA, but…".

## What it cannot do

It reads what the seller wrote and where the seller is registered. It cannot see the factory. A seller who
lies plainly, from a US address, passes; the box's link to the brand's import records is the next check, and
the label on the thing in your hand is the last. Its reading is rules over phrases, so new wording can fool
it either way: the first 31 real listings turned up "AMERICAN-MADE TRUST SINCE 1946" on a flashlight that
makes no claim at all, and a rule was added for it.

## What else exists (looked at 2026-12-20)

No store has an honest origin filter: Amazon and Walmart have none (the FTC wrote to both about sellers'
"Made in USA" claims on 2025-07-08), and eBay's is a field each seller fills in. Of the browser extensions
for this, the largest (Cultivate, about 40,000 users, paid by affiliate links, able to read every site) is gone
from the Chrome Web Store. The ones still listed copy the seller's own origin row, guess with AI, show only
where the seller is, or send what you browse to their servers. None was found that checks a claim against
the seller's registered country, and none that could be called verified.

## Reading in the background, and Amazon's rules

By default Uncle Scan makes no request of its own. It reads the pages you open, nothing else.

It can also check every result on a page for you: **check all** in the bar, or **always** beside it (in the
popup: "Check every search page by itself"). It then asks amazon.com for each unread result's page, one at a
time, at least 400 ms apart, without your sign-in (so it is not written into your browsing history), and for
the seller's page of each listing that claims USA. It works from the top of the window down, and only while
you look at the tab.

Amazon's Conditions of Use forbid automated tools on its site. While this was being built, a test browser
that had read 56 listings in a minute was shown: "Continued access by an unauthorized AI agent violates
Amazon's Conditions of Use, to which our customers have agreed." Whether to use this on your own account is
yours to decide. If Amazon answers with a robot check or that notice, Uncle Scan stops at once, says so in the
bar, switches "always" off and does not try again by itself. It also stops when three answers in a row are no
listings. A listing it could not read stays on the page, marked so.

## Privacy

It runs on `https://www.amazon.com/*` only, asks for no permission but storage, and talks to no server but
amazon.com. What it remembers (verdicts, sellers' countries, your setting) stays in this browser; "Forget
them" in the popup deletes it. The full policy is [PRIVACY.md](PRIVACY.md).

## Install (Brave or Chrome)

From the [Chrome Web Store](https://chromewebstore.google.com/detail/uncle-scan/ooihdahmbglgdcfmlpjimgimpjhmedjg). Or from this folder:

1. Open `brave://extensions` and switch on **Developer mode**.
2. **Load unpacked**, and pick this repo's `extension` folder (or drag the folder onto the page).

`tools/install.sh` opens that page and shows the folder in Finder. The browser runs the extension straight
from the folder, so do not move it; after a change, press the reload arrow on the extension's card.

## Tests

`make test` runs both on a test machine (see `tools/devbox.sh`):

- `tests/origin.test.js`: what the reader makes of listing text, much of it taken from real listings.
- `tests/e2e.js`: the extension in a real Chrome against `tests/site.js`, a stand-in store on the same
  machine built with the ids and classes of Amazon's result pages and its two listing layouts. Five parts run
  at the same time, each with its own store and browser. They check, among other things, that nothing unread
  is hidden, that nothing is requested by default, that checking goes one request at a time without cookies,
  and that a robot check stops it for good. No request leaves the machine.

## Files

- `extension/origin.js`: the reader. Text in, findings and a verdict out. No page, no network.
- `extension/extract.js`: takes a listing's own words out of Amazon's page (not those of the ads around it).
- `extension/content.js`: the labels, the bar, the box, the memory, the background reading.
- `extension/popup.*`: the settings.
- `store/`: the Chrome Web Store listing: every field's text in `listing.md`, and the pictures, which
  `make store` draws from the real extension on a demo shop (`tools/store.js`). `make zip` makes the package.

## License

Copyright (C) 2026 Jae Kwon. Free software under the GNO Network General Public License, version 6 or later,
with a strong attribution term: a work built on Uncle Scan must show "built on Uncle Scan" with links to this
repository and to the Chrome Web Store listing. The terms are in [LICENSE.md](LICENSE.md); the license is at
<https://gno.land/license>. No warranty.
