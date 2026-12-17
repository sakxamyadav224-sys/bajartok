// ---------------------------------------------------------------
// Bajar-Tok settings. Everything here works on FREE plans (no card).
// ---------------------------------------------------------------

// 1) Firebase (Spark free plan): Project settings → Your apps → Web app → Config.
//    These values are not secret; security comes from firestore.rules.
export const firebaseConfig = {
  apiKey: "PASTE_API_KEY",
  authDomain: "PASTE_PROJECT_ID.firebaseapp.com",
  projectId: "PASTE_PROJECT_ID",
  storageBucket: "PASTE_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "PASTE_SENDER_ID",
  appId: "PASTE_APP_ID",
};

// 2) Cloudinary (free plan, no card): stores product photos and videos.
//    Dashboard → "Cloud name"; Settings → Upload → Upload presets → your UNSIGNED preset name.
export const CLOUDINARY = {
  cloudName: "PASTE_CLOUD_NAME",
  uploadPreset: "bajartok_unsigned",
};

// 3) Login: "google" is free. "phone" (SMS code) needs the paid Firebase Blaze plan.
export const LOGIN_METHOD = "google";

// 4) AI features (scanner, chatbot answers, translation, photo checks) cost money per use.
//    Keep false until you can pay; the app works without them (ready answers still work).
export const AI_ENABLED = false;
export const FUNCTIONS_REGION = "asia-south1";
