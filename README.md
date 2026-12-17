# Kinhold — setup guide

A home app for your family: ration checklist, repairs, chores and bills, with reminders that reach your phone even when the app is closed.

**What it runs on (all free):**
- **Firebase** keeps your lists, signs people in with Google and sends the notifications.
- **GitHub Pages** hosts the app at a web address like `https://yourname.github.io/kinhold/`.
- **GitHub Actions** checks every 5 minutes for reminders that are due and sends them. GitHub can run a few minutes late, so a 6:00 pm reminder may arrive at around 6:05.

Setup takes about 45 minutes and is all done in the browser on your PC. You don't need to install anything.

---

## Part A — Firebase (your database)

### 1. Create the project
1. Go to <https://console.firebase.google.com> and sign in with your Google account.
2. Click **Create a project**. Name it `kinhold`.
3. Turn **Google Analytics** off (you don't need it), then click **Create project**.

### 2. Add a web app
1. On the project home page, click the **`</>`** (Web) icon.
2. Nickname: `Kinhold`. Leave "Firebase Hosting" **unticked**. Click **Register app**.
3. Firebase shows a block of code with `const firebaseConfig = { ... }`. Keep this page open for the next step.

### 3. Paste your settings into `firebase-config.js`
1. Open `firebase-config.js` from this folder in Notepad.
2. Replace each `PASTE_...` value with the matching value from Firebase: `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`.
3. Save the file. (If you closed the page: ⚙️ **Project settings** → **General** → scroll to **Your apps** → **Config**.)

### 4. Turn on Google sign-in
1. Left menu: **Build → Authentication → Get started**.
2. Click **Google**, switch it **on**, choose your email as the support email, then click **Save**.
3. Open the **Settings** tab → **Authorized domains** → **Add domain**, and add `yourname.github.io`, using your GitHub username from step 8. You can come back and do this after step 8.

### 5. Create the database and lock it down
1. Left menu: **Build → Firestore Database → Create database**.
2. Location: **asia-south1 (Mumbai)**. You can't change this later.
3. Choose **Start in production mode** and click **Create**.
4. Open the **Rules** tab. Delete everything there, paste the whole contents of `firestore.rules` from this folder, then click **Publish**.

### 6. Get the notification key
1. ⚙️ **Project settings → Cloud Messaging**.
2. Under **Web configuration → Web Push certificates**, click **Generate key pair**.
3. Copy the long key and paste it into `firebase-config.js` in place of `PASTE_WEB_PUSH_KEY_PAIR`. Save.

### 7. Download the server key (keep this secret)
1. ⚙️ **Project settings → Service accounts → Generate new private key → Generate key**.
2. A `.json` file downloads. It works like a master password for your database:
   - **Never** upload it into the GitHub repository.
   - You'll paste its contents into a GitHub *secret* in step 9, then you can delete the file.

---

## Part B — GitHub (hosting and reminders)

### 8. Put the app on GitHub
1. Create a free account at <https://github.com> if you don't have one. Your username becomes part of the app's address.
2. Click **+** (top right) → **New repository**. Name: `kinhold`. Choose **Public** (GitHub Pages is free for public repositories; your data stays private in Firebase). Click **Create repository**.
3. On the new page, click **uploading an existing file**.
4. Drag **everything inside this folder** into the upload box: all files plus the `icons`, `notifier` and `.github` folders. Do **not** drag the secret `.json` key from step 7.
   - On Windows, the `.github` folder may be hidden. In File Explorer, choose **View → Show → Hidden items**.
5. Click **Commit changes**.
6. Check that the repository shows the `.github` folder. If it's missing, click **Add file → Create new file**, type `.github/workflows/reminders.yml` as the name, paste in the contents of that file, and commit.

### 9. Add the secret key
1. In the repository: **Settings → Secrets and variables → Actions → New repository secret**.
2. Name: `FIREBASE_SERVICE_ACCOUNT`
3. Value: open the `.json` key from step 7 in Notepad, select everything (Ctrl+A), copy, and paste it here. Click **Add secret**.
4. Delete the `.json` file from your Downloads folder.

### 10. Switch on the website
1. **Settings → Pages**.
2. Under **Build and deployment**: Source **Deploy from a branch**, Branch **main**, folder **/ (root)**. Click **Save**.
3. After a minute or two, the page shows your address: `https://yourname.github.io/kinhold/`
4. If you haven't yet, do step 4.3 now: add `yourname.github.io` to Firebase's authorized domains.

### 11. Check that reminders are running
1. Open the **Actions** tab. If it asks, click **I understand my workflows, go ahead and enable them**.
2. Click **Send reminders → Run workflow → Run workflow**.
3. After about 30 seconds, it should show a green tick ✓. If you see a red ✗, click it to read the message. The message usually says which step to redo.

From now on it runs by itself every 5 minutes.

---

## Part C — On your phone

1. Open `https://yourname.github.io/kinhold/` in **Chrome**.
2. Tap **Continue with Google**.
3. On the Today tab, tap **Turn on** in the "Get reminders on this phone" card, then **Allow**.
4. Tap **Install** (or Chrome **⋮** → **Install app** / **Add to Home screen**).
5. Tap your round initial (top right) → **Send a test** to check that notifications appear.
6. To share with family: tap your initial → **Invite family** → send the link on WhatsApp. Each person opens the link, signs in with Google, and joins your home. Each person turns on reminders on their own phone.

**iPhone:** open the link in Safari, tap **Share → Add to Home Screen**, then open the app from the home screen and turn on reminders. (Apple only allows web app notifications after the app is added to the home screen, on iOS 16.4 or later.)

---

## Using it

- **Ration:** tap staples to add them, or type "Basmati rice 5 kg". Tick an item when it's bought. **Share list** sends the list grouped by shop section.
- **Repairs / Chores / Bills:** set a date and a **reminder time** to get a phone alert. Repeating chores and bills move to their next date when you tick them.
- **Morning summary:** at 8 am, each phone gets a summary of what's due today and what's overdue.
- **Undo:** every tick and delete can be undone from the pop-up at the bottom.
- Works offline. Changes sync when you're back online.

## Costs

Everything here stays inside the free plans for a family: Firebase's free Spark plan (no card needed), GitHub Pages and GitHub Actions in a public repository.

## If something goes wrong

| What you see | Fix |
|---|---|
| "Almost there" screen | `firebase-config.js` still has `PASTE_...` values (step 3), or the new file hasn't uploaded. |
| "This web address isn't allowed yet" | Add your `github.io` address in Firebase authorized domains (step 4.3). |
| "Google sign-in is switched off" | Step 4.2. |
| "security rules are blocking the app" | Paste and **Publish** `firestore.rules` (step 5.4). |
| Reminders show "Not set up yet" | Paste the Web Push key (step 6) and upload `firebase-config.js` again. |
| No notifications arrive | Check the Actions tab for a green ✓ (step 11). Check that the secret is named exactly `FIREBASE_SERVICE_ACCOUNT`. On the phone, make sure Chrome notifications are allowed and battery saver isn't blocking Chrome. |
| Changes don't show after updating files | Close the app fully and reopen it. It picks up new versions automatically. |

To change a file later: open it on GitHub, click the ✏️ pencil, paste the new version, then click **Commit changes**. The site updates in about a minute.
