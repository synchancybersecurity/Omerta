// Each emoji message gets its own random substitution. Older messages still use the first map.
const LEGACY: Record<string, string> = {
  a: "🔒", b: "🗝", c: "🛡", d: "⚔", e: "📵",
  f: "🔪", g: "📡", h: "📻", i: "🔦", j: "🧨",
  k: "⛓", l: "🧿", m: "📿", n: "🕯", o: "📜",
  p: "🏴", q: "☠", r: "💀", s: "🕸", t: "🦂",
  u: "🐍", v: "🦇", w: "🌑", x: "⚰", y: "🪦",
  z: "👁",
  A: "🔐", B: "🗡", C: "🏰", D: "🕳", E: "🚫",
  F: "☣", G: "☢", H: "📛", I: "🔕", J: "🤐",
  K: "🔗", L: "🧱", M: "🛢", N: "⚠", O: "📄",
  P: "🏁", Q: "💣", R: "🦴", S: "🕷", T: "🐉",
  U: "🐺", V: "🦉", W: "🌚", X: "🥀", Y: "⚱",
  Z: "🗿",
  "0": "0", "1": "1", "2": "2", "3": "3", "4": "4",
  "5": "5", "6": "6", "7": "7", "8": "8", "9": "9",
  " ": "▪", ".": "📍", ",": "🔸", "!": "❗", "?": "❓",
  "'": "🔹", '"': "🔶", "-": "➖", _: "➗", "/": "◾",
  ":": "◼", ";": "◻", "(": "⬛", ")": "⬜", "@": "📧",
  "#": "🔢", $: "💰", "%": "💯", "&": "⚜", "*": "✦",
  "+": "➕", "=": "🟰", "<": "◀", ">": "▶", "[": "🔲",
  "]": "🔳", "{": "🟥", "}": "🟦", "|": "⬆", "\\": "↗",
  "~": "↘", "`": "↙", "^": "↖",
};

const CHARS = Object.keys(LEGACY);
const GLYPHS = Object.values(LEGACY);
const MARK = "🧬";
const CYCLE = "🧫";
const RAND = "🪐";
const PICTURES = [...new Set(GLYPHS.filter((glyph) => (glyph.codePointAt(0) || 0) > 127))];
const LEGACY_REVERSE: Record<string, string> = {};
for (const [char, glyph] of Object.entries(LEGACY)) LEGACY_REVERSE[glyph] = char;

let spun = 0;

function randomKey() {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  spun = (spun + 1) & 255;
  bytes[15] ^= spun;
  return bytes;
}

function shuffle(seed: Uint8Array) {
  const next = GLYPHS.slice();
  let n = 0;
  for (let i = next.length - 1; i > 0; i -= 1) {
    const mix = seed[n % seed.length] ^ seed[(n * 7 + 3) % seed.length] ^ ((n * 13) & 255);
    const j = mix % (i + 1);
    const swap = next[i];
    next[i] = next[j];
    next[j] = swap;
    n += 1;
  }
  return next;
}

function encodeKey(bytes: Uint8Array) {
  let n = 0n;
  for (const byte of bytes) n = (n << 8n) | BigInt(byte);
  const base = BigInt(GLYPHS.length);
  let out = "";
  for (let i = 0; i < 22; i += 1) {
    out += GLYPHS[Number(n % base)];
    n /= base;
  }
  return out;
}

function decodeKey(glyphs: string[]) {
  if (glyphs.length < 22) return null;
  const base = BigInt(GLYPHS.length);
  let n = 0n;
  for (let i = 21; i >= 0; i -= 1) {
    const digit = GLYPHS.indexOf(glyphs[i]);
    if (digit < 0) return null;
    n = n * base + BigInt(digit);
  }
  const bytes = new Uint8Array(16);
  for (let i = 15; i >= 0; i -= 1) {
    bytes[i] = Number(n & 255n);
    n >>= 8n;
  }
  return bytes;
}

function tables(seed: Uint8Array) {
  const order = shuffle(seed);
  const forward: Record<string, string> = {};
  const reverse: Record<string, string> = {};
  CHARS.forEach((char, index) => {
    forward[char] = order[index];
    reverse[order[index]] = char;
  });
  return { forward, reverse };
}

