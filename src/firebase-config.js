// ---------------------------------------------------------------
// Bajar-Tok settings. Everything here works on FREE plans (no card).
// ---------------------------------------------------------------

// 1) Firebase (Spark free plan): Project settings → Your apps → Web app → Config.
//    These values are not secret; security comes from firestore.rules.
export const firebaseConfig = {
  apiKey: "AIzaSyBPCWs2NUXnCPPdzyFVhEEjjdQ8MVmMNmE",
  authDomain: "bajartok.firebaseapp.com",
  projectId: "bajartok",
  storageBucket: "bajartok.firebasestorage.app",
  messagingSenderId: "42639548720",
  appId: "1:42639548720:web:6a688469f155cf213268f5",
};

// 2) Cloudinary (free plan, no card): stores product photos and videos.
//    Dashboard → "Cloud name"; Settings → Upload → Upload presets → your UNSIGNED preset name.
export const CLOUDINARY = {
  cloudName: "usbqda3c",
  uploadPreset: "bajartok_unsigned",
};

// 3) Login: "google" is free. "phone" (SMS code) needs the paid Firebase Blaze plan.
export const LOGIN_METHOD = "google";

// 4) AI features (scanner, chatbot answers, translation, photo checks) cost money per use.
//    Keep false until you can pay; the app works without them (ready answers still work).
export const AI_ENABLED = false;
export const FUNCTIONS_REGION = "asia-south1";
