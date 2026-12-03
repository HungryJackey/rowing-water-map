# Accounts prototype: sign-in, registration and admin

The demo map has a **Sign in** button (top right; on a phone, the round person icon). It opens a working prototype of accounts for club members and R4HW staff, styled like rowersforwater.org and the map.

**What's real and what isn't.** Every screen and step works, but only inside the browser you use. Accounts, sign-in codes, water tests, pin fixes and staff edits are saved in that browser's storage. Nothing is sent to R4HW or anyone else, and no email goes out: the sign-in code is shown on the page in a gold "Test mode" box instead. The one live piece is **Admin › Data health**, which reads the map's real data-job status.

That means:

- Accounts made on your laptop don't exist on your phone or on a teammate's computer. Each tester registers in their own browser.
- What staff change (a moved pin, a hidden club, a notice) shows only in that browser.
- Approved test results show on the club page with a "Test entry, this browser only" tag. Nobody else sees them.

## Test it step by step

Demo link: https://rowing-conditions-standalone.rowing-water-map.workers.dev

Use made-up email addresses, for example `admin@test.example` and `coach@test.example`. Nothing is sent to them.

### 1. Register a test admin (R4HW staff)

1. Open the demo link and click **Sign in** at the top right.
2. Under "No account yet?", click **Register**.
3. Choose **R4HW staff**.
4. Fill in **Your name** and **Email**.
5. In **Invite code**, type `R4HW-STAFF-TEST`. The page shows this code too.
6. Tick the box that says R4HW may email you, then click **Continue**.
7. The "Check your email" page shows a six-digit code in the gold box. Type it into **Six-digit code** and click **Confirm my email**.
8. You're signed in. The top right now shows your initials. Click **Open admin** to see the staff pages.

### 2. Register a test club member

1. On your account page, click **Sign out**.
2. Click **Sign in**, then **Register**.
3. Leave **Club member** selected. Fill in a name and a second email address.
4. In **Your club**, start typing a club's name and pick it from the list that appears, for example "Riverside Boat Club (MA)". Choose **Your role at the club**.
5. Tick the box, click **Continue**, and enter the code from the gold box.
6. The account page says **Waiting for review**. A club account can't send anything until staff approve it.

### 3. Approve the club member as admin

1. Click **Sign out**, then sign in with the admin email. There's no password: click **Email me a sign-in code** and type the code from the gold box.
2. Click **Open admin**. The **Review** tab shows a gold count of waiting items.
3. Under **Club account requests**, click **Approve**.

### 4. Send a water test and a pin fix as the club member

1. Sign out, then sign in with the club member's email.
2. Open **Report a water test**. Enter a sample date, what was tested, the result and how it was tested. Click **Send for review**.
3. Open **Suggest a better pin**, then click **Choose the spot on the map**. Drag the map until the cross sits on the club's launch or dock, then click **Use this spot**.
4. Both items appear under **What you've sent** as **Waiting for review**.

### 5. Review and manage as admin

1. Sign out and sign in as the admin. Open **Admin**.
2. **Review**: approve the water test. For the pin fix, click **Show on map** to see the suggested spot (a gold ring), then **Approve**. The club's pin moves at once.
3. **Clubs**: search for a club to open its admin page. From there you can move its pin, put it back, hide the club (it drops off the map, the club list and search) or post a short notice for the top of its club page.
4. **People**: everyone registered in this browser. Staff can remove someone's access or give it back.
5. **Data health**: when the map's data job last ran and which parts worked. This is live.
6. **Activity**: who did what, and when.
7. Open the club's public page (**Open the club page**). It shows the notice, a **Staff tools** bar, the moved pin, and the approved test under "Tests reported by the club".

### Start over

On the account page, click **Delete this test account**. To clear everything at once, clear the demo site's data in the browser settings.

## How the real version would work

The prototype shows the screens and the review steps. Going live needs a server side, and this is the plan we'd recommend:

- **Staff sign-in through Cloudflare Access.** R4HW adds each staff email in its own Cloudflare account. Staff sign in with a one-time code sent by email. There are no passwords for the map to store. Free for up to 50 people, though Cloudflare asks for a card on file.
- **Staff tools on a separate admin app.** The public map keeps no sign-in code. Staff edits are saved with who made them and when, so a wrong change can be traced and undone.
- **Club accounts only once clubs ask for them.** Until then the Google Form in `club-reports.md` collects club tests without accounts. Real club accounts would need email sending for the codes, a stored account list, and someone at R4HW to support them.

## Turning the prototype off

It's on when the map's `meta.json` lists the `accounts` feature, which the build adds by default. To build without it:

```
ACCOUNTS_PROTOTYPE=0 npm run build
```

The code is in `app/js/account.js` (screens) and `app/js/accounts-core.js` (rules, tested in `tests/accounts.test.mjs`).
