# Shopping List

A family shopping list for Acha, Amma, Ardra and Milan. Two tabs: **Wishlist** and **Next day**.
It installs on the phone like an app and opens offline.

Until Firebase is connected, the app runs in **preview mode**: no sign-in, and lists stay on one device.

## Connect Google sign-in and sharing (once, about 10 minutes)

GitHub Pages only serves files, so sign-in and the shared list use Firebase. The free Spark plan is enough.

1. Go to https://console.firebase.google.com and create a project. Google Analytics is not needed.
2. **Authentication → Get started → Sign-in method → Google → Enable → Save.**
3. **Authentication → Settings → Authorized domains → Add domain:** your GitHub Pages host, for example `athul3x4.github.io`.
4. **Firestore Database → Create database.** Choose production mode and a location near you, such as `eur3`.
   - **Rules** tab: replace everything with the contents of `firestore.rules`, then **Publish**.
   - **Data** tab → **Start collection** `members`. Add four documents, one per person:
     - Document ID: their Gmail address in lower case
     - Field `name` (string): `Acha`, `Amma`, `Ardra` or `Milan`
5. **Project settings → Your apps → Web (`</>`)**. Register the app and copy the `firebaseConfig` values into `config.js`:

   ```js
   export const firebaseConfig = {
     apiKey: "...",
     authDomain: "...",
     projectId: "...",
     appId: "..."
   };
   ```

The `firebaseConfig` values are not secret. The Gmail addresses stay in Firebase: **do not put them in this public repository**.

## Install on a phone

- **iPhone:** open the link in Safari → Share → Add to Home Screen.
- **Android:** open the link in Chrome → menu → Add to Home screen / Install app.

## Who has access

Only accounts listed in `members` can read or change the list. To remove someone, delete their document in the Firebase console.
