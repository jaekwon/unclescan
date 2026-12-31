# Uncle Scan Privacy Policy

**Last updated:** December 31, 2026

## In short

Uncle Scan works inside your browser. It sends nothing to its developer or to anyone else: it has no server,
no analytics, no account and no ads.

## What it reads

On twelve Amazon stores only (`www.amazon.` followed by `com`, `co.uk`, `de`, `fr`, `it`, `es`, `nl`, `se`, `pl`,
`com.be`, `ie` or `com.tr`), and on no other site: the search results, listing pages and seller pages
you open there. From them it reads what each listing says about where it is made (its title, bullet points
and detail rows), the seller's name, and the country of the seller's registered business address as Amazon
shows it.

## What it keeps, and where

In the browser's own storage for extensions (`chrome.storage.local`), on this device only:

- **Listings it has read:** each one's Amazon ID, title (at most 160 characters), brand, seller ID, the
  verdict, the lines the verdict rests on, and when it was read. Kept 30 days, and at most about 3,000.
- **Sellers whose page it has read:** each one's ID, name and country, and when. Kept 90 days.
- **Your settings:** the filter you pressed last, the country you picked in each store, and whether every search page
  is checked by itself.

Nothing is synced to your Google account. "Forget them" in the popup deletes the listings and sellers;
removing the extension deletes everything.

## What it asks of the network

- **Until you press, nothing.** It reads only the pages you open yourself.
- **If you ask it to check** (a filter in its box on a search page, a press on a label, or "Do this on every
  search"), it asks the Amazon store you are on for the listing page of each item on the page not read yet,
  sponsored ones included, and for the seller's page of listings that claim the country you want or say only
  "Imported": one at a time, over HTTPS, without your sign-in cookies. What comes back is read in your
  browser and kept as above. Nothing goes anywhere else.
- **Links in its box** (an Amazon search; on amazon.com also the brand's import records on ImportYeti and the FTC's
  Made in USA page)
  open only when you click them, and carry only the brand name or search words, as any link does.

## What it never does

- It never sends your browsing, your Amazon account, or anything it reads to the developer or to any third
  party.
- It never sells or transfers user data, never uses it for advertising, and never uses it to judge
  creditworthiness or for lending.
- No person ever reads your data: it never leaves your device.

## Chrome Web Store User Data Policy

Uncle Scan's use of the information it handles complies with the
[Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq),
including the Limited Use requirements. It handles the content of the Amazon pages you open, and the list of
listings it has read, only to provide its single purpose (labelling Amazon listings by what they say about
where they are made); it keeps them on your device, does not transfer them, does not use them for
advertising, and does not let anyone read them.

## Permissions

- **storage:** to keep the verdicts and settings above in your browser.
- **Access to the twelve Amazon stores named above** (where its script runs): to read the Amazon pages you open and draw
  its labels, filter box and verdict box on them.

## Changes

Changes to this policy are posted here, with a new date above.

## Contact

Questions about this policy: [open an issue](https://github.com/jaekwon/unclescan/issues).
