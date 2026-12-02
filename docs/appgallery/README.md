# Publishing on Huawei AppGallery

Why: a Huawei phone in **Pure Mode** (Enhanced protection) installs only apps checked by AppGallery, so it blocks the
APK from the website however the app is built. The APK itself checks clean (2 December 2026, Android 1.7.8): one
permission (internet), no plain-HTTP traffic, no backups, not debuggable, signed with v1, v2 and v3 schemes.
Publishing on AppGallery is the way to install it with Pure Mode on. Until then, the download page and the in-app help
tell Huawei users how to install it.

Everything in this folder is ready to paste or upload. The steps that need you (an account in your name) are marked
**you**.

## 1. Developer account (you)

1. Create a HUAWEI ID, then sign in at [developer.huawei.com](https://developer.huawei.com/consumer/en/) and choose
   **Console → Identity verification → Individual**
   ([Huawei: individual verification](https://developer.huawei.com/consumer/en/doc/start/ibca-0000001062388135)).
2. Documents Huawei accepts: an ID card or passport, each with a bank document. The ID scan must show your full name in
   English. Registration is free.
3. Huawei gives no fixed review time for the verification.

## 2. Create the app in AppGallery Connect (you)

[AppGallery Connect → My apps → New app](https://developer.huawei.com/consumer/en/doc/app/agc-help-releaseapkrpk-0000001106463276)

| Field | Value |
|---|---|
| Package type | APK |
| Device | Mobile phone |
| App name | Health Expo Passport |
| Package name | `org.newstart.expopassport` (must match; it is the installed app's id) |
| Default language | English |
| Category | Health (choose the closest health category the console offers) |
| Price | Free |
| Countries | South Africa (add others if churches there use it) |

## 3. Listing text (paste)

**Brief introduction** (Huawei allows 80 characters; this is 64):

```
Health checks, home plans and volunteers for church Health Expos
```

**Full introduction** (Huawei allows 8,000 characters):

```
Health Expo Passport is the tool a church health team uses at a community Health Expo.

At the registration desk the team asks the visitor's consent, then records eight simple checks: blood pressure, blood sugar, cholesterol, weight and BMI, fruit and vegetables, exercise, water and sleep. Each visitor gets a health age, plain-language results and a home plan they can take away on a printed card or by WhatsApp.

Station lines show who is waiting, who is being served and who is next, on every desk of the team at once. Volunteers pledge to help, pick a station and are checked in on the day.

Privacy comes first. Nothing is recorded without consent, readings are deleted seven days after the visit, each church sees only its own records, and the copy on the phone is encrypted. There are no adverts and no tracking.

Try it in Practice mode with demo visitors, no account needed. Church teams sign in to share records between their desks.
```

**Privacy policy URL:** `https://health-expo-passport.ndlovufanelesibonge8.workers.dev/privacy.html`
(Huawei requires a reachable privacy policy for apps that collect user data.)

**Support email:** `healthexpopassport@gmail.com` (the address already on the landing page).

## 4. Images (upload)

- **Screenshots:** `screenshots/1-home.png` … `5-queue.png`, 450 × 800 PNG, each under 200 KB. Huawei asks for 3 to 8
  phone screenshots at 450 × 800 or 800 × 450, 2 MB or less each
  ([Huawei: visual asset specifications](https://developer.huawei.com/consumer/en/doc/app/agc-help-app-material-requirement-0000001146534651)).
  Re-take them after a UI change with `node tools/store-shots.js`.
- **Icon:** the console asks for its own size; `icons/` holds the app's icons (`icon-512.png` is the largest).

## 5. Upload the APK (you)

- File: the newest release's APK from [GitHub Releases](https://github.com/BongaNdlovu/Health-Expo-Passport/releases)
  (or `capacitor/android/app-release-signed.apk` after `npm run release -- -Android`).
- **App signing:** keep the app signed with the project's own key (the key the installed app already has), so phones that
  installed it from the website can update from AppGallery and the other way round. If the console offers to re-sign the
  app with a Huawei-generated key, decline it for this reason.
- **Content rating / age:** answer the questionnaire honestly: health information is recorded with consent; no violence,
  gambling, purchases or adverts.

## 6. Submit for review (you)

Huawei's review guidelines expect the introduction and screenshots to match what the app does
([Huawei: AppGallery review guidelines](https://developer.huawei.com/consumer/en/doc/30202)). The Practice mode lets a
reviewer use every screen without an account; say so in the reviewer notes:

```
No account is needed to review the app: on the first screen tap "Try it with demo visitors" (Practice mode). Signing in is only for church health teams sharing records.
```

## Not checked

- The live AppGallery Connect console (fields can differ from the help pages above).
- Whether AppGallery asks a health app for extra documents in South Africa; the review will say if it does.
