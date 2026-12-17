# Bajar-Tok — app (free launch edition)

This folder is the real app version of the Bajar-Tok prototype. It is set up so you can launch it for **₹0, with no credit/debit card**:

| Need | Free service used | Card needed? |
|---|---|---|
| Database (shops, products, likes, reviews, questions) | Firebase **Spark** plan — Cloud Firestore | No |
| Login | Firebase Authentication — **Google account** | No |
| Product photos and videos | **Cloudinary** free plan | No |
| Web app (opens in any phone browser, can be added to home screen) | Firebase Hosting (Spark) | No |
| Android app (APK) | Built free by **GitHub Actions**, shared as a GitHub download link | No |
| Ad voice | The phone's own text-to-speech (Nepali voice when installed) | No |

Switched **off** for now because they cost money: AI features (scanner, AI chat answers, translation, photo checks), phone SMS login, and Google Play Store. The app works without them; see Part 7 to add them later.

| File / folder | What it is |
|---|---|
| `index.html` | The app screens (made from the prototype with `tools/sync-from-prototype.py`) |
| `src/main.js` | Bridge between the screens and Firebase / Cloudinary / Android |
| `src/firebase-config.js` | **Your settings** go here (Firebase + Cloudinary) |
| `firestore.rules` | Who can read and change what |
| `public/` | Web app icon, manifest and offline helper |
| `android/` | Android project |
| `.github/workflows/` | Free automatic APK builds |
| `store/` | Icons, feature graphic, privacy policy draft |
| `functions/`, `storage.rules` | Only for the paid setup later (Part 7) — ignore for now |

> The prototype on Claude and this app have separate data.
> Make every account below with your **personal** Google account, not your college one.

---

## Part 1 — What you need (all free)

- A personal Google account (Gmail)
- A GitHub account — github.com
- A Cloudinary account — cloudinary.com (free plan, no card)
- A laptop with **Node.js 24** (nodejs.org) — used for a few commands

---

## Part 2 — Firebase on the free Spark plan (about 20 minutes)

**Do not upgrade to Blaze.** On Spark you cannot be charged: if a free limit is reached, that part simply pauses until the next day or month.

1. console.firebase.google.com → **Create a project** → name `bajartok` → finish.
2. Build → **Authentication** → Get started → Sign-in method → **Google** → Enable → choose your support email → Save.
3. Build → **Firestore Database** → Create database → **Production mode** → location **asia-south1 (Mumbai)**.
4. Project settings (gear) → Your apps:
   - Add a **Web app** (`</>`) → name `bajartok-web` → tick **"Also set up Firebase Hosting"** → copy the `firebaseConfig` values into **`src/firebase-config.js`**.
   - Add an **Android app** → package name **`np.bajartok.app`** → download **`google-services.json`** (keep it private).
5. On your laptop, inside this folder:
   ```
   npm install
   npm install -g firebase-tools
   firebase login
   firebase use --add          (pick your project)
   npm run build
   firebase deploy --only firestore:rules,hosting
   ```
   Your web app is now live at **https://YOUR-PROJECT-ID.web.app** 🎉

---

## Part 3 — Cloudinary for photos and videos (about 10 minutes)

1. Sign up at cloudinary.com (free plan).
2. Dashboard → copy your **Cloud name**.
3. Settings (gear) → **Upload** → Upload presets → **Add upload preset**:
   - Name: `bajartok_unsigned`
   - Signing mode: **Unsigned**
   - Folder: `bajartok`
   - Allowed formats (if shown): `jpg, jpeg, png, webp, mp4, mov, webm`
   - Save.
4. Put the cloud name (and preset name, if different) into `CLOUDINARY` in **`src/firebase-config.js`**.
5. Rebuild and redeploy the web app: `npm run build` then `firebase deploy --only hosting`.

The app makes photos smaller before upload and asks Cloudinary for phone-sized versions when showing them, so the free credits last longer. Ask shops to keep videos **15–30 seconds**.

---

## Part 4 — Make yourself the owner (moderation)

1. Open the web app, go to Profile → **Continue with Google**.
2. Firebase → Authentication → Users → copy your **User UID**.
3. Firestore → Start collection **`admins`** → Document ID = your UID → field `role` = `owner` → Save.
4. Reload the app: the **Moderation** section appears at the bottom of Profile.

---

## Part 5 — Share it

### A. Web app link (easiest for everyone)
Send **https://YOUR-PROJECT-ID.web.app** on WhatsApp/Facebook. On Android Chrome, people can tap ⋮ → **Add to Home screen** and it opens like an app.

### B. Android APK (real app, free, no Play Store)
1. Create a GitHub repository and upload this folder (GitHub Desktop is easiest).
   - To give people a public download link, the repository must be **public**. That is safe: it contains no passwords; `google-services.json` and keys are kept out on purpose (`.gitignore`) and go into **secrets** instead.
