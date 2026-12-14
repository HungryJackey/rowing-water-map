# Moving the water map to R4HW's own accounts

For Lauren, and for whoever does the technical steps. Prepared 24 November 2026.

Today the map runs on our capstone team's Cloudflare account, and it gets club water status, water samples, regattas, tides, air quality and overflow reports from Pravaek's site. Both end with the project. After this move the map will run entirely on two free accounts owned and managed by R4HW:

- **Cloudflare** shows the map and stores its data.
- **GitHub** maintains the code and runs a job every 30 minutes to update the data. The job uses copies of the code Pravaek's site and the Rowers for Water collector ran, so the embedded map will work the same way as the team’s prototype.

The move will take about an hour and a half, and can be split between Lauren and the team.

Prefer to stay in a web browser? [Part 9 of the illustrated guide](map-integration-guide.md#part-9-move-the-map-to-r4hws-own-cloudflare-and-github-about-1-hour-no-code) does steps 1 to 4 without a terminal, with a screenshot for each step.

## What R4HW will own

- **A free Cloudflare account** with the map (a Worker named `rowing-conditions`) and its data store (a KV namespace named `rowing-conditions-data`).
- **A free GitHub account** with a repository holding this folder, and the job "Refresh map data" in it. The repository can be public or private. Our team's copy has been public since 3 December 2026.

Day to day there is nothing to do. If a job run fails, GitHub emails the account that owns the workflow. If the job stops for more than two hours, club pins turn gray rather than showing an old reading, and the rest of the map keeps working.

**Cost: $0.**

- **Cloudflare (free plan).** Loading the map's pages is unlimited. Its data requests count toward 100,000 a day. The data store allows 1,000 writes a day, and the job uses about 450 to 650.
- **GitHub (free plan).** The job runs 48 times a day at about a minute each, roughly 1,500 minutes a month. A public repository doesn't count job minutes. A private one includes 2,000 a month.

## Before you start

All of this code belongs to our capstone team. That includes the map, its data job, and the code the job reuses from the team's two earlier sites: Pravaek V2's water map and the Rowers for Water collector. Jackey and Pravaek contributed parts of it. Handing it to R4HW is the team's decision, so R4HW doesn't need anyone else's agreement to run its own copy.

One link has to change first. The regatta calendar on Pravaek V2's site (`r4hw-water-map.riversroots125.chatgpt.site`) reads from our old map (`rowing-water-map.rowing-water-map.workers.dev`), and that address goes away in step 6. Pravaek should change the calendar's source before then.

## Step 1. Lauren creates two accounts (about 20 minutes)

Use an R4HW email address that will outlive any one person's role, such as a shared admin inbox, for both accounts.

**Cloudflare**

1. Sign up at https://dash.cloudflare.com/sign-up, turn on two-factor sign-in, and stay on the free plan.
2. On the account's **Members** page, choose **Invite members**. Enter the email of the person on our team who will set things up, give them the **Administrator** role for the whole account, and send. Only the account owner can send this invitation.

**GitHub**

1. Sign up at https://github.com and turn on two-factor sign-in.
2. Create a new repository named `rowing-water-map`, public or private. Leave it empty: no README, license or .gitignore.
3. Under the repository's **Settings → Collaborators**, add the same person from our team.

## Step 2. We set up storage and upload the code (about 30 minutes)

Done by someone on our team, with Node 20 or later.

1. Accept both invitations. Then copy the code from our team's GitHub repository and work in that folder for the rest of this step and step 4:

   ```bash
   git clone https://github.com/HungryJackey/rowing-water-map.git && cd rowing-water-map
   ```

2. Sign in to Cloudflare and copy R4HW's account ID from the list `whoami` prints:

   ```bash
   npx wrangler@4.86.0 login
   ```

   ```bash
   npx wrangler@4.86.0 whoami
   ```

3. Create the data store in R4HW's account, then paste the `id` it prints into `wrangler.jsonc` under `kv_namespaces`:

   ```bash
   CLOUDFLARE_ACCOUNT_ID=<R4HW account ID> npx wrangler@4.86.0 kv namespace create rowing-conditions-data
   ```

4. Commit the `wrangler.jsonc` change, then push the code to R4HW's repository as a second remote. `.gitignore` already leaves out built and local files.

   ```bash
   git add wrangler.jsonc && git commit -m "R4HW data store"
   ```

   ```bash
   git remote add r4hw https://github.com/<R4HW GitHub name>/rowing-water-map.git && git push -u r4hw main
   ```

5. Send Lauren the account ID and the data store's id.

## Step 3. Lauren connects GitHub to Cloudflare (about 15 minutes)

1. **Make a key for the job.** In Cloudflare, under **Manage Account → Account API Tokens**, create a custom token with one permission: **Account · Workers KV Storage · Edit**. Copy it; Cloudflare shows it only once. A token made under a person's own profile stops working when that person leaves the account, which is why this one belongs to the account.
2. **Give the job its settings.** In the GitHub repository, open **Settings → Secrets and variables → Actions**.
   - On the **Secrets** tab, add `CLOUDFLARE_API_TOKEN` with the token.
   - On the **Variables** tab, add `CLOUDFLARE_ACCOUNT_ID` with the account ID and `KV_NAMESPACE_ID` with the data store's id.
3. **Run the job once.** Open the **Actions** tab, choose **Refresh map data**, then **Run workflow**. After about a minute the run shows a green tick. From then on it runs by itself every 30 minutes.

## Step 4. We put the map online (about 15 minutes)

1. Deploy into R4HW's account. This checks the data store id, builds the map, runs the tests, and deploys only if they pass. The build includes the sign-in prototype (`docs/accounts-prototype.md`), which keeps everything in the visitor's browser. If Lauren doesn't want the **Sign in** button on the live map yet, put `ACCOUNTS_PROTOTYPE=0` in front of the command.

   ```bash
   CLOUDFLARE_ACCOUNT_ID=<R4HW account ID> npm run deploy
   ```

   If the account has no workers.dev subdomain yet, Wrangler asks for one (Lauren can also set it under **Workers & Pages**). Something like `rowersforwater` works. The map's address is then `https://rowing-conditions.<subdomain>.workers.dev`.
2. Check the new address:
   - `/api/health` shows the run from step 3, with every part marked `"ok": true`.
   - The map loads with club pins, and a club page opens.
   - `#/regattas` lists events.
   - `?embed=1` hides the map's logo and "Take action" button.
3. Send Lauren the address.

## Step 5. Lauren updates the Squarespace page (about 5 minutes)

Open the map page in Squarespace and edit the Code block. In the `src` address, replace `rowing-conditions.rowing-water-map.workers.dev` with the new address. Keep everything after it, including `/?embed=1#/map`. Save, then check the page on rowersforwater.org on a computer and on a phone.

The map already allows itself to be shown on rowersforwater.org, so nothing else needs changing.

## Step 6. Close out

Do these in order, so nothing is deleted from the wrong account.

1. Lauren removes our team member from the Cloudflare **Members** page and from the GitHub repository's collaborators.
2. We delete our copy. After step 1 our login reaches only our own account, so this can't touch R4HW's.

   ```bash
   npx wrangler@4.86.0 delete --name rowing-conditions
   ```

   The earlier versions on our account (`rowing-v2-outlook`, `rowing-outlook`, `rowing-water-map` and `rowing-water-map-v3`) come down at the same time, the same way. So does the demo link `rowing-conditions-standalone` (set up 27 Nov 2026 from `deploy/wrangler.standalone.jsonc`) and its data store:

   ```bash
   npx wrangler@4.86.0 delete --name rowing-conditions-standalone
   npx wrangler@4.86.0 kv namespace delete --namespace-id f0337a4b79ee4d758bd99ee1d20393fd
   ```

3. Since 3 Dec 2026 our team's GitHub repository has run the data job for the demo. Stop it before or right after deleting the demo's data store. Otherwise it fails every 30 minutes and emails us each time.
   - In that repository, open **Settings → Secrets and variables → Actions**. On the **Variables** tab, delete `KV_NAMESPACE_ID`, and the job skips from then on. On the **Secrets** tab, delete `CLOUDFLARE_API_TOKEN`.
   - In Cloudflare, under **My Profile → API Tokens**, delete the token named "Rowing map data job (demo)".

Anyone who saved the old address gets an error after this, so do it only once the Squarespace page shows the new one.

## If something looks wrong later

- **GitHub emails that "Refresh map data" failed.** Open the run in the **Actions** tab. Each part of the job prints `ok` or `FAIL` with a reason. When one public source changes its format, only that source stops updating. When the snapshot itself fails, the run fails and pins turn gray two hours later.
- **Every pin is gray.** Open `/api/health` on the map's address. A `generatedAt` more than two hours old means the job hasn't run: check the **Actions** tab.
- **A source needs a fix.** The copied code is in `backend/pravaek` and `backend/rfw`; `backend/NOTICE.md` says where each file came from. If Pravaek's team publishes a fix, their newer file can be copied over the old one.

## Changing the map later

Anyone with this repository, Node 20 or later and a login to R4HW's Cloudflare account can change the map. Edit the files, push to GitHub, and run `npm run deploy` (with `CLOUDFLARE_ACCOUNT_ID` set as in step 4). The job picks up changes to `backend/` on its next run without a deploy. The README explains how the code is laid out.

| Change | Where |
|---|---|
| Point "Get involved" at a member sign-up page, once R4HW has one | `R4HW_JOIN` in `app/js/config.js` |
| Point "Club scorecard sign-in" somewhere else | `PRAVAEK_SITE` in `app/js/config.js` |
| Turn on club water-test reports | `docs/club-reports.md`: a Google Form and sheet, then two GitHub variables. No deploy needed |
| Run the job more or less often | the `cron` line in `.github/workflows/refresh-data.yml`. Running more often uses more of GitHub's free minutes and of Cloudflare's 1,000 daily writes |
| Refresh the saved fallback copy of the club list and calendar | `npm run data`, then `npm run deploy` |
| Let another website show the map | the `frame-ancestors` list in `deploy/headers.txt`, and the matching check in `tests/build.test.mjs` |
