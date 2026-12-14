# Club water-test reports: setup for R4HW

Clubs that test their water can send results to R4HW through a Google Form. Answers land in a Google Sheet that only R4HW can open. Nothing appears on the map until someone at R4HW ticks **Approved**. Approved results show on the club's page under the club's name, with the sample date and how it was tested. They never change a pin and are never shown as an agency notice.

There are no accounts or passwords. The form also lets a club with no results yet ask about starting to test; those answers stay in the sheet.

Setup takes about 30 minutes in R4HW's Google account. Until it's done, the map shows nothing about club reports.

## Step 1. Make the form

In Google Forms, create a blank form named "Report a water test". In **Settings > Responses**, leave **Collect email addresses** on **Do not collect** (the form asks for an email as a question instead) and leave sign-in limits off, so club members don't need a Google account.

Add three sections, with the questions in exactly this order. The order matters for step 3.

**Section 1: Your club**

| # | Question | Type | Required |
|---|---|---|---|
| 1 | Club ID | Short answer. Description: "Filled in from the map. Leave as it is." | Yes |
| 2 | Club | Short answer | Yes |
| 3 | What would you like to do? | Multiple choice: "Report a water test result" / "Ask about starting water testing at our club" | Yes |

On question 3, choose **⋮ > Go to section based on answer**: the first answer goes to section 2, the second to section 3.

**Section 2: The test**

| # | Question | Type | Required |
|---|---|---|---|
| 4 | Sample date | Date | Yes |
| 5 | Where was the water collected? | Short answer. Description: "For example: end of our dock" | No |
| 6 | What was tested? | Multiple choice: E. coli / Enterococcus / Fecal coliform / Cyanobacteria or algal toxins, plus **Other** | Yes |
| 7 | Result | Short answer. Description: "The number as the lab or kit reported it, for example 126 or <10" | Yes |
| 8 | Unit | Multiple choice: MPN/100 mL / CFU/100 mL / µg/L, plus **Other** | No |
| 9 | How was it tested? | Multiple choice: Certified lab / Field test kit, plus **Other** | Yes |
| 10 | Lab or kit name | Short answer | No |

**Section 3: About you** (R4HW only. None of this goes on the map.)

| # | Question | Type | Required |
|---|---|---|---|
| 11 | Your name | Short answer | Yes |
| 12 | Your email | Short answer, with **Response validation > Text > Email** | Yes |
| 13 | Your role at the club | Short answer | No |
| 14 | Anything else we should know? | Paragraph | No |

## Step 2. Send answers to a sheet and add an Approved column

1. In the form's **Responses** tab, choose **Link to Sheets > Create a new spreadsheet**. Its first tab is named **Form Responses 1**. Columns A to O are the timestamp and the 14 questions.
2. In that tab, type **Approved** in cell P1. Select column P from P2 down and choose **Insert > Checkbox**.
3. Keep the spreadsheet's sharing on **Restricted**. Contact details live here.

## Step 3. Make the Public tab

1. Add a tab and name it **Public**.
2. In row 1, type these nine headings, one per cell from A1 to I1, exactly as written:

   `club_id` `club_name` `sampled_on` `place` `test` `result` `unit` `method` `lab_or_kit`

3. In cell A2, paste:

   ```
   =IFERROR(FILTER({'Form Responses 1'!B2:C, 'Form Responses 1'!E2:K}, 'Form Responses 1'!P2:P=TRUE), "")
   ```

   This copies only ticked rows, and only the club and test columns. Names, emails and notes (columns L to O) are never copied.
4. Select column C and choose **Format > Number > Date**.

## Step 4. Publish only the Public tab

1. **File > Share > Publish to web**.
2. Under **Link**, change **Entire document** to **Public**, and change **Web page** to **Comma-separated values (.csv)**.
3. Click **Publish** and copy the link. It ends in `output=csv`.

Never publish the whole document or the Form Responses tab. That would put names and emails on the web. If it happens, the map's job refuses the sheet and posts nothing, but the published link itself would still be public until you stop publishing it (same menu, **Stop publishing**).

## Step 5. Make the pre-filled link

This lets each club page open the form with the club already filled in.

1. In the form, choose **⋮ > Get pre-filled link**.
2. Type `CLUBID` in **Club ID** and `CLUBNAME` in **Club**, in capitals, exactly like that.
3. Click **Get link**, then **Copy link**. It starts with `https://docs.google.com/forms/` and contains `CLUBID`.

## Step 6. Connect the map

In the map's GitHub repository, open **Settings > Secrets and variables > Actions > Variables** and add two variables. They are links, not passwords, so variables are right.

| Name | Value |
|---|---|
| `CLUB_REPORT_FORM` | the pre-filled link from step 5 |
| `CLUB_REPORTS_CSV` | the published link from step 4 |

Then run the job once: **Actions > Refresh map data > Run workflow**. When it finishes, open `/api/health` on the map's address. The `reports` line should say `"form":true,"sheet":true`.

Every club page now shows **Report a water test**. Before the handover, while the map runs on the capstone team's account, send the two links to the team instead and they'll connect them.

You can add the form link before the sheet is ready. Club pages then show the button, and no reports yet.

## Day to day

- **A new answer arrives.** Open the sheet. Before ticking **Approved**, check that the person is from the club (reply to their email if you're not sure), that the date, result and unit look like a real test, and that the place is at or near the club's water.
- **When it shows up.** Within about an hour: Google updates the published tab every few minutes, and the job runs every 30 minutes.
- **Taking a report down.** Untick it. It's gone after the next run.
- **Don't change the numbers.** The map shows what the club sent, under the club's name. If something is wrong, ask the club to send it again.
- **Clubs asking about testing** pick the second answer to question 3. They have no result, so they never appear on the map even if ticked. Reply to them by email.
- **Spam.** Anyone can open the form, but nothing appears until it's ticked.

The map shows each club's five most recent approved tests from the last two years, newest first.

## If something looks wrong

`/api/health` on the map's address shows what the last run found, in its `reports` line:

| What you see | What it means |
|---|---|
| `"form":false` | `CLUB_REPORT_FORM` is missing, or the link isn't a docs.google.com/forms link with `CLUBID` in it. `problems` says which |
| `"sheet":false` | `CLUB_REPORTS_CSV` isn't set |
| `parts.reports` shows `"ok":false` | The sheet couldn't be read. The error says why, for example a tab with an email column, or a link that returns a web page instead of CSV. Reports already on the map stay up until it's fixed |
| `unmatched` above 0 | A ticked row has a Club ID the map doesn't know, usually because someone opened the form directly instead of from a club page. Fix the Club ID in the sheet |
| `skipped` above 0 | A ticked row has no result, no test, or an unreadable or future date |
