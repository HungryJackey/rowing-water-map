# Map integration and data management: how to put the water map on rowersforwater.org

Parts 1 to 5 below explain, step by step, how to add the map to the R4HW website. This takes about 10 minutes. The rest of the guide explains how to fix common problems (Part 6), how to update the Squarespace page once the map moves (Part 7), where club data is stored (Part 8), and how to move the map to R4HW’s own accounts (Part 9).

The team tested the process on a Squarespace test site, and the guide includes pictures from that test. R4HW’s site should look the same as the pictures in this guide, with only the site name, photos, and menu items looking different.

The red boxes and numbers in each picture show exactly where to click.

## Before you start

1. Grab a fully charged **laptop or desktop computer.** Do not try to use the Squarespace phone app.
2. **Log in to [rowersforwater.org](https://rowersforwater.org) through Squarespace.** If you can’t see the site after you log in, ask the site owner to add you under **Settings → Permissions & Ownership**.
3. **Copy the map code below.** You will paste it in Part 3. It is one long line.

**The map code** (copy all of it, from `<iframe` to `</iframe>`):

```html
<iframe src="https://rowing-conditions.rowing-water-map.workers.dev/?embed=1#/map" title="Rowing water map" style="width:100%;height:85vh;min-height:620px;border:0;" allow="geolocation" loading="lazy"></iframe>
```

> **Careful with quote marks.** The code uses straight quotes ( " ). If they look curly after you paste ( “ ” ), the map won’t load. Copy it again with the copy button at the top right of the box above.

## Part 1. Check your Squarespace plan (2 minutes)

There are two ways to add the map, depending on R4HW’s Squarespace plan. Squarespace shows a map pasted into a Code block only on the **Core, Plus or Advanced** plans *(older accounts may show the plan names **Business** or **Commerce**)*. On a **Basic** or **Personal** plan, R4HW can’t put the map inside a page, but can add a menu link to it instead (Part 5).

To check your Squarespace plan:

**Step 1.** Go to **squarespace.com**, click **Log In** at the top right, and log in. You land on your **Dashboard**. On the rowersforwater.org card, click **WEBSITE**.

![Step 1: your Dashboard. Click WEBSITE on the rowersforwater.org card.](images/step-01.png)

*Step 1: your Dashboard. Click WEBSITE on the rowersforwater.org card.*

**Step 2.** You are now on the site’s **Home** menu. Click the **gear icon** at the bottom left. It opens **Settings**.

![Step 2: the gear icon (A) at the bottom left opens Settings.](images/step-02.png)

*Step 2: the gear icon (A) at the bottom left opens Settings.*

**Step 3.** In the list on the left, click **Billing**. Then click **Subscriptions**.

![Step 3: Billing (B), then Subscriptions (C).](images/step-03.png)

*Step 3: Billing (B), then Subscriptions (C).*

**Step 4.** Under **ACTIVE SUBSCRIPTIONS**, read the plan name. Our test site was on a free trial, so it shows “You do not have any active subscriptions”. Yours will show the plan rowersforwater.org pays for.

![Step 4: the plan name appears under Active Subscriptions (D).](images/step-04.png)

*Step 4: the plan name appears under Active Subscriptions (D).*

**Step 5.** Click the **X** at the top right to close Settings.

| If the plan is… | Do this |
| --- | --- |
| Core, Plus, Advanced, Business or Commerce | Carry on to Part 2. |
| Basic or Personal | Skip ahead to Part 5 (a menu link to the map), or upgrade the plan first. |

## Part 2. Hide the map from site visitors while you work (3 minutes)

So that visitors don’t stumble on a half-finished page while you work, build the page under the **Not Linked** heading.

**Step 1.** On the **Home** menu, click **Website**. Then click **Pages**.

![Step 1: click Website (2), then Pages.](images/step-05.png)

*Step 1: click Website (2), then Pages.*

**Step 2.** Find the **Not Linked** heading. Click the **+** next to it. Make sure it’s the **+** beside Not Linked, not the one beside Main Navigation.

![Step 2: the + next to Not Linked (3).](images/step-06.png)

*Step 2: the + next to Not Linked (3).*

**Step 3.** A window called **Add a Page** opens. Click **+ Add Blank** at the top left.

![Step 3: + Add Blank (4).](images/step-07.png)

*Step 3: + Add Blank (4).*

**Step 4.** A small menu appears. Click **Page**.

![Step 4: choose Page (5).](images/step-08.png)

*Step 4: choose Page (5).*

**Step 5.** A new page appears under Not Linked with its name highlighted. Type **Water Map** and press **Enter** (Return on a Mac). Squarespace gives the page the address **rowersforwater.org/water-map**.

![Step 5: type Water Map (6) and press Enter.](images/step-09.png)

*Step 5: type Water Map (6) and press Enter.*

## Part 3. Add the map to your website (5 minutes)

Once the page is hidden from public view, you can add the map to it.

**Step 1.** The new page opens on the right and says **Empty Page**. Click **Edit** at the top left of the page.

![Step 1: click Edit (7). Water Map now sits under Not Linked on the left.](images/step-10.png)

*Step 1: click Edit (7). Water Map now sits under Not Linked on the left.*

**Step 2.** Click the blue **ADD SECTION** button.

![Step 2: ADD SECTION (8).](images/step-11.png)

*Step 2: ADD SECTION (8).*

**Step 3.** A window called **Add a Section** opens. Click **+ Add Blank** at the top left.

![Step 3: + Add Blank (9).](images/step-12.png)

*Step 3: + Add Blank (9).*

**Step 4.** An empty section with a blue outline appears. Click **+ ADD BLOCK** at its top left.

![Step 4: + ADD BLOCK (10).](images/step-13.png)

*Step 4: + ADD BLOCK (10).*

**Step 5.** In the search box, type **Code**. Click the **Code** block that appears below it.

![Step 5: type Code in the search box (11), then click Code (12).](images/step-14.png)

*Step 5: type Code in the search box (11), then click Code (12).*

**Step 6.** A small box saying **Hello, World!** appears. That’s Squarespace’s sample text. Click the **pencil icon** just above the box.

![Step 6: the pencil icon (13) opens the Code block’s settings.](images/step-15.png)

*Step 6: the pencil icon (13) opens the Code block’s settings.*

**Step 7.** A panel opens. Check two things before you paste: **Mode** says **HTML**, and the **Display Source Code** switch is **off** (gray).

![Step 7: Mode is HTML (14). Your code goes in the gray box (15).](images/step-16.png)

*Step 7: Mode is HTML (14). Your code goes in the gray box (15).*

**Step 8.** Click inside the gray box. Select everything in it: press **Cmd + A** on a Mac or **Ctrl + A** on Windows. Then paste the map code over it: **Cmd + V** on a Mac or **Ctrl + V** on Windows. The “Hello, World!” text disappears and the map shows up in the small box on the left.

![Step 8: after pasting, the map appears in the box on the left. The orange box (!) is explained below.](images/step-17.png)

*Step 8: after pasting, the map appears in the box on the left. The orange box (!) is explained below.*

> **About the “Upgrade” message (orange box).** We saw it because our test site was a free trial. You shouldn’t see it on a Core, Plus or Advanced plan. If it does appear on rowersforwater.org, the plan can’t show the map on the live site. Use Part 5 instead.

**Step 9.** Click any empty white space on the page to close the panel. The map is only a narrow strip for now. Click the map **once** to select it. Small squares appear on its edges. Drag the square in the **middle of the right edge** all the way to the right side of the page, then let go.

![Step 9: drag the right-edge square (16) to the right, following the arrow.](images/step-18.png)

*Step 9: drag the right-edge square (16) to the right, following the arrow.*

**Step 10.** The map now fills the width of the page. Click **Save** at the top left.

![Step 10: the map at full width. Click Save (17).](images/step-19.png)

*Step 10: the map at full width. Click Save (17).*

**Step 11.** Check the phone layout. Click the **phone icon** at the top right. The map should fill the phone’s width, as in the picture. Click the **computer icon** next to it to go back.

![Step 11: the phone icon (18) shows how the page looks on a phone.](images/step-20.png)

*Step 11: the phone icon (18) shows how the page looks on a phone.*

**Step 12.** Click **Exit** at the top left. Your page is saved, but it’s still hidden from the menu.

## Part 4. Display the page to visitors (1 minute)

Once ready, the map can be displayed publicly to visitors.

**Step 1.** In the **Pages** list on the left, press and hold on **Water Map** under Not Linked. Drag it up into the **Main Navigation** group, then let go.

![Step 1: drag Water Map (19) up into Main Navigation.](images/step-21.png)

*Step 1: drag Water Map (19) up into Main Navigation.*

**Step 2. Water Map** now appears in the site’s top menu. Visitors can see it straight away. You don’t need to click anything else.

![Step 2: Water Map now appears in the site’s menu (20).](images/step-22.png)

*Step 2: Water Map now appears in the site’s menu (20).*

**Step 3.** Check it the way a visitor would. Open a **private or incognito window** in your browser, go to **rowersforwater.org/water-map**, and click a club on the map. Then open the same address on your phone.

Prefer to keep the page out of the menu? Leave it under Not Linked. People can still open it from rowersforwater.org/water-map, for example from a button on another page.

## Part 5. The simple option: add a menu link (works on any plan)

Use this if your plan is Basic or Personal, or if you just want a quick link. Clicking it opens the map in a new browser tab, so visitors leave rowersforwater.org.

**Step 1.** Go to **Website → Pages** as in Part 2. Click the **+** next to **Main Navigation**.

**Step 2.** In the **Add a Page** window, scroll the list on the left all the way down. Click **LINK**.

![Step 2: scroll down in the left list and click LINK (L1).](images/step-23.png)

*Step 2: scroll down in the left list and click LINK (L1).*

**Step 3.** For **LINK TITLE**, type **Water Map** (L2). In the **LINK** box (L3), paste the map’s address: **https://rowing-conditions.rowing-water-map.workers.dev**. Leave **Open link in new tab** switched on. Click **SAVE** (L4).

![Step 3: fill in the title (L2) and the address (L3), then click SAVE (L4).](images/step-24.png)

*Step 3: fill in the title (L2) and the address (L3), then click SAVE (L4).*

## Part 6. If something looks wrong

| What you see | What to do |
| --- | --- |
| The map area is blank, or shows a gray “refused to connect” page. | The map is coded to only appear on rowersforwater.org, www.rowersforwater.org and Squarespace’s own editor addresses (ending in squarespace.com). If the site uses a different address, a developer needs to add it to the `frame-ancestors` list in `deploy/headers.txt`. |
| The map isn’t showing up for site visitors. | Squarespace sometimes hides code from people if someone is logged in, as a security measure. Check the page in a private or incognito window. |
| The code appears as text instead of the map. | Open the Code block again (pencil icon). Set **Mode** to **HTML** and switch **Display Source Code** off. |
| The map appears as a thin strip. | Do Part 3, step 9 again: drag the right-edge square to the right. |
| Two maps, stray text, or `</iframe>` are showing on the page. | Open the Code block, select everything (Cmd/Ctrl + A), delete it, and paste the code once more. |
| An “Upgrade” message appears, or the map shows in the editor version, but not on the live site. | Your plan doesn’t allow it. See Part 1, or use Part 5. |
| The map is too tall or too short on a phone. | In the code, change `85vh` to `75vh` (shorter) or `90vh` (taller). |
| “Near me” does nothing. | Your browser asks for permission to use your location. Click Allow. Also check that the code still contains `allow="geolocation"`. |

## Part 7. When the map moves to R4HW’s own accounts

The address in the code belongs to the capstone team’s Cloudflare account. **It stops working on 31 December 2026.** Once the map moves to R4HW’s accounts (Part 9), change one part of the code:

**Step 1.** Go to **Website → Pages**, click **Water Map**, then click **Edit**.

**Step 2.** Click the map once, then click the **pencil icon**.

**Step 3.** In the code, replace `rowing-conditions.rowing-water-map.workers.dev` with the map’s new address ([Part 9, step 32](#h-put-the-map-online-10-minutes)). Keep everything after it exactly the same, including `/?embed=1#/map`.

**Step 4.** Click outside the panel, click **Save**, then **Exit**. Check the page on a computer and on a phone.

If you used the menu link from Part 5, click the **gear icon** next to the link in the Pages list and paste the new address there instead.

## Part 8. Club logins: where the data is saved, and how R4HW can keep and edit it

### The Google Form and Sheet option

A Google Form lets rowing clubs send in their own water test results without needing to create an account.

**Step 1. A club tests its water,** with a lab or a home test kit.

**Step 2. They open their club’s page on the map** and click **Report a water test**. A Google Form opens with their club’s name already filled in.

**Step 3. They type in the result:** the date, what was tested (for example E. coli), the number, and how it was tested. They also add their name and email so R4HW can contact them.

**Step 4. The answer goes into a Google Sheet** that only R4HW can open. Nothing is public yet.

**Step 5. Someone at R4HW checks it.** Is the person really from that club? Do the results look like they came from a real test? If yes, tick the **Approved** box.

**Step 6. The approved results will appear on that club’s page** within an hour. They will be labeled as the club’s own test results, and not an official reading. They don’t change how the club’s pin looks.

**Why it helps R4HW**

- **More water data.** Clubs may sample from locations on a watershed that official agencies don’t often test.
- **R4HW owns the data.** The spreadsheet will be tied to R4HW’s Google account, not to the map nor the capstone team.
- **No logins or passwords.** Clubs just need to enter their data into a form. All R4HW staff will be able to access the information.
- **Nothing goes public by accident.** Only data approved by R4HW will appear on the map.
- **Easy to manage.** Fixing, removing or backing up data only requires making edits to a spreadsheet.
- **It’s free.** The map already supports results sent through a Google Form.

> **Please note, this feature is not switched on yet.** R4HW can turn it on by copying the two templates and adding two links to the map’s GitHub settings. This takes about 10 minutes, using the steps below.

### The three “club logins” on the map, and where their data goes

The map has three things that look like “club logins”. They save data in very different places. Only one of them puts the data somewhere R4HW owns and can edit.

| What it is | Where the data is saved | Can R4HW see and edit it? |
| --- | --- | --- |
| The **Sign in or register** button on the map (a test version) | Only in the browser of the person who used it. Nothing entered here is sent to R4HW and no account will be created. | **No.** An account made on someone’s laptop exists only in that browser on that laptop. It stays there until they clear the browser’s site data, and R4HW never receives it. |
| The **Club scorecard sign-in** button | The database of Pravaek’s older site (r4hw-water-map.riversroots125.chatgpt.site). | **No.** The button is still on the map and opens Pravaek’s site. Member accounts and uploaded lab reports live in that site’s database, which wasn’t part of the handover. |
| The “**Report a water test”** form (not switched on yet) | A Google Form and Google Sheet in **R4HW’s own Google account**. | **Yes.** It’s an ordinary spreadsheet that R4HW controls. |

> **Important.** Until the test Sign in button is switched off, users and clubs may register an account with the map and think R4HW received their details. R4HW will never see their information. [Part 9, step 30](#h-put-the-map-online-10-minutes) explains how to switch it off when moving the map to R4HW’s accounts.

**Our recommendation:** use the Google Form/Sheet method to collect club data. This requires no logins or account creation. If R4HW later wants real logins, [If R4HW wants real logins later](#if-r4hw-wants-real-logins-later) explains what that takes.

### Setting it up the quick way: copy our templates (about 10 minutes, once)

We made two empty templates so R4HW will not need to build the form and sheet by hand. Each link opens a **Make a copy** page, and the copy belongs to whoever makes it:

- **Sheet template:** [copy the sheet template](https://docs.google.com/spreadsheets/d/1Ef1Y7fp_5UYsN9qs_651abwQHnbRqpXDrqj_D3Uy0yM/copy). It has a **Start here** tab with these steps in short, and a **Public** tab with the headings, formula and date format already done.
- **Form template:** [copy the form template](https://docs.google.com/forms/d/1q0AY5ICd-wnQ-IslRG8eV-p6ZseibLdCE_AjwLsXSZ8/copy). It has all 14 questions, the three sections and the skip rule already set up.

You need both links. Google never copies a form along with a sheet unless you own the form. You can join the two together in Step 3.

**Step 1.** Use R4HW’s shared Google account, the same email you used for Cloudflare and GitHub. Open the **sheet template** link and click **Make a copy**. Click the file name at the top left and name it (ex: **R4HW club water test reports**).

**Step 2.** Open the **form template** link and click **Make a copy**. Click the form’s name at the top left and name it (Ex: **Report a water test**).

**Step 3.** In your form, open the **Responses** tab. Click **Link to Sheets → Select existing spreadsheet → Select**. Paste your sheet’s link into the search box at the top, press Enter, click the sheet, then **Insert**.

**Step 4.** Now, return to your Sheet. You should see that a new purple tab has appeared. This tab is usually called **Form Responses 2**. You should double-click its name and rename it to exactly: **Form Responses 1** (capital F and R, a space before the 1). The Public tab looks for this name and stays empty until it finds it.

**Step 5.** In that tab, click cell **P1**, type **Approved** and press Enter. It joins the purple table. Click the small **▾** at the right of the **Approved** heading, then **Edit column type → Checkbox**. Every new answer now gets its own tick box.

**Step 6.** In the form, click the purple **Publish** button at the top right. Leave **Responders** on **Anyone with the link**, and click **Publish**. The form will not gather responses until you complete this step.

**Step 7.** In the sheet: **File → Share → Publish to web.** Change **Entire document** to **Public**, and **Web page** to **Comma-separated values (.csv)**. Click **Publish**, then **OK** when Google asks if you’re sure. Copy the link that appears. It ends in `output=csv`. Never publish the entire document or the Form Responses tab.

**Step 8.** In the form, click **⋮** (top right, next to your picture) **→ Pre-fill form**. Type `CLUBID` in **Club ID** and `CLUBNAME` in **Club**, in capitals, exactly like that. Scroll down and click **Get link**, then **COPY LINK** at the bottom left.

**Step 9.** Keep both links: the published CSV link and the pre-filled form link. Once the map is on R4HW’s accounts (Part 9), add them in GitHub under **Settings → Secrets and variables → Actions → Variables**, as `CLUB_REPORTS_CSV` and `CLUB_REPORT_FORM`. The map picks them up at the next data job, within 30 minutes.

> **Always work in your copy, never in the template.** Both templates are open to anyone with the link, so nobody has to ask for access. Google only offers edit rights for link sharing on forms, which means anyone with the form link could change the template itself. Make your copy first and change only that. If the templates ever go missing or get changed, use the from-scratch steps in [club-reports.md](club-reports.md).

### Storing and editing the data day to day

| You want to… | Do this in the Google Sheet |
| --- | --- |
| See everything clubs sent, with names and emails | Open the **Form Responses 1** tab. Only people the sheet is shared with can see it. |
| Put a result on the map | Tick **Approved** on its row. It will show on the relevant club’s page within about an hour. |
| Take a result off the map | Untick **Approved**. It disappears the next time the map updates (the map refreshes every 30 minutes). |
| Fix a mistake, such as a wrong Club ID or a typo in the date | Edit the cell in **Form Responses 1**. The map adds the changes at its next update. |
| Let a colleague review and edit | Click **Share**, add their email, choose **Editor**. Keep **General access** set to **Restricted**. |
| Remove someone’s access | Click **Share**, then next to their name choose **Remove access**. |
| Undo a change, or see who changed what | **File → Version history → See version history.** |
| Keep a backup copy | **File → Download → Microsoft Excel (.xlsx)**, or **File → Make a copy**. |
| Reply to a club asking how to start testing | Email them back. These rows have no result, so they never show on the map, even if ticked. |

**Safety checks are built into the map.** If someone accidentally publishes the entire spreadsheet, or any published cell contains an email address, the map refuses to post the information. If a row contains a Club ID the map doesn’t recognize, the map leaves that row out.

### If R4HW wants real logins later

The team’s directions are in [accounts-prototype.md](accounts-prototype.md). This is trickier, and needs a developer.

- **Staff sign-in through Cloudflare Access**, in R4HW’s own Cloudflare account. Staff get a one-time code by email, so there are no passwords to store. It’s free for up to 50 people, though Cloudflare does require you to put a card on file.
- **Club accounts only once clubs ask for them.** These need a stored list of accounts in R4HW’s account, emails for the sign-in codes, and someone at R4HW to help clubs who get stuck.

Until such a time that this feature is necessary or desired, the Google Form and Sheet will allow R4HW to access and publish data with ease.

### What we tested for Part 8

- The team tested the club report and prototype sign-in feature, and all passed without error (15 of 15, run 5 Dec 2026).
- We fed the map’s sheet reader examples of the types of sheets R4HW would publish. We approved two rows, and then unticked the box to remove one. Both approving and removing worked as intended on the map.
- We edited values on the spreadsheet to confirm the results would change on the map. Additionally, an incorrect Club ID and a “how do we start testing” row were left off the map. A published sheet with an email column was refused.
- **A real Google Form and Sheet (5 Dec 2026).** We built a test copy in a personal Google account by following the steps above, then sent 7 test answers. We ran the map’s own code against both links on a local copy of the map, with the club list from the live map:

| What we sent | What the map did |
| --- | --- |
| A ticked E. coli test for Mercer Island Rowing Club, sent from the pre-filled link | Shown on the club page with date, place and lab. Club name and ID were already filled in on the form. |
| Two ticked tests for UCLA Rowing, one with the result “<10” | Both shown, newest first. “<10” shown exactly as typed. |
| An unticked test | Not shown. |
| A ticked test from January 2024 | Not shown (older than two years). |
| A ticked test with a Club ID the map doesn’t know | Not shown. Counted as “unmatched”. |
| A ticked “Ask about starting water testing” answer | Not shown. Counted as “skipped”. |
| Unticking the Mercer Island test | The published link dropped it within a minute. For a few minutes Google sometimes still served the old copy. The live map refreshes every 30 minutes, so allow up to an hour. |

- The published CSV link contained only the nine Public columns. No names, emails or notes.
- **The templates (5 Dec 2026).** From a second Google account we used both copy links, linked the form copy to the sheet copy, renamed the new tab to Form Responses 1, added Approved, published, and sent one test answer. Ticking it put it on the Public tab with the right date. Two things we learned, both now in the steps: copying the sheet doesn’t bring the form, and Google names the new tab Form Responses 2.
- **Not tested:** adding the two links to the live map’s GitHub settings. That changes the team’s live site, so it was left for the team or for R4HW after the move.

## Part 9. Move the map to R4HW’s own Cloudflare and GitHub (about 1 hour, no code)

Today the map runs on the capstone team’s accounts, which stop working on 31 December 2026. This part moves it to two free accounts that R4HW owns. Everything happens in a web browser. You don’t need a terminal or any programming.

[handover.md](handover.md) describes the same move using a terminal. Follow either one. This part replaces handover steps 1 to 4. Step 6 of the handover (deleting the team’s old copy) is still the team’s job.

Every step below was tested on 5 and 6 December 2026, using a personal Cloudflare account and GitHub account. Where our screen shows our test names (such as **rowing-water-map-noobtest**), yours will show your own. In these screenshots the test GitHub account’s username and picture are blurred.

### What you end up with

- **GitHub** keeps a copy of the map’s code and runs a job every 30 minutes that gathers fresh water, weather and regatta data.
- **Cloudflare** stores that data and shows the map to visitors, at an address like rowing-conditions.yourname.workers.dev.
- **Cost: \$0.** Both stay on the free plans.

### Before you start

- **Two free accounts, made with a shared R4HW email** that will outlive any one person’s role, such as an admin inbox. Sign up at [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) and [github.com/signup](https://github.com/signup). Turn on two-factor sign-in for both, and stay on the free plans.
- **A notes app or a piece of paper** to hold two values along the way: the **KV ID** and the **Account ID**. Neither is secret.

> **One thing is secret.** In section E you make a token, which works like a password. Copy it straight into GitHub as soon as you see it. Don’t email it, save it in a document, or paste it anywhere else.

### A. Copy the code into R4HW’s GitHub (5 minutes)

**Step 1.** Sign in to GitHub. Click the **+** at the top right, then **Import repository**.

![Step 1: + at the top right, then Import repository (R1).](images/step-25.png)

*Step 1: + at the top right, then Import repository (R1).*

**Step 2.** In **The URL for your source repository**, paste `https://github.com/HungryJackey/rowing-water-map.git`. Leave the username and password boxes empty. The team’s copy is public, so they aren’t needed.

**Step 3.** Under **Repository name**, type `rowing-water-map`. Choose **Public** or **Private**: both work, and both are free. Click **Begin import**.

![Step 3: the name (R2), Public or Private (R3), then Begin import (R4). Ours was a test called rowing-water-map-noobtest.](images/step-26.png)

*Step 3: the name (R2), Public or Private (R3), then Begin import (R4). Ours was a test called rowing-water-map-noobtest.*

**Step 4.** Wait about 2 minutes until the page says **Importing complete!** Click the link to your new repository.

### B. Make the data store in Cloudflare (3 minutes)

**Step 5.** Sign in to Cloudflare. In the left menu, click **Storage & databases**, then **Workers KV**. Click **Create a KV namespace**.

![Step 5: Workers KV, then Create a KV namespace (R5).](images/step-27.png)

*Step 5: Workers KV, then Create a KV namespace (R5).*

**Step 6.** Type `rowing-conditions-data` as the name. Leave **Standard** selected. Click **Create**.

![Step 6: the name (R6), then Create (R7).](images/step-28.png)

*Step 6: the name (R6), then Create (R7).*

**Step 7.** Click **KV** at the top left to go back to the list. Copy the long **ID** next to `rowing-conditions-data`, and write it down as your **KV ID**.

![Step 7: the KV ID (R8). Yours will be a different 32-character code.](images/step-29.png)

*Step 7: the KV ID (R8). Yours will be a different 32-character code.*

### C. Put the KV ID into the code (3 minutes)

**Step 8.** In your GitHub repository, click **`wrangler.jsonc`** in the file list. Then click the **pencil icon** at the right to edit it.

![Step 8: the pencil icon (R9) opens the file for editing.](images/step-30.png)

*Step 8: the pencil icon (R9) opens the file for editing.*

**Step 9.** Near the bottom, find `REPLACE_WITH_KV_NAMESPACE_ID`. Double-click it so the whole word is highlighted, then paste your KV ID. Keep the quote marks on both sides. Change nothing else.

**Step 10.** Click **Commit changes…** at the top right.

![Steps 9 and 10: the KV ID in place of the placeholder (R10), then Commit changes… (R11).](images/step-31.png)

*Steps 9 and 10: the KV ID in place of the placeholder (R10), then Commit changes… (R11).*

**Step 11.** Leave **Commit directly to the main branch** selected, and click **Commit changes**.

![Step 11: commit straight to main (boxed), then Commit changes (R12).](images/step-32.png)

*Step 11: commit straight to main (boxed), then Commit changes (R12).*

### D. Find the Account ID (1 minute)

**Step 12.** In Cloudflare, click **Compute**, then **Workers & Pages** in the left menu. On the right, under **Account details**, copy the **Account ID** and write it down.

![Step 12: the Account ID (ID). We blurred ours.](images/step-33.png)

*Step 12: the Account ID (ID). We blurred ours.*

### E. Make a key for the data job (5 minutes)

**Step 13.** In the left menu, scroll down and click **Manage account**, then **Account API tokens**. Click **Create Token**.

![Step 13: Account API tokens, then Create Token (R13).](images/step-34.png)

*Step 13: Account API tokens, then Create Token (R13).*

> **Use Account API tokens, not My Profile.** A token made under a person’s own profile stops working when that person leaves the account. A token made here belongs to R4HW’s account. (Section H makes one more token by itself, and that one does go under My Profile. See the note after step 30.)

**Step 14.** Delete the random name and type `Rowing map data job`. Click **Start from scratch**. In the search box, type `Workers KV`. On the **Workers KV Storage** row, tick **Edit**. Don’t tick anything else.

![Step 14: the name (R14), search for Workers KV (R15), and tick Edit (R16).](images/step-35.png)

*Step 14: the name (R14), search for Workers KV (R15), and tick Edit (R16).*

**Step 15.** Scroll down and click **Review token**. Check that it says **Workers KV Storage Write**, then click **Create token**.

![Step 15: Create token (R17).](images/step-36.png)

*Step 15: Create token (R17).*

**Step 16.** Cloudflare shows the token **only once**. Click the copy button next to it. Keep this tab open, and go straight to the next step.

### F. Give GitHub the key and the two IDs (5 minutes)

**Step 17.** In a new tab, open your GitHub repository. Click **Settings** (top right of the repository), then **Secrets and variables → Actions** in the left menu. On the **Secrets** tab, click **New repository secret**.

**Step 18.** Name: `CLOUDFLARE_API_TOKEN`, exactly like that. Paste the token into the **Secret** box. Click **Add secret**.

![Step 18: the name (R18), the token (R19), then Add secret (R20).](images/step-37.png)

*Step 18: the name (R18), the token (R19), then Add secret (R20).*

**Step 19.** Click the **Variables** tab, then **New repository variable**.

![Step 19: the Variables tab (R21), then New repository variable (R22).](images/step-38.png)

*Step 19: the Variables tab (R21), then New repository variable (R22).*

**Step 20.** Name: `CLOUDFLARE_ACCOUNT_ID`. Value: your Account ID. Click **Add variable**.

![Step 20: the name (R23), the Account ID (R24, blurred), then Add variable (R25).](images/step-39.png)

*Step 20: the name (R23), the Account ID (R24, blurred), then Add variable (R25).*

**Step 21.** Click **New repository variable** again. Name: `KV_NAMESPACE_ID`. Value: your KV ID. Click **Add variable**. You now have two variables.

![Step 21: both variables saved.](images/step-40.png)

*Step 21: both variables saved.*

### G. Run the data job once (2 minutes)

**Step 22.** Click the **Actions** tab at the top of the repository. Click **Refresh map data** on the left, then **Run workflow**, then the green **Run workflow** button.

![Step 22: Run workflow, then Run workflow again (R26).](images/step-41.png)

*Step 22: Run workflow, then Run workflow again (R26).*

**Step 23.** After a minute, reload the page. The run shows a **green tick**. From now on it runs by itself every 30 minutes.

![Step 23: a green tick. Ours took 35 seconds.](images/step-42.png)

*Step 23: a green tick. Ours took 35 seconds.*

A **red cross** usually means a name or value in section F has a typo. Click the run to see which part failed, fix the secret or variable, then run it again.

### H. Put the map online (10 minutes)

**Step 24.** In Cloudflare, go to **Compute → Workers & Pages**. Click **Create application**, then **From Git repository**, then **Connect GitHub**.

![Step 24: From Git repository (R27), then Connect GitHub (R28).](images/step-43.png)

*Step 24: From Git repository (R27), then Connect GitHub (R28).*

**Step 25.** Click **Connect GitHub account**.

![Step 25: Connect GitHub account (R29).](images/step-44.png)

*Step 25: Connect GitHub account (R29).*

**Step 26.** GitHub asks whether Cloudflare may use your GitHub account. Click **Authorize**.

![Step 26: Authorize (R30).](images/step-45.png)

*Step 26: Authorize (R30).*

**Step 27.** Choose **Only select repositories**, click **Select repositories**, and pick `rowing-water-map`. Click **Install & Authorize**. Cloudflare can then reach that one repository and nothing else.

![Step 27: Only select repositories (R31), the one repository (boxed), then Install & Authorize (R32).](images/step-46.png)

*Step 27: Only select repositories (R31), the one repository (boxed), then Install & Authorize (R32).*

**Step 28.** Back in Cloudflare, click your repository, then **Next**.

![Step 28: the repository (R33), then Next (R34).](images/step-47.png)

*Step 28: the repository (R33), then Next (R34).*

**Step 29.** Change **Project name** to exactly `rowing-conditions`. It must match the name inside `wrangler.jsonc`. Check that **Build command** says `npm run build` and **Deploy command** says `npx wrangler deploy`.

![Step 29: the project name (R35), the build command (R36) and the deploy command (R37).](images/step-48.png)

*Step 29: the project name (R35), the build command (R36) and the deploy command (R37).*

**Step 30.** Scroll down and click **Advanced settings**. Leave **API token** on **Create new token**. Under **Variable name**, type `ACCOUNTS_PROTOTYPE`, and under **Variable value**, type `0`. This switches off the test **Sign in** button described in Part 8. Click **Deploy**.

![Step 30: ACCOUNTS_PROTOTYPE (R38), the value 0 (R39), then Deploy (R40).](images/step-49.png)

*Step 30: ACCOUNTS_PROTOTYPE (R38), the value 0 (R39), then Deploy (R40).*

> **Where the second token goes.** In step 30, Cloudflare makes a token called rowing-conditions build token. It is saved under My Profile → API Tokens of whoever is signed in, not under Account API tokens, so you won’t find it next to the token from section E. Because you are signed in with R4HW’s shared account, it stays with R4HW. Don’t delete it. Without it, the map stays online, but changes to the code on GitHub stop going live.

**Step 31.** Wait about a minute until the build shows a **green tick**.

![Step 31: a finished build. Ours took 44 seconds.](images/step-50.png)

*Step 31: a finished build. Ours took 44 seconds.*

**Step 32.** Click the **Overview** tab. The map’s new address is at the top. Copy it.

![Step 32: the new address (R41).](images/step-51.png)

*Step 32: the new address (R41).*

From now on, any change to the code on GitHub puts a new version of the map online by itself, within about a minute. If Cloudflare first asks you to choose a **workers.dev subdomain**, pick something short like `rowersforwater`. Our test account already had one, so we didn’t see that screen.

### I. Check it, then update Squarespace (10 minutes)

**Step 33.** Open the new address with `/api/health` on the end. Every part should say `"ok": true`.

**Step 34.** Open the address itself. The map shows club pins, and the left panel says when it was last checked. `#/regattas` on the end lists events. `?embed=1` on the end hides the map’s logo and “Take action” button.

**Step 35.** Do [Part 7](#part-7-when-the-map-moves-to-r4hws-own-accounts) with the new address.

**Step 36.** Tell the capstone team the move is finished, so they can remove their own copy and stop their old data job ([handover.md](handover.md), step 6). Do this only once the Squarespace page shows the new address.

### What we tested for Part 9

| Section | Result (5–6 Dec 2026) |
| --- | --- |
| A. Import | Worked. A private copy was ready in about 2 minutes, with no login needed for the team’s public repository. |
| B. Data store | Worked. The ID shows right in the Workers KV list. |
| C. Edit wrangler.jsonc | Worked in GitHub’s web editor. Double-clicking selects the whole placeholder. |
| D–F. IDs, token, secret, variables | Worked. The token had only Workers KV Storage Write. The account owner made it and pasted it into GitHub. |
| G. Data job | Green in 35 seconds. `/api/health` showed every part `"ok": true`, with rain data for all 1,243 clubs. One of 21 water-data sources (Baltimore) was failing at its own end that day. That doesn’t depend on this setup. |
| H. Deploy from GitHub | Built and went live in 44 seconds. The test Sign in button was switched off. The map, the Regattas page (48 events) and the embed view all worked. |

**Not tested.** Signing up for new accounts and turning on two-factor (we used existing accounts), the workers.dev subdomain screen, and the Squarespace change with a real new address. Part 7’s steps themselves were tested on the trial site. We deleted all the test pieces afterwards.

## How Parts 1 to 6 were tested

| Check | Result |
| --- | --- |
| Where | A free Squarespace trial site (7.1, Fluid Engine editor), Chrome on a Mac, 5 Dec 2026. rowersforwater.org runs 7.1 and the same editor too (checked the same day). |
| Code pasted into the Code block | Accepted exactly as written: 210 characters, one closing tag. |
| Map inside the page | Loaded with club pins. The Map, Regattas, Clubs and Guide tabs work. The map’s own logo and “Take action” button are hidden, as intended. |
| Phone layout | Squarespace’s phone preview shows the map at full width. |
| Hidden page, then moved to the menu | Works. The page appears in the top menu as soon as it’s dragged into Main Navigation. |
| Menu link (Part 5) | Works. Saves with Open link in new tab switched on. |
| Plan rule | Squarespace’s help page (updated 9 Oct 2026) says showing an iframe in a Code block needs the Core, Plus or Advanced plan. |

**Not tested.** We didn’t have a login for rowersforwater.org itself. We couldn’t view the page logged out, because trial sites are private. We didn’t test the “Near me” button inside the page, or a paid plan without the Upgrade message. Do the visitor check in Part 4, step 3 once the map is on the real site.

## How this guide was written (AI disclosure)

This guide was drafted with help from **Claude**, an AI assistant made by Anthropic, working in Claude Code. The text was then edited and all steps were finalized by the capstone team to ensure accuracy and simplicity.

- **What Claude did:** drafted the text; followed every step in a web browser on test accounts (a Squarespace trial site, and a personal Google, Cloudflare and GitHub account) to check that the steps work; took the screenshots and added the red boxes, numbers and blurring; and built this document.
- **What the team did:** Chose what the guide covers, approved each test step before it ran, entered the secret Cloudflare token into GitHub, and edited and finalized all text.
- **What Claude did not do:** It had no access to rowersforwater.org, R4HW’s accounts, or any club’s data. It never entered passwords or secret tokens. Every screenshot is a real screen capture, not an AI-made image. The test repository, Cloudflare pieces, tokens and test form were deleted after testing. The private Squarespace trial site closes by itself on 19 December 2026.
- **This GitHub copy:** Claude converted the Google Doc to this page, blurred the test GitHub account’s username and picture in the screenshots, and corrected a few details, mainly in Part 8 (where prototype accounts are kept, the scorecard button, and what to do with the two links in step 9).