function roll(size: number) {
  const buf = new Uint8Array(1);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(buf);
  else buf[0] = Math.floor(Math.random() * 256);
  return buf[0] % size;
}

function cycleEncrypt(text: string, seed: Uint8Array) {
  const order = shuffle(seed);
  const at = new Map(CHARS.map((char, index) => [char, index]));
  let pad = "";
  let out = "";
  for (const char of text) {
    const base = at.get(char);
    if (base === undefined) {
      out += char;
      continue;
    }
    const pick = roll(order.length);
    pad += order[pick];
    out += order[(base + pick) % order.length];
  }
  return pad + CYCLE + out;
}

function cycleDecrypt(body: string, seed: Uint8Array, pad = "") {
  const order = shuffle(seed);
  const slot = new Map(order.map((glyph, index) => [glyph, index]));
  const rolls = Array.from(pad);
  let used = 0;
  let out = "";
  let pos = 0;
  for (const glyph of body) {
    const found = slot.get(glyph);
    if (found === undefined) {
      out += glyph;
      continue;
    }
    const turn = pad ? slot.get(rolls[used] || "") : pos;
    used += pad ? 1 : 0;
    if (turn === undefined) {
      out += glyph;
      continue;
    }
    const index = (found - turn + order.length * 8) % order.length;
    out += CHARS[index] ?? glyph;
    if (!pad) pos += 1;
  }
  return out;
}

function apply(text: string, map: Record<string, string>) {
  let out = "";
  for (const char of text) out += map[char] ?? char;
  return out;
}

function legacyDecrypt(text: string) {
  return apply(text, LEGACY_REVERSE);
}

function randomEmojiEncrypt(text: string) {
  const span = PICTURES.length;
  const room = Math.max(1, Math.floor((span * span) / CHARS.length));
  const at = new Map(CHARS.map((char, index) => [char, index]));
  let out = "";
  for (const char of text) {
    const base = at.get(char);
    if (base === undefined) {
      out += char;
      continue;
    }
    const n = roll(room) * CHARS.length + base;
    out += PICTURES[Math.floor(n / span)] + PICTURES[n % span];
  }
  return out;
}

function randomEmojiDecrypt(body: string) {
  const span = PICTURES.length;
  const glyphs = Array.from(body);
  let out = "";
  for (let i = 0; i < glyphs.length; ) {
    const high = PICTURES.indexOf(glyphs[i]);
    const low = PICTURES.indexOf(glyphs[i + 1] || "");
    if (high < 0 || low < 0) {
      out += glyphs[i];
      i += 1;
      continue;
    }
    out += CHARS[(high * span + low) % CHARS.length] || glyphs[i];
    i += 2;
  }
  return out;
}

export function emojiEncrypt(text: string) {
  return RAND + randomEmojiEncrypt(text);
}

export function emojiDecrypt(emojiText: string) {
  if (!emojiText) return null;
  if (emojiText.startsWith(RAND)) return randomEmojiDecrypt(emojiText.slice(RAND.length));
  if (emojiText.startsWith(CYCLE)) {
    const split = emojiText.split(CYCLE);
    if (split.length >= 4 && split[0] === "") {
      const key = decodeKey(Array.from(split[1]));
      if (key) return cycleDecrypt(split.slice(3).join(CYCLE), key, split[2]);
    }
    if (split.length >= 3 && split[0] === "") {
      const key = decodeKey(Array.from(split[1]));
      if (key) return cycleDecrypt(split.slice(2).join(CYCLE), key);
    }
  }
  if (emojiText.startsWith(MARK)) {
    const split = emojiText.split(MARK);
    if (split.length >= 3 && split[0] === "") {
      const key = decodeKey(Array.from(split[1]));
      if (key) return apply(split.slice(2).join(MARK), tables(key).reverse);
    }
  }
  return legacyDecrypt(emojiText);
}

export function isEmojiEncrypted(text: string) {
  if (!text) return false;
  if (text.startsWith(RAND) || text.startsWith(CYCLE) || text.startsWith(MARK)) return true;
  const sample = Array.from(text).slice(0, 20);
  let mapped = 0;
  let total = 0;
  for (const char of sample) {
    if (char.trim()) {
      total += 1;
      if (LEGACY_REVERSE[char]) mapped += 1;
    }
  }
  return total > 0 && mapped / total > 0.5;
}
