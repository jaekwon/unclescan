# Authorship: what came from Jae, what came from Claude

Uncle Scan exists because Jae Kwon asked how to find only goods that are actually manufactured in the USA, and
said a browser extension or APIs were fine if needed. The want, and the leave to build, are his.

Everything in this repo was written by Claude (Anthropic's model, run through Claude Code as Jae's assistant)
on 2026-12-20, 21, 22 and 31 (Pacific), at the prompts below. Commits up to 0.2.0 name Claude in a
`Co-Authored-By` line; by his rule later ones carry none. This file is the record of who did what: his prompts
verbatim, what each set, and what Claude decided on its own.

## Jae's prompts, verbatim, in order (times in UTC)

**1.** 2026-12-21, 00:56:

> how do i only find items that are actually manufactured in the USA? if need be make a browser extension or use
> APIs or something.

Set: the goal (only items actually made in the USA, with "actually" read as distrust of sellers' claims), and
leave to build a browser extension or use APIs if that is what it takes.

**2.** 2026-12-21, 05:39, after his first search with it:

> i can't find any precision scale. none are made in the USA?

Set: nothing by name. It showed a fault: with every result hidden the page was simply empty, and the bar said
"none say made in USA" when only titles had been read, which reads as "none are made in the USA". Claude
changed the bar's wording and added the message above the results with its three ways on (0.1.1).

**3.** 2026-12-21, 16:19:

> help me publish this browser extension

Set: publish it. Claude read it as the Chrome Web Store, the way PageReader went, and prepared everything the
store asks for (0.1.2). The upload, the dashboard and "Submit for review" are his hands: the browser does
not let extensions work on the store's own pages.

**4.** 2026-12-21, 16:43, to "Want me to create a public GitHub repo, jaekwon/unclescan, and push Uncle Scan's
code to it?":

> yes

Set: the repo is public on GitHub, which gives the store its privacy-policy and homepage links.

**5.** 2026-12-22, 22:04:

> the uncle scan extension doesn't work. it filters everything out. also it still shows any "more results"

Set: a filter must not empty the page, and "More results" must not be left on it. Both were Claude's faults.
"USA only" hid every result whose title did not say made in USA, and titles do not say (none of 120 on 12
recorded result pages). "More results" is a heading without a product link, and only strips with one were
hidden. Changed in 0.1.3, below.

**6.** 2026-12-23, 00:51, after loading 0.1.3:

> i just see a bunch of 'not checked yet'?

**7.** 00:53:

> items seem to disappear even before i click anything?

**8.** 00:55:

> how about instead of the bottom of the screen it shows in the white space left sidebar larger easier to use

**9.** 00:56:

> imported, imported from where? be specific.

**10.** 00:56:

> also make it work for sponsored items

Set (0.2.0): the box in the left column and its size; nothing goes before a press; an import says from where;
sponsored items are labelled and checked like results.

**11.** 2026-12-28, 01:55, and again 2026-12-31, 09:04:

> ok how do i publish this on google step me through

Set: nothing in the code; the steps of the upload, one at a time.

**12.** 2026-12-31, 09:08, before the upload:

> wait, can you make it work for europe too? each country. and i'm guessing amazon isn't in korea

Set (0.3.0): every Amazon store in Europe, each looking for its own country's goods. He guessed right about Korea:
Amazon has no store there, so Korea is a country to pick, not a store.

## Standing rules of his that shaped the work

- Nothing of his goes to Anthropic's hosted services; files on his own machines instead.
- No Python: the extension is JavaScript because a browser extension must be, the glue is `sh` and `awk`.
- Tests and browsers run on a test machine, never on his Mac.
- His tools keep what they learn on his machines and reach out as little as possible (the PageReader rule:
  "nothing leaves the browser").
- A button of his always works, does its whole job, and shows its effect where he clicked.
- Check a name before adding it to a page (every class and id here starts with `unclescan-`).
- A repo Claude works in gets this file.

## What Claude decided on its own

- **A browser extension, for Amazon first.** His earlier sessions show Amazon is where he shops. APIs were
  set aside for this part: Amazon offers its product data to affiliates and sellers, not to shoppers.
- **The name** "Uncle Scan" and the icon. A working name; his to change.
- **What counts as a claim.** The tiers in `extension/origin.js` (plain claim, claim with something taken back,
  one step named, hedge, American-sounding words, imported, maker or seller abroad) and the rule for mixing
  them: a statement that takes something back beats a plain claim, a contradiction is shown and not resolved.
  A US state or a short list of US cities counts as a US place; "Georgia" alone does not.
- **Three settings**: USA only, + USA in part, Show all. ("USA only" was the default until prompt 7.)
- **The seller's registered country as evidence against a claim**, read from Amazon's seller page.
- **Buyers' reviews are shown beside the verdict and never change it.**
- **Reading only pages he opens, by default.** The first build read every result in the background. In a test
  on Amazon itself (from the test machine, signed out) a browser that had read 56 listings in a minute was
  shown "Continued access by an unauthorized AI agent violates Amazon's Conditions of Use, to which our
  customers have agreed." Claude stopped all automated access to Amazon, did not work around the notice, and
  rebuilt the extension so that background reading happens only at his press or with a setting he turns on,
  stops at the first robot check, and never retries by itself. Whether to use it is left to him.
- **Background requests go without his sign-in** (`credentials: "omit"`), so they are not written into his
  account's browsing history.
- **Memory:** verdicts 30 days, sellers 90 days, at most about 3000 listings.
- **Tests against a stand-in store**, not against saved copies of Amazon's pages: `tests/site.js` rebuilds the
  two listing layouts from the ids and classes seen on the real pages. The real pages fetched while building
  (about 50, from his Mac and the test machine) were used to design and check the reader and are not in the repo.
- **Links** to ImportYeti and to the FTC's Made in USA page from the listing's box.
- **No remote at first.** Where it went was his call: public on GitHub since prompt 4.

For publishing (prompt 3):

- **The license** is his PageReader license unchanged but for the name and the address: the GNO Network GPL
  v6 with the strong attribution term ("built on Uncle Scan"). For PageReader he had said "Gno GPL with
  strong attribution"; Claude took that as his choice for his extensions.
- **The icon's colors** went from Amazon's navy and orange to the flag's blue and white, so the icon borrows
  no one's brand; the 128 picture got the store's 16-pixel margin.
- **The store pictures** show the real extension on a demo shop (the stand-in store, dressed up, with
  made-up goods and a note saying so), not Amazon's own pages: Claude does not drive Amazon any more, and
  made-up goods let no real brand be labelled in an advertisement.
- **The privacy answers** declare website content and web history, though nothing leaves the browser:
  Google's user data FAQ says data kept only on the device must be declared too.
- **The privacy policy** gives GitHub issues as the contact, not an email address.

For the filter that emptied the page (prompt 5, 0.1.3):

- **What nobody has read is not hidden.** It stays, marked "Not checked yet", the way he had asked another
  filter of his to treat what it does not know.
- **"check all" and "always" in the bar**, where he is looking, instead of a setting in the popup alone. "always"
  stays off until ticked, for him and for everyone, because of Amazon's rules.
- **Checking starts from the top of the window**, titles that claim USA first; a title that names another
  country is not checked at all.
- **"More results" goes while a filter is on**, and so do a heading with nothing under it, ad strips and
  carousels however late they load, and the recommendations at the foot of the page.
- **An answer that is not a listing** is "Could not be checked", never "does not say"; three in a row stop it.
  The "unauthorized AI agent" notice counts as a robot check.
- **Tested on recorded pages**: twelve Amazon result pages other people keep in public repositories as test
  files (2022 to 2026, several countries) were run through the extension on the test machine. They are not in
  this repo. Nothing was asked of Amazon.

For the box in the left column (prompts 6 to 10, 0.2.0):

- **One press does the whole job.** "USA only" checks and filters; "check all" and "always" of 0.1.3 are gone. A
  page starts with Show all; "Do this on every search" is the setting for starting by itself, off until ticked.
- **The box sits above Amazon's own filters** and stays in view on the way down. A page without a left column
  has it in the lower left corner.
- **"Imported" from where:** the country the listing names. When it names none (clothing often says just
  "Imported"), the seller's registered country, looked up once per seller after all listings are read, and
  labelled as the seller's: "Imported, seller in China". A seller in the US tells nothing, so the label stays
  "Imported, country not named".
- **Sponsored items** are found by the product number in the ad's link. Under a filter a strip stays while one
  product in it passes; banners, videos and frames without a readable product go.
- **A press on one label** checks that item alone and answers there. A double press counts as one.
- **The filters left the popup**; they are on the page.

For Europe (prompt 12, 0.3.0):

- **A country to pick**, in the box on every store, amazon.com too: most of Europe's countries have no Amazon of their
  own, and "each country" should not stop at the eleven that have one.
- **What a listing says is kept apart from what the shopper wants.** The reader notes who names which country; the
  verdict is worked out for the country picked, so another pick judges again what was read without asking for it again.
- **Nine languages, by rules, on the device.** No translation service: nothing leaves the browser.
- **"Made in the EU" is not "Made in Germany"**, and says so. A seller elsewhere in Europe does not contradict a European
  claim. "Imported" alone counts only for the USA: on European pages it is a word copied from the US listing.
- **The words were learned from public collections** of listings, XMarket and Amazon Berkeley Objects, 65,000 in all, on
  the test machine: samples read by eye, one product's languages held against each other, and every listing's US
  verdict compared with 0.2.0's. The collections are not in this repo; single sentences of the second are in the tests.
- **The box's name** is the local uncle's (Onkel, Oncle, Zio, Tío, Oom, Wuj Scan; Scan Amca). Its words stay English.
- **The README's last sections** (rules, privacy, install, tests, files, license), lost by Claude's slip in 0.2.0, are back.

## Not done, and said so

- He loaded it into his Brave himself on 2026-12-20 (his own command and his own drag). Claude has not seen
  it running there or on a signed-in Amazon session; what is known of it there is what he reports.
- The final build was not run against Amazon itself: after the notice above, only the stand-in store and the
  pages already saved were used. The first build's run on Amazon did label a real page of 48 results.
- Reading buyers' reviews was never seen working: the saved pages carry no reviews (Amazon loads them later).
- The European stores themselves were never visited: only a stand-in German store, twelve recorded result pages (one of
  amazon.es) and two recorded amazon.es listings.
- Amazon's stores outside America and Europe, and other shops (Walmart, eBay, Etsy, Target, Home Depot), are not covered.
