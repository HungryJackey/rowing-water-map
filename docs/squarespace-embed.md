# Putting the water map on rowersforwater.org

For Lauren. About 10 minutes. You need to be able to edit the site in Squarespace.

The map stays hosted where it is. Squarespace shows it inside a page, so any update we make appears on your site straight away. You never need to paste it in again.

## 1. Make a page for it

1. In Squarespace, open **Pages** and add a blank page. Call it something like "Water map".
2. Pick a page layout with no sidebar, so the map gets the full width.

## 2. Add the map

1. On the new page, click **Edit**, then **Add block**, and choose **Code**. If your plan doesn't offer a Code block, choose **Embed** and use its "Embed data" or "Code snippet" option instead. Squarespace's plan rules for these blocks change, so check what yours allows.
2. Paste this:

```html
<iframe
  src="https://rowing-conditions.rowing-water-map.workers.dev/?embed=1#/map"
  title="Rowing water map"
  style="width:100%;height:85vh;min-height:620px;border:0;"
  allow="geolocation"
  loading="lazy"></iframe>
```

3. Save and preview the page on a computer and on your phone.

This address belongs to our capstone team's Cloudflare account. Once the map moves to R4HW's own account (see `handover.md`), you change the part before `/?embed=1` to the new address. Nothing else in the code changes.

What the pieces do:

- `?embed=1` hides the map's own logo and "Take action" button, because your site's header already has them.
- `height:85vh` makes the map fill most of the screen. If it feels too tall or short on a phone, change `85vh` to `75vh` or `90vh`.
- `allow="geolocation"` lets the "Near me" button work inside your page.

To open a different part of the map, change the end of the address: `#/regattas`, `#/clubs` or `#/guide`.

## 3. Members and the scorecard

The map is public and never asks anyone to sign in. The club scorecard is for registered clubs.

- Today, the map's "Get involved" button opens rowersforwater.org/action, because the site has no member sign-up page yet. When you add one, send us the address and we'll change one line (`R4HW_JOIN` in `app/js/config.js`).
- The "Club scorecard sign-in" button still opens the Pravaek V2 sign-in. When the scorecard moves to your site, send us that address too.

## 4. If something looks wrong

- **The map area is blank.** The map only allows itself to be shown inside rowersforwater.org, www.rowersforwater.org and the Squarespace editor. If you preview it on another address, it stays blank on purpose. Tell us the address and we'll add it.
- **"Near me" does nothing.** Check that `allow="geolocation"` is still in the code you pasted.
- **Anything else.** Send a screenshot and the page address.
