# The Android app

The Android app opens www.wildindia.app full screen, without a browser bar. Google calls this a Trusted Web Activity. The
guides, the map and the journal are the website's own, so a change to the site reaches everyone without a new version in
the store. A new version is needed only for the name, icon, colours, shortcuts or a new Android requirement.

## Build it

```
npm install --no-save @bubblewrap/core@1.28.1
node android/make.cjs                                   # makes android/project
ANDROID_HOME=/path/to/sdk KEYS=/path/to/keys android/build.sh   # makes android/out/wild-india.aab and .apk
```

Before each upload, raise `appVersionCode` in `make.cjs`.

## The key

`android.keystore` and its password prove that an update comes from us. They are **not** in this repository, and must never
be: it is public. The owner keeps them. If they are lost, Google can reset the upload key from the Play Console.

## The link between the site and the app

`public/.well-known/assetlinks.json` names the app and the keys it may be signed with. Without the right key there, the app
still works, but with a browser bar at the top. It needs:

1. our upload key, which is there, for the `.apk` tried directly on a phone;
2. Google's own signing keys, for everyone who installs from the store. A new app gets up to three, and different phones
   check different ones, so **all** of them go in the same list. They are in the Play Console after the first upload:
   **Protected with Play → Play Store distribution → Go to Play app signing → App signing key**.

## The store page

`store/listing.md` holds every text and form answer. The pictures beside it are real screens of the app.
