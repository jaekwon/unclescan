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
| Made in China, Country as Labeled: Brazil | not made here | Made in China, Made in Brazil |
| **Imported**, and no country named | not made here; the nearest thing to "from where" is the seller's registered address | Imported, seller in China; or Imported, country not named |
| a maker named "Shenzhen … Co., Ltd.", nothing else | not made here, most likely | Likely imported, maker in China |
| **Made in the USA or Imported** (Amazon's own stock phrase) | the seller did not say | Origin not stated |
| **Designed** in California, USA company, ships from USA, American-made **trust** | says nothing about where it is made | Origin not stated |

## What it does

- **A page of results.** Every item gets a label, sponsored ones in strips and carousels too, and a box at the
  top of Amazon's left column, in view however far you scroll, holds three large buttons. A page starts with
  everything on it: Amazon shows no origin there and a title hardly ever does (none of 120 on 12 recorded
  result pages), so most items start as "Not checked yet". Press **USA only** (or **+ USA in part**) and it
  opens each item's page for you; the ones that do not pass go as they are read, and with them the ads it
  cannot judge and the "More results" headings. The box counts what the items say and from where they come.
  **Show all** brings everything back, labelled. **Do this on every search** makes each search page start by
  itself. A press on one label checks that item alone and shows what was read under it.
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

Uncle Scan asks nothing of Amazon until you press a filter or a label, or tick "Do this on every search". It then
asks amazon.com for the page of each item not read yet, one at a time, at least 400 ms apart, without your
sign-in (so it is not written into your browsing history); and for the seller's page of each listing that claims
USA, or that says only "Imported". It works from the top of the window down, and only while you look at the tab.

