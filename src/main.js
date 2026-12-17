/*
  Bajar-Tok platform bridge.
  The app page (index.html) asks for capabilities with window.claude.use(name),
  exactly as it did on Claude. This file answers those requests with Firebase and Android:
    db      -> Cloud Firestore (free Spark plan)
    assets  -> Cloudinary (free plan) for photos/videos; private documents in Firestore
    user    -> Firebase Authentication (Google account, free; or phone SMS on the paid plan)
    sample  -> the "ai" Cloud Function (Claude API on the server)
    tts     -> Android's own text-to-speech (supports Nepali when the voice is installed)
*/
import { initializeApp } from "firebase/app";
import {
  initializeFirestore, persistentLocalCache, persistentSingleTabManager,
  doc, collection, setDoc, updateDoc, deleteDoc, getDoc, onSnapshot,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged,
  signInWithCredential, PhoneAuthProvider, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, RecaptchaVerifier, signInWithPhoneNumber, signOut,
} from "firebase/auth";
import { Capacitor } from "@capacitor/core";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { firebaseConfig, FUNCTIONS_REGION, AI_ENABLED, CLOUDINARY, LOGIN_METHOD } from "./firebase-config.js";

const native = Capacitor.isNativePlatform();
const configured = !String(firebaseConfig.apiKey || "").startsWith("PASTE");
const resolve = window.__btResolve || (() => {});