2. Repository → Settings → Secrets and variables → Actions → **New repository secret**:
   - `KEYSTORE_PASSWORD` — a long password. **Write it down; losing it means you can't update the app.**
   - `GOOGLE_SERVICES_JSON_BASE64` — your `google-services.json` as text:
     - Windows (PowerShell): `[Convert]::ToBase64String([IO.File]::ReadAllBytes("google-services.json")) | Set-Clipboard`
     - Mac: `base64 -i google-services.json | pbcopy`  ·  Linux: `base64 -w0 google-services.json`
3. Actions tab → **Make signing key (run once)** → Run. Download **signing-key-DELETE-AFTER-DOWNLOAD**:
   - Keep `upload.jks` safe in two places.
   - Add secret `KEYSTORE_BASE64` = the text in `upload.jks.base64.txt`.
   - Open `fingerprints.txt` → add both **SHA1** and **SHA256** in Firebase → Project settings → your Android app → **Add fingerprint**. **Google login on Android needs this.**
   - Then download `google-services.json` again from Firebase (it now includes the login settings) and update the `GOOGLE_SERVICES_JSON_BASE64` secret.
   - Delete that workflow run on GitHub (it contains your key).
4. Make a release: on GitHub → **Releases** → Draft a new release → tag **`v1.0`** → Publish. The **Build Android app** workflow builds the APK and attaches it to the release.
5. Share the release link. People download the `.apk` and install it (Android asks them to allow "Install unknown apps" once).

For each update: raise `versionCode` (2, 3, 4…) and `versionName` in `android/app/build.gradle`, then publish a new release tag (`v1.1`, …).

### C. Android Studio (optional)
`npm install` → `npm run android:sync` → put `google-services.json` in `android/app/` → `npx cap open android` → Run.

---

## Part 6 — How far the free limits go

| Free limit | Roughly enough for |
|---|---|
| Firestore: 50,000 reads/day, 20,000 writes/day, 1 GiB | A few dozen shops with a few hundred app opens a day. (Each app open currently reads every shop; this will be optimised when you pass ~100 shops.) |
| Cloudinary: 25 credits/month (1 credit = 1 GB storage, or 1 GB bandwidth, or 1,000 transformations) | Hundreds of short videos and thousands of photo views a month |
| Firebase Hosting: 10 GB storage, 360 MB/day transfer | ~1,000 first-time visits a day (after that the app loads from the phone's cache) |
| Google login | Free with no limit on Spark |

If you hit a limit, nothing is charged — that part pauses until it resets.

---

## Part 7 — Later, when you have some money

| Add | What it needs |
|---|---|
| **Google Play Store** | One-time developer fee. Personal accounts must run a closed test with 12+ testers for 14 days before going public |
| **AI features** | Firebase Blaze plan + a Claude API key: `firebase functions:secrets:set ANTHROPIC_API_KEY`, `firebase deploy --only functions`, then `AI_ENABLED = true` |
| **Phone SMS login** | Firebase Blaze plan (each SMS is charged) → set `LOGIN_METHOD = "phone"` |

Always set a **budget alert** in Google Cloud right after switching to Blaze.

---

## Part 8 — Nepal rules (promotion only)

Bajar-Tok is a **promotion platform only**: shops show products; buyers contact the shop and buy, pay and get delivery **directly from the shop**. No cart, no payments, no commission, and "Featured" is free.

Keep it that way while you run it as an individual. Nepal's E-Commerce Act 2081 covers buying and selling through electronic platforms; one law-firm summary says using a platform only to promote goods is not e-commerce, while other commentary reads the Act more broadly. Have a short talk with a Nepali lawyer before a big public launch, and before you start charging or taking orders.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "Firebase is not set up" / only sample shops | Paste your config in `src/firebase-config.js`, rebuild, redeploy |
| "Photo/video storage is not set up" | Do Part 3 |
| Upload fails with "Upload preset must be whitelisted for unsigned uploads" | The preset's Signing mode must be **Unsigned** |
| Google login fails in the APK | Add SHA1 + SHA256 (Part 5B step 3), download a fresh `google-services.json`, update the secret, rebuild |
| Google login fails on the web | Firebase → Authentication → Settings → Authorized domains: your `*.web.app` domain must be listed |
| "Could not save" / permission errors | `firebase deploy --only firestore:rules` again |
| Nepali ad voice sounds Hindi/English | The phone needs the Nepali voice: Settings → Accessibility → Text-to-speech output → install Nepali. The app shows an "Install Nepali voice" button |
| No Moderation section | Part 4 |

## Keeping the app in step with the prototype
If the Claude prototype gets new features, save its page as `prototype/index.html` and run:
`python3 tools/sync-from-prototype.py prototype/index.html`, then rebuild.
