/*
  "ai" function: the app's scanner, chatbot, translation and photo checks call this.
  It runs on Google's servers, so your Claude API key is never inside the app.
  Set the key once:  firebase functions:secrets:set ANTHROPIC_API_KEY
*/
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");

admin.initializeApp();
const API_KEY = defineSecret("ANTHROPIC_API_KEY");

const DAILY_LIMIT = 150;                  // AI calls per person per day (protects your bill)
const MODELS = { quick: "claude-haiku-5-5", default: "claude-sonnet-5-5" };
const MAX_TEXT = 60000;                   // characters per request

/* Claude needs user/assistant turns to alternate: join neighbours with the same role. */
function mergeTurns(messages) {
  const out = [];
  for (const m of messages) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim()) continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += "\n\n" + m.content;
    else out.push({ role: m.role, content: m.content });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

async function countUse(uid) {
  const db = admin.firestore();
  const ref = db.doc(`aiUsage/${uid}`);
  const day = new Date().toISOString().slice(0, 10);
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const n = s.exists && s.data().day === day ? s.data().n : 0;
    if (n >= DAILY_LIMIT) throw new HttpsError("resource-exhausted", "Daily AI limit reached");
    tx.set(ref, { day, n: n + 1 });
  });
}

async function isOwner(uid) {
  return (await admin.firestore().doc(`admins/${uid}`).get()).exists;
}

async function imageBlock(img, uid) {
  if (img && typeof img.path === "string") {
    const p = img.path;
    const ok = /^uploads\/[^/]+\/[^/]+$/.test(p) || (/^private\/[^/]+\/[^/]+$/.test(p) && (p.startsWith(`private/${uid}/`) || (await isOwner(uid))));
    if (!ok) throw new HttpsError("permission-denied", "Not allowed to read that image");
    const file = admin.storage().bucket().file(p);
    const [meta] = await file.getMetadata();
    if (Number(meta.size) > 8 * 1024 * 1024) throw new HttpsError("invalid-argument", "Image too large");
    const [buf] = await file.download();
    const type = /^image\/(jpeg|png|webp|gif)$/.test(meta.contentType) ? meta.contentType : "image/jpeg";
    return { type: "image", source: { type: "base64", media_type: type, data: buf.toString("base64") } };
  }
  if (img && typeof img.data === "string" && /^image\/(jpeg|png|webp)$/.test(img.media_type) && img.data.length < 7_000_000) {
    return { type: "image", source: { type: "base64", media_type: img.media_type, data: img.data } };
  }
  throw new HttpsError("invalid-argument", "Bad image");
}

exports.ai = onCall(
  { secrets: [API_KEY], region: "asia-south1", timeoutSeconds: 120, memory: "512MiB", maxInstances: 10 },
  async (req) => {
    if (!req.auth) throw new HttpsError("unauthenticated", "Please log in");
    const { messages, images = [], tier, json } = req.data || {};
    if (!Array.isArray(messages) || !messages.length) throw new HttpsError("invalid-argument", "No messages");
    const turns = mergeTurns(messages.slice(-20));
    if (!turns.length || turns[turns.length - 1].role !== "user") throw new HttpsError("invalid-argument", "Last turn must be the user");
    if (turns.reduce((n, m) => n + m.content.length, 0) > MAX_TEXT) throw new HttpsError("invalid-argument", "Too much text");
    if (!Array.isArray(images) || images.length > 4) throw new HttpsError("invalid-argument", "Too many images");

    await countUse(req.auth.uid);

    const last = turns[turns.length - 1];
    if (images.length) {
      const blocks = [];
      for (const im of images) blocks.push(await imageBlock(im, req.auth.uid));
      last.content = [...blocks, { type: "text", text: last.content }];
    }
    const body = {
      model: MODELS[tier] || MODELS.default,
      max_tokens: 1024,
      messages: turns,
      ...(json ? { system: "Reply with only one valid JSON value and no other text." } : {}),
    };
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": API_KEY.value(), "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error("Claude API error", r.status, j && j.error);
      throw new HttpsError(r.status === 429 ? "resource-exhausted" : "internal", "AI service error");
    }
    const text = (j.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
    return { text };
  }
);

exports._test = { mergeTurns };