/* ---------------- text for the login box ---------------- */
const TXT = {
  en: {
    title: "Log in", why: "Needed to promote products, like, rate and ask questions. Browsing is free.", google: "Continue with Google", gfail: "Google login did not finish. Please try again.",
    phone: "Mobile number", send: "Send code", code: "6-digit code from SMS", verify: "Log in",
    sending: "Sending code…", sent: "Code sent to {p}", checking: "Checking…", bad_phone: "Enter a valid mobile number.",
    bad_code: "Wrong or expired code. Try again.", failed: "Could not send the code. Check the number and try again.",
    logged: "Logged in: {p}", logout: "Log out", noconfig: "Firebase is not set up yet (see README). Showing sample shops only.",
    install_voice: "Install Nepali voice", close: "Close", nomedia: "Photo/video storage is not set up yet (Cloudinary, see README).",
  },
  ne: {
    title: "लगइन गर्नुहोस्", why: "प्रचार, लाइक, मूल्याङ्कन र प्रश्न सोध्न चाहिन्छ। हेर्न सित्तैमा।", google: "Google बाट जारी राख्नुहोस्", gfail: "Google लगइन पूरा भएन। फेरि प्रयास गर्नुहोस्।",
    phone: "मोबाइल नम्बर", send: "कोड पठाउनुहोस्", code: "SMS मा आएको ६ अंकको कोड", verify: "लगइन गर्नुहोस्",
    sending: "कोड पठाउँदै…", sent: "{p} मा कोड पठाइयो", checking: "जाँच्दै…", bad_phone: "सही मोबाइल नम्बर राख्नुहोस्।",
    bad_code: "कोड गलत वा पुरानो भयो। फेरि प्रयास गर्नुहोस्।", failed: "कोड पठाउन सकिएन। नम्बर जाँचेर फेरि प्रयास गर्नुहोस्।",
    logged: "लगइन: {p}", logout: "लगआउट", noconfig: "Firebase अझै सेट भएको छैन (README हेर्नुहोस्)। नमुना पसल मात्र देखाउँदै।",
    install_voice: "नेपाली आवाज इन्स्टल गर्नुहोस्", close: "बन्द गर्नुहोस्", nomedia: "फोटो/भिडियो राख्ने ठाउँ अझै सेट भएको छैन (Cloudinary, README हेर्नुहोस्)।",
  },
};
const lang = () => { try { return localStorage.getItem("bt_lang") === "en" ? "en" : "ne"; } catch { return "ne"; } };
const t = (k, v) => { let s = TXT[lang()][k] || TXT.en[k] || k; for (const x in v || {}) s = s.split("{" + x + "}").join(v[x]); return s; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------------- no Firebase settings yet: run with sample shops ---------------- */
if (!configured) {
  console.warn("Bajar-Tok: paste your Firebase config into src/firebase-config.js");
  resolve(null);
  document.addEventListener("DOMContentLoaded", () => {
    document.body.classList.add("noauth");
    document.querySelectorAll(".authBox").forEach((b) => { b.innerHTML = `<div class="authcard"><span>${esc(t("noconfig"))}</span></div>`; });
  });
} else {
  start();
}

async function start() {
  const app = initializeApp(firebaseConfig);
  const fs = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentSingleTabManager() }),
    ignoreUndefinedProperties: true,
  });
  const fns = getFunctions(app, FUNCTIONS_REGION);
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  // Media links. Cloudinary links get a smaller, phone-friendly version (saves free credits).
  window.__btBlob = (id) => {
    const u = String(id || "");
    if (u.startsWith("https://res.cloudinary.com/")) {
      if (u.includes("/image/upload/")) return u.replace("/image/upload/", "/image/upload/f_auto,q_auto,w_1080,c_limit/");
      if (u.includes("/video/upload/")) return u.replace("/video/upload/", "/video/upload/q_auto,w_720,c_limit/");
      return u;
    }
    return u.startsWith("https://") ? u : "";
  };

  // wait until Firebase knows whether someone is logged in
  const firstUser = await new Promise((r) => { const off = onAuthStateChanged(auth, (u) => { off(); r(u); }); });
  let uid = firstUser ? firstUser.uid : null;
  let phone = firstUser ? firstUser.phoneNumber : "";
  onAuthStateChanged(auth, (u) => { if ((u ? u.uid : null) !== uid) location.reload(); });

  /* ---------- db ---------- */
  const db = {
    doc(path) {
      const r = doc(fs, path);
      return {
        set: (d) => setDoc(r, d),
        update: (d) => updateDoc(r, d),
        delete: () => deleteDoc(r),
        get: async () => { const s = await getDoc(r); return { exists: s.exists(), data: () => s.data() }; },
      };
    },
    collection(path) {
      return {
        onSnapshot(cb, err) {
          return onSnapshot(collection(fs, path), { includeMetadataChanges: true },
            (s) => cb({ docs: s.docs.map((d) => ({ id: d.id, data: () => d.data() })), metadata: { fromCache: s.metadata.fromCache } }),
            (e) => err && err({ code: e.code, message: e.message }));
        },
      };
    },
  };

  /* ---------- uploads ---------- */
  const cloudReady = CLOUDINARY && CLOUDINARY.cloudName && !String(CLOUDINARY.cloudName).startsWith("PASTE");
  async function shrinkImage(file, maxSide, quality) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; setTimeout(() => rej(new Error("timeout")), 8000); });
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((res) => { c.toBlob((b) => res(b || file), "image/jpeg", quality); setTimeout(() => res(file), 8000); });
    } catch { return file; } finally { URL.revokeObjectURL(url); }
  }
  const blobToDataUrl = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
  const assets = uid ? {
    async upload(file, opt) {
      const rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      if (opt && opt.private) {
        // PAN / registration photo: small JPEG kept in Firestore, readable only by the seller and the owner
        const small = await shrinkImage(file, 1000, 0.7);
        const data = await blobToDataUrl(small);
        if (data.length > 900000) throw new Error("Document photo too large");
        await setDoc(doc(fs, "privateFiles", uid, "files", rid), { data, t: Date.now() });
        return { id: `fs:privateFiles/${uid}/files/${rid}` };
      }
      if (!cloudReady) throw new Error(t("nomedia"));
      const isVideo = /^video\//.test(file.type);
      const body = new FormData();
      body.append("file", isVideo ? file : await shrinkImage(file, 1600, 0.82));
      body.append("upload_preset", CLOUDINARY.uploadPreset);
      body.append("folder", `bajartok/${uid}`);
      const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/${isVideo ? "video" : "image"}/upload`, { method: "POST", body });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.secure_url) throw new Error((j.error && j.error.message) || "Upload failed");
      return { id: j.secure_url, url: j.secure_url, sizeBytes: j.bytes, contentType: file.type };
    },
  } : null;
  // private documents (owner moderation): show the photo in a simple viewer
  document.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-private]"); if (!a) return; e.preventDefault();
    const path = String(a.dataset.private || "").replace(/^fs:/, "");
    try {
      const s = await getDoc(doc(fs, ...path.split("/")));
      const data = s.exists() ? s.data().data : "";
      if (!/^data:image\//.test(data)) throw new Error();
      const v = document.createElement("div");
      v.style.cssText = "position:fixed;inset:0;z-index:99;background:#000d;display:grid;place-items:center;padding:16px";
      const img = document.createElement("img"); img.src = data; img.style.cssText = "max-width:100%;max-height:85vh;border-radius:8px";
      const b = document.createElement("button"); b.textContent = t("close"); b.style.cssText = "margin-top:12px;height:44px;padding:0 18px;border-radius:10px;border:0;font-weight:800";
      const w = document.createElement("div"); w.style.cssText = "display:grid;justify-items:center"; w.append(img, b); v.append(w);
      v.addEventListener("click", () => v.remove()); document.body.append(v);
    } catch { alert("Could not open the document."); }
  });

  /* ---------- user ---------- */
  let ownerCache = null;
  const user = {
    id: async () => uid,
    me: async () => ({ id: uid }),
    isOwner: async () => {
      if (!uid) return false;
      if (ownerCache === null) { try { ownerCache = (await getDoc(doc(fs, "admins", uid))).exists(); } catch { ownerCache = false; } }
      return ownerCache;
    },
    canEdit: async () => user.isOwner(),
    profiles: async () => ({}),
  };

  /* ---------- AI (through the server, so the API key stays secret) ---------- */
  const aiCall = httpsCallable(fns, "ai", { timeout: 120000 });
  async function toJpeg(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return { media_type: "image/jpeg", data: c.toDataURL("image/jpeg", 0.85).split(",")[1] };
    } finally { URL.revokeObjectURL(url); }
  }
  async function runAi(input, opts, json) {
    const messages = typeof input === "string" ? [{ role: "user", content: input }] : input;
    const list = opts && opts.images ? (opts.images instanceof Blob || opts.images.__path ? [opts.images] : Array.from(opts.images)) : [];
    const images = [];
    for (const im of list.slice(0, 4)) images.push(im && im.__path ? { path: im.__path } : await toJpeg(im));
    try {
      const r = await aiCall({ messages, images, tier: opts && opts.modelTier === "quick" ? "quick" : "default", json: !!json });
      return String((r.data && r.data.text) || "");
    } catch (e) {
      const c = String(e.code || "");
      throw { code: c.includes("unauthenticated") ? "not_granted" : c.includes("resource-exhausted") ? "rate_limited" : "upstream_error", message: e.message };
    }
  }
  const parseJson = (text) => {
    try { return JSON.parse(text); } catch {}
    const f = text.match(/```(?:json)?\s*([\s\S]*?)```/); if (f) { try { return JSON.parse(f[1]); } catch {} }
    const a = text.search(/[[{]/), b = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
    if (a >= 0 && b > a) { try { return JSON.parse(text.slice(a, b + 1)); } catch {} }
    throw { code: "invalid_json", message: "No JSON in reply", text };
  };
  let sample = null;
  if (AI_ENABLED && uid) {
    sample = async (input, opts = {}) => { const text = await runAi(input, opts, false); if (opts.onText) opts.onText({ text, delta: text }); return { text, truncated: false }; };
    sample.json = async (input, opts = {}) => parseJson(await runAi(input, opts, true));
    sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 4, maxInputBytes: 20e6, mediaTypes: ["image/jpeg", "image/png", "image/webp"] } });
  }

  /* ---------- Android text-to-speech ---------- */
  let tts = null;
  if (native) {
    let speaking = false, langs = [];
    try { langs = (await TextToSpeech.getSupportedLanguages()).languages || []; } catch {}
    const map = { ne: "ne-NP", hi: "hi-IN", en: "en-US" };
    tts = {
      async speak(text, o = {}) {
        speaking = true;
        try { await TextToSpeech.speak({ text: String(text).slice(0, 2000), lang: map[o.language] || "en-US", rate: Math.max(0.7, Math.min(1.5, o.rate || 1)), queueStrategy: 0 }); }
        finally { speaking = false; }
        return { playedMs: 0 };
      },
      async stop() { speaking = false; try { await TextToSpeech.stop(); } catch {} },
      active: () => speaking,
      languages: async () => [...new Set(langs.map((l) => String(l).split(/[-_]/)[0].toLowerCase()))],
      onState: () => () => {},
    };
    window.BT_INSTALL_VOICE = () => TextToSpeech.openInstall().catch(() => {});
  }

  resolve({ use: async (n) => ({ db, assets, user, sample, tts }[n] ?? null) });

  /* ---------------- login box ---------------- */
  let verificationId = null, webConfirm = null, busy = false;
  const who = () => (auth.currentUser && (auth.currentUser.displayName || auth.currentUser.email || auth.currentUser.phoneNumber)) || phone || "";
  const fmtPhone = (raw) => {
    const d = String(raw || "").replace(/[^\d+]/g, "");
    if (d.startsWith("+")) return d.length >= 11 ? d : null;
    if (/^9[78]\d{8}$/.test(d)) return "+977" + d;          // Nepal mobile
    if (/^[6-9]\d{9}$/.test(d)) return "+91" + d;           // India mobile
    return null;
  };
  function render(step, msg, bad) {
    document.body.classList.toggle("noauth", !uid);
    document.querySelectorAll(".authBox").forEach((box) => {
      if (uid) {
        box.innerHTML = `<div class="authline"><span>${esc(t("logged", { p: who() }))}</span><button type="button" data-auth="logout">${esc(t("logout"))}</button></div>`;
        return;
      }
      const note = `<span class="hint" style="${bad ? "color:#ffd0d6;font-weight:700" : ""}">${esc(msg || "")}</span>`;
      if (LOGIN_METHOD !== "phone") {
        box.innerHTML = `<div class="authcard"><b>${esc(t("title"))}</b><span class="hint">${esc(t("why"))}</span>
          <button type="button" data-auth="google">${esc(t("google"))}</button>${note}</div>`;
        return;
      }
      box.innerHTML = `<form class="authcard" data-auth="form" novalidate>
        <b>${esc(t("title"))}</b><span class="hint">${esc(t("why"))}</span>
        ${step === "code"
          ? `<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="${esc(t("code"))}" aria-label="${esc(t("code"))}"><button type="submit">${esc(t("verify"))}</button>`
          : `<input name="phone" inputmode="tel" autocomplete="tel" placeholder="98XXXXXXXX" aria-label="${esc(t("phone"))}"><button type="submit">${esc(t("send"))}</button>`}
        ${note}<div id="bt-recaptcha"></div></form>`;
    });
  }
  async function googleLogin() {
    if (busy) return; busy = true;
    try {
      if (native) {
        const r = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
        const idToken = r && r.credential && r.credential.idToken;
        if (!idToken) throw new Error("no token");
        await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
      } else {
        const provider = new GoogleAuthProvider();
        try { await signInWithPopup(auth, provider); }
        catch (e) { if (String(e.code || "").includes("popup")) await signInWithRedirect(auth, provider); else throw e; }
      }
      // onAuthStateChanged reloads the app as the logged-in person
    } catch { render("google", t("gfail"), true); }
    busy = false;
  }
  if (!native) getRedirectResult(auth).catch(() => {});
  async function sendCode(num) {
    if (native) {
      await FirebaseAuthentication.removeAllListeners();
      await FirebaseAuthentication.addListener("phoneCodeSent", (e) => { verificationId = e.verificationId; render("code", t("sent", { p: num })); });
      await FirebaseAuthentication.addListener("phoneVerificationCompleted", (e) => { if (e.verificationCode && verificationId) finish(e.verificationCode); });
      await FirebaseAuthentication.addListener("phoneVerificationFailed", () => render("phone", t("failed"), true));
      await FirebaseAuthentication.signInWithPhoneNumber({ phoneNumber: num, skipNativeAuth: true });
    } else {
      const v = new RecaptchaVerifier(auth, "bt-recaptcha", { size: "invisible" });
      webConfirm = await signInWithPhoneNumber(auth, num, v);
      render("code", t("sent", { p: num }));
    }
  }
  async function finish(code) {
    if (busy) return; busy = true;
    try {
      if (native) await signInWithCredential(auth, PhoneAuthProvider.credential(verificationId, code));
      else await webConfirm.confirm(code);
    } catch { render("code", t("bad_code"), true); }
    busy = false;
  }
  document.addEventListener("submit", async (e) => {
    const f = e.target.closest('[data-auth="form"]'); if (!f) return; e.preventDefault();
    if (f.elements.phone) {
      const num = fmtPhone(f.elements.phone.value); if (!num) { render("phone", t("bad_phone"), true); return; }
      render("phone", t("sending"));
      try { await sendCode(num); } catch { render("phone", t("failed"), true); }
    } else if (f.elements.code) {
      const code = f.elements.code.value.replace(/\D/g, ""); if (code.length < 6) { render("code", t("bad_code"), true); return; }
      render("code", t("checking")); await finish(code);
    }
  });
  document.addEventListener("click", async (e) => {
    if (e.target.closest('[data-auth="google"]')) googleLogin();
    if (e.target.closest('[data-auth="logout"]')) { try { if (native) await FirebaseAuthentication.signOut(); } catch {} await signOut(auth); }
    if (e.target.closest("#langSw")) setTimeout(() => render(verificationId || webConfirm ? "code" : "phone"), 0);
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => render("phone")); else render("phone");

  /* ---------------- web app: work offline after the first visit ---------------- */
  if (!native && "serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
}
