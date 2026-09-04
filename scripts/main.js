/* List Share — WEBXDC app for DeltaChat
 * Vanilla JS, no build step. Uses window.webxdc for persistence + sharing.
 *
 * Data model:
 *   state = { lists: [...] }
 *   list = {
 *     id, name, cover: {type:"emoji"|"image", value}, author, authorAddr,
 *     password,            // optional, set by creator for delete-authorization
 *     items: [
 *       { id, name, creator, description,
 *         emoji, emojiBgColor, image,
 *         links: [ { id, label, url, expiresAt } ] }
 *     ],
 *     likes: [addr, ...], createdAt, updatedAt, deletedAt
 *   }
 */
(function() {
  "use strict";

  // ---------- WEBXDC shim (dev fallback) ----------
  const webxdc = window.webxdc || {
    selfAddr: "me@local",
    selfName: "Me",
    sendUpdate: () => Promise.resolve(),
    setUpdateListener: () => { },
    sendToChat: () => Promise.resolve(),
    sendUpdateInterval: 1000,
    sendUpdateMaxSize: 128000,
  };

  // ---------- State ----------
  const STORAGE_KEY = "listshare_v1";
  const DEFAULT_PW_KEY = "listshare_default_password";
  const DEFAULT_MAX_IMAGE_KILOBYTES = 10;
  const MAX_SMALL_IMAGE_KILOBYTES = 1;
  const MAX_NAME = 60;
  const text18n = (k, v) => (window.i18n ? window.i18n.t(k, v) : k);
  const EMOJI_BG_PRESETS = [
    "#2C2C2E",
    "#ff9f0a",
    "#ffcc00",
    "#1fb87a",
    "#30d158",
    "#00c7be",
    "#5ac8fa",
    "#007aff",
    "#5856d6",
    "#af52de",
    "#ff2d55",
    "#8e8e93",
  ];
  const segmenter =
    typeof Intl !== "undefined" && Intl.Segmenter
      ? new Intl.Segmenter([], { granularity: "grapheme" })
      : null;
  function graphemeCount(s) {
    if (!s) return 0;
    if (segmenter) {
      let n = 0;
      for (const _ of segmenter.segment(s)) n++;
      return n;
    }
    return Array.from(s).length;
  }

  /* Validate that a string is a single emoji sequence (single emoji, flag, ZWJ, skin-tone). Rejects plain text. */
  function isValidEmoji(str) {
    if (!str || typeof str !== "string") return false;
    const clean = str.normalize("NFC").replace(/[\uFE0F\uFE0E]/g, "");
    if (!clean) return false;
    // Exactly one grapheme cluster (any character — emoji, letter, symbol, etc.)
    const g = segmenter ? [...segmenter.segment(clean)].map((s) => s.segment) : [...clean];
    return g.length === 1;
  }
  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  let state = { lists: [] };
  let currentSort = "newest";
  let currentItemSort = "newest";
  let detailSearchQuery = "";
  let detailSearchOpen = false;
  let detailSearchWrap = null;
  let detailSearchInput = null;
  let detailSearchBar = null;
  let feedSearchInput = null;
  let feedSearchBar = null;
  let searchQuery = "";
  let viewingListId = null;
  let createPrefill = null;
  let pendingCover = null;

  const BOOLEAN_ATTRS = new Set([
    "checked",
    "disabled",
    "selected",
    "readonly",
  ]);

  // ---------- DOM helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") node.className = v;
      else if (BOOLEAN_ATTRS.has(k)) {
        node[k] = v;
      } else if (k === "html") node.innerHTML = v;
      else if (k.startsWith("on") && typeof v === "function")
        node.addEventListener(k.slice(2), v);
      else if (k === "style" && typeof v === "object")
        Object.assign(node.style, v);
      else if (v !== undefined && v !== null) node.setAttribute(k, v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      node.appendChild(
        typeof c === "string" || typeof c === "number"
          ? document.createTextNode(String(c))
          : c,
      );
    }
    return node;
  };
  const svg = (path, size = 22) => {
    const ns = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(ns, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("width", size);
    s.setAttribute("height", size);
    s.setAttribute("fill", "none");
    s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2");
    s.setAttribute("stroke-linecap", "round");
    s.setAttribute("stroke-linejoin", "round");
    s.innerHTML = path;
    return s;
  };
  const ICONS = {
    back: '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>',
    close: '<path d="M18 6L6 18"/><path d="M6 6l12 12"/>',
    heart:
      '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
    music:
      '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    external:
      '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    trash:
      '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    image:
      '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
    share:
      '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
    save: `<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>`,
    settings:
      '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    download:
      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    upload:
      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    resend:
      '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/><line x1="1" y1="4" x2="3.51" y2="6.64"/>',
    palette:
      '<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.05 0 5.555-2.504 5.555-5.555C21.965 6.012 17.461 2 12 2z"/>',
    clock:
      '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    pin: '<path d="M8.37658 15.6162L2.71973 21.273M11.6943 6.64169L10.1334 8.20258C10.0061 8.3299 9.9424 8.39357 9.86986 8.44415C9.80548 8.48905 9.73604 8.52622 9.66297 8.55488C9.58065 8.58717 9.49236 8.60482 9.3158 8.64014L5.65133 9.37303C4.69903 9.56349 4.22288 9.65872 4.00012 9.90977C3.80605 10.1285 3.71743 10.4212 3.75758 10.7108C3.80367 11.0433 4.14703 11.3866 4.83375 12.0733L11.9195 19.1591C12.6062 19.8458 12.9496 20.1891 13.282 20.2352C13.5716 20.2754 13.8643 20.1868 14.083 19.9927C14.3341 19.7699 14.4293 19.2938 14.6198 18.3415L15.3527 14.677C15.388 14.5005 15.4056 14.4122 15.4379 14.3298C15.4666 14.2568 15.5038 14.1873 15.5487 14.123C15.5992 14.0504 15.6629 13.9868 15.7902 13.8594L17.3511 12.2985C17.4325 12.2171 17.4732 12.1764 17.518 12.1409C17.5577 12.1093 17.5998 12.0808 17.6439 12.0557C17.6935 12.0273 17.7464 12.0046 17.8522 11.9593L20.3466 10.8903C21.0743 10.5784 21.4381 10.4225 21.6034 10.1705C21.7479 9.95013 21.7996 9.68163 21.7473 9.42335C21.6874 9.12801 21.4075 8.8481 20.8477 8.28827L15.7045 3.14514C15.1447 2.58531 14.8648 2.3054 14.5695 2.24552C14.3112 2.19317 14.0427 2.24488 13.8223 2.38941C13.5703 2.55469 13.4144 2.91854 13.1025 3.64624L12.0335 6.14059C11.9882 6.24641 11.9655 6.29932 11.9372 6.34893C11.912 6.393 11.8835 6.4351 11.8519 6.47484C11.8164 6.51958 11.7757 6.56029 11.6943 6.64169Z"></path>',
  };
  const icon = (name, size) => svg(ICONS[name] || "", size);

  // ---------- Persistence ----------
  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) { }
  }
  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) state = JSON.parse(raw);
    } catch (e) { }
  }

  async function broadcast(reason, name, id) {
    const payload = JSON.stringify(state);
    let info = undefined;
    let href = "index.html";

    switch (reason) {
      case "share":
        info = text18n("info.share", { x: webxdc.selfName, y: name });
        href += `#list/${id}`;
        break;
      case "edit":
        info = text18n("info.edit", { x: webxdc.selfName, y: name });
        href += `#list/${id}`;
        break;
      case "delete":
        info = text18n("info.delete", { x: webxdc.selfName, y: name });
        break;

      // default:
      //   return text18n("info.update");
    }

    try {
      await webxdc.sendUpdate({
        payload,
        info,
        href,
        summary: state.lists.length ? `${state.lists.length} list(s)` : "",
      });
    } catch (e) {
      console.warn("sendUpdate failed", e);
    }
    saveLocal();
  }

  webxdc.setUpdateListener(function(update) {
    try {
      const incoming = JSON.parse(update.payload);
      if (incoming && Array.isArray(incoming.lists)) {
        const byId = new Map();
        for (const p of state.lists) byId.set(p.id, p);
        for (const p of incoming.lists) {
          const existing = byId.get(p.id);
          if (
            !existing ||
            (p.updatedAt || 0) >= (existing.updatedAt || 0) ||
            (p.deletedAt && !existing.deletedAt)
          ) {
            byId.set(p.id, p);
          }
        }
        state.lists = Array.from(byId.values());
        saveLocal();
        render();
      }
    } catch (e) {
      console.warn("Failed to parse update", e);
    }
  });

  // ---------- Utilities ----------
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function timeAgo(ts) {
    const s = Math.floor((Date.now() - ts) / 1000);
    if (s < 60) return text18n("time.justNow");
    if (s < 3600) return text18n("time.minutesAgo", { n: Math.floor(s / 60) });
    if (s < 86400) return text18n("time.hoursAgo", { n: Math.floor(s / 3600) });
    if (s < 604800)
      return text18n("time.daysAgo", { n: Math.floor(s / 86400) });
    return new Date(ts).toLocaleDateString(window.i18n.getLang());
  }
  // Wrap each occurrence of `query` inside `text` with a <mark> element.
  // Returns a DocumentFragment so it can be passed directly to el().
  function highlightMatch(text, query) {
    if (!query) return text;
    const frag = document.createDocumentFragment();
    const lower = text.toLowerCase();
    const q = query.toLowerCase();
    let last = 0;
    let idx = lower.indexOf(q, last);
    while (idx !== -1) {
      if (idx > last)
        frag.appendChild(document.createTextNode(text.slice(last, idx)));
      const mark = document.createElement("mark");
      mark.className = "search-highlight";
      mark.textContent = text.slice(idx, idx + q.length);
      frag.appendChild(mark);
      last = idx + q.length;
      idx = lower.indexOf(q, last);
    }
    if (last < text.length)
      frag.appendChild(document.createTextNode(text.slice(last)));
    return frag;
  }
  // Render text with #tags as clickable buttons and search highlighting.
  // Clicking a tag opens the search bar filtered to that tag.
  // onTagClick(tag) — optional callback; when absent the detail-page
  // search bar is opened with the tag as the query.
  function renderTaggedText(text, query, onTagClick) {
    if (!text) return text;
    const frag = document.createDocumentFragment();
    // Split on whitespace, preserving it
    const parts = text.split(/(\s+)/);
    const urlRe = /^(https?:\/\/|www\.)\S+$/i;
    for (const part of parts) {
      if (/^#[\w\u0600-\u06FF\u0590-\u05FF\u4e00-\u9fff]+$/u.test(part)) {
        // It's a #tag — make it a clickable button
        const isMatch = query && part.toLowerCase().includes(query);
        const tagBtn = el(
          "button",
          { class: "detail-tag" + (isMatch ? " search-highlight" : "") },
          part,
        );
        tagBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (onTagClick) {
            onTagClick(part);
          } else {
            if (!detailSearchOpen) {
              detailSearchOpen = true;
              detailSearchWrap.style.display = "";
            }
            // Set value then dispatch input event so the existing listener
            // updates detailSearchQuery and re-renders the tracklist.
            detailSearchInput.value = part;
            detailSearchInput.dispatchEvent(new Event("input"));
            detailSearchInput.focus();
          }
        });
        frag.appendChild(tagBtn);
      } else if (urlRe.test(part)) {
        // It's a URL — make it a clickable link with search highlighting
        const href = part.startsWith("www.") ? "https://" + part : part;
        const a = el("a", { class: "detail-url", href, target: "_blank", rel: "noopener noreferrer" }, highlightMatch(part, query));
        frag.appendChild(a);
      } else {
        // Regular text — apply search highlighting
        const highlighted = highlightMatch(part, query);
        frag.appendChild(
          typeof highlighted === "string"
            ? document.createTextNode(highlighted)
            : highlighted,
        );
      }
    }
    return frag;
  }
  function isValidUrl(url) {
    const pattern = new RegExp(
      "^(https?:\\/\\/)?" + // protocol
      "((([a-z\\d]([a-z\\d-]*[a-z\\d])*)\\.)+[a-z]{2,}|" + // domain name
      "((\\d{1,3}\\.){3}\\d{1,3}))" + // OR ip (v4) address
      "(\\:\\d+)?(\\/[-a-z\\d%_.~+]*)*" + // port and path
      "(\\?[;&a-z\\d%_.~+=-]*)?" + // query string
      "(\\#[-a-z\\d_]*)?$",
      "i",
    );
    return pattern.test(url);
  }
  function validUrl(url) {
    if (!/^https?:\/\//i.test(url)) {
      return "http://" + url;
    } else {
      return url;
    }
  }

  function isLinkExpired(link) {
    if (!link.expiresAt) return false;
    return Date.now() >= link.expiresAt;
  }
  function toast(msg) {
    let t = $("#toast");
    if (!t) {
      t = el("div", { id: "toast", class: "toast" });
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 2400);
  }
  function coverThumb(p, sizeClass) {
    const thumb = el("div", { class: "thumb " + (sizeClass || "") });

    if (p.cover && p.cover.type === "image" && p.cover.value) {
      thumb.appendChild(
        el("img", { src: p.cover.value, alt: p.name, loading: "lazy" }),
      );
    } else if (p.cover && p.cover.type === "emoji" && p.cover.value) {
      const emojiDiv = el("div", { class: "thumb-emoji" }, p.cover.value);

      if (p.cover.bgColor) {
        emojiDiv.style.backgroundColor = p.cover.bgColor;
      }

      thumb.appendChild(emojiDiv);
    } else {
      const letter = (p.name || "?").charAt(0).toUpperCase();
      thumb.appendChild(el("div", { class: "thumb-fallback" }, letter));
    }

    return thumb;
  }
  // ---------- Image compression ----------
  function compressImage(file, maxKilobytes = DEFAULT_MAX_IMAGE_KILOBYTES) {
    const maxBytes = maxKilobytes * 1024;
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith("image/")) {
        reject(new Error("Not an image"));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          const maxDim = 800;
          if (width > maxDim || height > maxDim) {
            const scale = maxDim / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          let quality = 0.85;
          let dataUrl = canvas.toDataURL("image/jpeg", quality);
          while (dataUrl.length * 0.75 > maxBytes && quality > 0.3) {
            quality -= 0.1;
            dataUrl = canvas.toDataURL("image/jpeg", quality);
          }
          while (dataUrl.length * 0.75 > maxBytes && canvas.width > 100) {
            canvas.width = Math.round(canvas.width * 0.8);
            canvas.height = Math.round(canvas.height * 0.8);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            dataUrl = canvas.toDataURL("image/jpeg", quality);
          }
          resolve(dataUrl);
        };
        img.onerror = () => reject(new Error("Image load failed"));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error("File read failed"));
      reader.readAsDataURL(file);
    });
  }

  // ---------- Routing ----------
  function openSettings() {
    const overlay = el("div", { class: "modal-overlay show" });
    const modal = el("div", { class: "modal" });
    modal.appendChild(el("div", { class: "modal-handle" }));
    modal.appendChild(el("h3", {}, text18n("settings.title")));

    const languageSection = el("div", { class: "settings-form-section" });
    const languageLabel = el(
      "label",
      { class: "form-label" },
      text18n("settings.language"),
    );
    const languageSelect = el("select", { class: "form-input" });
    const langs = window.i18n.available();
    const autoOpt = el(
      "option",
      { value: "auto" },
      text18n("settings.language.auto"),
    );
    languageSelect.appendChild(autoOpt);
    const stored =
      (typeof localStorage !== "undefined" &&
        localStorage.getItem("listshare_lang")) ||
      "auto";
    languageSelect.value = stored;
    for (const l of langs) {
      const opt = el("option", { value: l.code }, l.name);
      if (stored === l.code) opt.selected = true;
      languageSelect.appendChild(opt);
    }
    languageSelect.addEventListener("change", () => {
      const v = languageSelect.value;
      if (v === "auto") {
        try {
          localStorage.removeItem("listshare_lang");
        } catch (e) { }
        if (window.i18n)
          window.i18n.setLang((navigator.language || "en").split("-")[0]);
      } else {
        if (window.i18n) window.i18n.setLang(v);
      }
      location.reload();
    });
    languageSection.appendChild(languageLabel);
    languageSection.appendChild(languageSelect);
    modal.appendChild(languageSection);

    const resendSection = el("div", { class: "settings-form-section" });
    resendSection.appendChild(
      el("label", { class: "form-label" }, text18n("settings.resend")),
    );

    const resendBtn = el(
      "button",
      {
        class: "btn-secondary",
      },
      icon("resend", 18),
      text18n("settings.resend.btn"),
    );

    resendBtn.addEventListener("click", () => {
      overlay.remove();
      resendApp();
    });

    resendSection.appendChild(resendBtn);
    modal.appendChild(resendSection);

    // ---------- Data Backup / Restore ----------
    const dataSection = el("div", { class: "settings-form-section" });
    dataSection.appendChild(
      el("label", { class: "form-label" }, text18n("settings.data.title")),
    );

    const exportBtn = el(
      "button",
      {
        class: "btn-secondary",
      },
      icon("upload", 18),
      text18n("settings.data.export"),
    );
    exportBtn.addEventListener("click", () => {
      exportAllData();
      overlay.remove();
    });
    dataSection.appendChild(exportBtn);

    const importBtn = el(
      "button",
      {
        class: "btn-secondary",
      },
      icon("download", 18),
      text18n("settings.data.import"),
    );
    importBtn.addEventListener("click", () => {
      overlay.remove();
      openFullDataImportModal();
    });
    dataSection.appendChild(importBtn);

    modal.appendChild(dataSection);

    const doneBtn = el(
      "button",
      { class: "btn-secondary", onclick: () => overlay.remove() },
      text18n("settings.done"),
    );
    modal.appendChild(doneBtn);
    overlay.appendChild(modal);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.remove();
    });

    document.body.appendChild(overlay);
  }

  function showScreen(name) {
    $$(".screen").forEach((s) => s.classList.remove("active"));
    let screen = $("#" + name);
    if (screen && (name === "detail" || name === "create")) {
      screen.remove();
      screen = null;
    }
    if (!screen) {
      screen = buildScreen(name);
      $("#app").appendChild(screen);
    }
    screen.classList.add("active");
    window.scrollTo(0, 0);
    if (name === "feed") renderFeedList();
  }

  function buildScreen(name) {
    if (name === "feed") return buildFeedScreen();
    if (name === "create") return buildCreateScreen();
    if (name === "detail") return buildDetailScreen();
  }

  // ---------- Feed Screen ----------
  function buildFeedScreen() {
    const screen = el("div", { id: "feed", class: "screen active" });
    const header = el(
      "header",
      { class: "header" },
      // el("img", { class: "header-icon", src: "icon.png" }),
      el("div", { class: "header-title" }, text18n("app.title")),
    );
    const settingsBtn = el(
      "button",
      {
        class: "icon-btn",
        "aria-label": text18n("settings.title"),
        onclick: openSettings,
      },
      icon("settings", 22),
    );
    header.appendChild(settingsBtn);
    screen.appendChild(header);

    const searchWrap = el("div", { class: "search-wrap" });
    feedSearchBar = el("div", { class: "search-bar" });
    feedSearchInput = el("input", {
      type: "search",
      id: "search",
      placeholder: text18n("feed.searchPlaceholder"),
    });
    feedSearchInput.addEventListener("input", () => {
      searchQuery = feedSearchInput.value.trim().toLowerCase();
      feedSearchBar.classList.toggle("has-text", !!searchQuery);
      renderFeedList();
    });
    const clearBtn = el(
      "button",
      {
        class: "clear-btn",
        onclick: () => {
          feedSearchInput.value = "";
          searchQuery = "";
          feedSearchBar.classList.remove("has-text");
          renderFeedList();
        },
      },
      "×",
    );
    feedSearchBar.append(icon("search", 18), feedSearchInput, clearBtn);
    searchWrap.appendChild(feedSearchBar);
    screen.appendChild(searchWrap);

    const sortBar = el("div", { class: "sort-bar" });
    const sorts = [
      ["newest", text18n("sort.newest")],
      ["oldest", text18n("sort.oldest")],
      ["items", text18n("sort.items")],
      ["likes", text18n("sort.likes")],
    ];
    for (const [key, label] of sorts) {
      const chip = el(
        "button",
        { class: "sort-chip" + (currentSort === key ? " active" : "") },
        label,
      );
      chip.addEventListener("click", () => {
        currentSort = key;
        $$(".sort-chip", sortBar).forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        renderFeedList();
      });
      sortBar.appendChild(chip);
    }
    screen.appendChild(sortBar);

    const pullInd = el(
      "div",
      { class: "pull-indicator" },
      el("div", { class: "spinner" }),
      "Refreshing…",
    );
    const feed = el("div", { class: "feed" });
    screen.append(pullInd, feed);

    const fab = el(
      "button",
      {
        class: "fab",
        onclick: () => {
          createPrefill = null;
          showScreen("create");
        },
      },
      icon("plus", 20),
      text18n("feed.fab"),
    );
    screen.appendChild(fab);

    let touchStartY = 0,
      pulling = false;
    screen.addEventListener(
      "touchstart",
      (e) => {
        if (window.scrollY <= 0) {
          touchStartY = e.touches[0].clientY;
          pulling = true;
        }
      },
      { passive: true },
    );
    screen.addEventListener(
      "touchmove",
      (e) => {
        if (!pulling) return;
        if (e.touches[0].clientY - touchStartY > 60)
          pullInd.classList.add("show");
      },
      { passive: true },
    );
    screen.addEventListener("touchend", () => {
      if (pullInd.classList.contains("show"))
        setTimeout(() => {
          pullInd.classList.remove("show");
          render();
        }, 600);
      pulling = false;
    });

    return screen;
  }

  function getSortedLists() {
    let list = state.lists.filter((p) => !p.deletedAt).slice();
    if (searchQuery) {
      const q = searchQuery;
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.items || []).some(
            (t) =>
              (t.name || "").toLowerCase().includes(q) ||
              (t.creator || "").toLowerCase().includes(q),
          ),
      );
    }
    if (currentSort === "newest")
      list.sort((a, b) => b.createdAt - a.createdAt);
    else if (currentSort === "oldest")
      list.sort((a, b) => a.createdAt - b.createdAt);
    else if (currentSort === "items")
      list.sort((a, b) => (b.items || []).length - (a.items || []).length);
    else if (currentSort === "likes")
      list.sort((a, b) => (b.likes || []).length - (a.likes || []).length);
    return list;
  }

  function renderFeedList() {
    const screen = $("#feed");
    if (!screen) return;
    const feed = $(".feed", screen);
    if (!feed) return;
    feed.innerHTML = "";
    const list = getSortedLists();

    if (list.length === 0) {
      if (state.lists.filter((p) => !p.deletedAt).length === 0) {
        feed.appendChild(
          el(
            "div",
            { class: "state" },
            el("div", { class: "state-icon" }, icon("music", 36)),
            el("h3", {}, text18n("feed.empty.title")),
            el("p", {}, text18n("feed.empty.body")),
          ),
        );
      } else {
        feed.appendChild(
          el(
            "div",
            { class: "state" },
            el("div", { class: "state-icon" }, icon("search", 36)),
            el("h3", {}, text18n("feed.noresults.title")),
            el("p", {}, text18n("feed.noresults.body")),
          ),
        );
      }
      return;
    }
    for (const p of list) feed.appendChild(buildListCard(p));
  }

  function buildListCard(p) {
    const card = el("div", { class: "card" });
    card.addEventListener("click", () => {
      viewingListId = p.id;
      showScreen("detail");
    });

    const thumb = coverThumb(p, "thumb-md");
    card.appendChild(thumb);

    const content = el("div", { class: "card-content" });
    content.appendChild(
      el(
        "div",
        { class: "card-title" },
        renderTaggedText(p.name, "", (tag) => {
          searchQuery = tag.toLowerCase();
          if (feedSearchInput) {
            feedSearchInput.value = tag;
            feedSearchBar.classList.add("has-text");
          }
          renderFeedList();
          // Scroll to top so results are visible
          window.scrollTo(0, 0);
        }),
      ),
    );
    content.appendChild(
      el(
        "div",
        { class: "card-meta" },
        el("span", { class: "author" }, p.author || text18n("card.unknown")),
        el("span", { class: "dot" }),
        el("span", {}, text18n("card.items", { n: (p.items || []).length })),
      ),
    );

    const liked = p.likes && p.likes.includes(webxdc.selfAddr);
    const footer = el(
      "div",
      { class: "card-footer" },
      el(
        "span",
        { class: "card-like-badge" + (liked ? " liked" : "") },
        icon("heart", 14),
        el("span", {}, String((p.likes || []).length)),
      ),
      el("span", { class: "card-time" }, timeAgo(p.createdAt)),
    );

    content.appendChild(footer);
    card.appendChild(content);
    return card;
  }

  function toggleLike(id) {
    const p = state.lists.find((x) => x.id === id);
    if (!p) return;
    if (!p.likes) p.likes = [];
    const me = webxdc.selfAddr;
    const idx = p.likes.indexOf(me);
    if (idx >= 0) p.likes.splice(idx, 1);
    else p.likes.push(me);
    p.updatedAt = Date.now();
    broadcast("like", p.name, p.id);
    render();
  }

  // ---------- Emoji Input Component (reusable) ----------
  function buildEmojiPicker(selectedEmoji, onSelect) {
    const wrap = el("div", { class: "emoji-picker" });

    // ---- Custom emoji input ----
    const customRow = el("div", { class: "emoji-custom-row" });
    const customInput = el("input", {
      type: "text",
      class: "emoji-custom-input",
      placeholder: text18n("form.cover.customEmojiPlaceholder"),
      maxlength: 16,
      autocomplete: "off",
    });
    if (selectedEmoji) customInput.value = selectedEmoji;
    const customHint = el("span", { class: "emoji-custom-hint" });
    if (selectedEmoji) {
      customInput.classList.add("valid");
    }

    function updateCustomPreview() {
      const v = customInput.value.trim();
      if (!v) {
        customHint.textContent = "";
        customInput.classList.remove("valid", "invalid");
        return;
      }
      if (isValidEmoji(v)) {
        customHint.textContent = "";
        customInput.classList.remove("invalid");
        customInput.classList.add("valid");
        onSelect(v);
      } else {
        customHint.textContent = text18n("form.cover.customEmojiInvalid");
        customInput.classList.remove("valid");
        customInput.classList.add("invalid");
      }
    }
    customInput.addEventListener("input", updateCustomPreview);
    customRow.append(customInput, customHint);

    wrap.append(customRow);
    return wrap;
  }

  // ---------- Create / Edit Screen ----------
  function buildCreateScreen() {
    const editing = createPrefill;
    createPrefill = null;
    pendingCover = editing
      ? editing.cover
        ? { ...editing.cover }
        : null
      : null;

    let items = editing
      ? (editing.items || []).map((t) => ({
        ...t,
        links: (t.links || []).map((l) => ({ ...l })),
      }))
      : [makeEmptyItem()];

    function makeEmptyItem() {
      return {
        id: uid(),
        name: "",
        creator: "",
        description: "",
        emoji: "",
        emojiBgColor: "",
        image: "",
        pinned: false,
        links: [],
      };
    }

    const screen = el("div", { id: "create", class: "screen" });
    const headerEl = el("header", { class: "header" });
    headerEl.appendChild(
      el(
        "button",
        { class: "icon-btn back-btn", onclick: () => showScreen(editing ? "detail" : "feed") },
        icon("back"),
      ),
    );
    headerEl.appendChild(
      el(
        "div",
        { class: "header-title" },
        editing ? text18n("edit.title") : text18n("create.title"),
      ),
    );
    // Import button
    headerEl.appendChild(
      el(
        "button",
        {
          class: "icon-btn",
          onclick: () =>
            openImportModal(items, refreshItems, (fullData) => {
              if (fullData.name) {
                const nameInput = $("#listName");
                const descInput = $("#listDesc");

                if (nameInput) nameInput.value = fullData.name || "";
                if (descInput) descInput.value = fullData.description || "";

                if (fullData.cover) {
                  pendingCover = { ...fullData.cover };
                  updateCoverPreview();
                }

                updatePreview();
              }
            }),
        },
        icon("download", 22),
      ),
    );
    screen.appendChild(headerEl);

    // Scrollable area so long lists render lazily inside a bounded container
    const scrollArea = el("div", { class: "create-scroll" });
    const form = el("div", { class: "form" });
    scrollArea.appendChild(form);

    // ---- Cover section ----
    const coverSection = el("div", { class: "form-section" });
    coverSection.appendChild(
      el("label", { class: "form-label" }, text18n("form.cover")),
    );
    const coverPreview = el("div", { class: "cover-preview drop-target" });
    coverSection.appendChild(coverPreview);

    const emojiWrap = buildEmojiPicker(
      editing && editing.cover && editing.cover.type === "emoji"
        ? editing.cover.value
        : null,
      (e) => {
        if (!pendingCover || pendingCover.type !== "emoji") {
          pendingCover = { type: "emoji", value: e };
        } else {
          pendingCover.value = e; // ← only update emoji, keep bgColor
        }
        // Ensure a default color if none exists
        if (!pendingCover.bgColor) {
          pendingCover.bgColor = EMOJI_BG_PRESETS[0];
        }
        updateCoverPreview();
        updatePreview();
        renderCoverSwatches();
      },
    );
    coverSection.appendChild(emojiWrap);

    // Background Color Picker for Cover
    const coverColorRow = el("div", {
      class: "cover-color-row",
      style: { display: "none", marginTop: "12px" },
    });
    coverColorRow.appendChild(
      el("div", { class: "form-label-inline" }, text18n("form.emojiBgColor")),
    );

    const coverSwatchRow = el("div", { class: "swatch-row" });

    function renderCoverSwatches() {
      coverSwatchRow.innerHTML = "";
      EMOJI_BG_PRESETS.forEach((color) => {
        const sw = el("button", {
          class:
            "color-swatch" +
            (pendingCover && pendingCover.bgColor === color ? " selected" : ""),
          style: { background: color },
        });
        sw.addEventListener("click", () => {
          if (!pendingCover) pendingCover = { type: "emoji", value: "📋" };
          pendingCover.bgColor = color;
          updateCoverPreview();
          renderCoverSwatches();
          updatePreview();
        });
        coverSwatchRow.appendChild(sw);
      });
      const coverCustomWrap = createCustomColorPicker(
        pendingCover && pendingCover.bgColor,
        (newColor) => {
          if (!pendingCover) pendingCover = { type: "emoji", value: "📋" };
          pendingCover.bgColor = newColor;
          updateCoverPreview();
          updatePreview();
        },
      );
      coverSwatchRow.appendChild(coverCustomWrap);
      coverColorRow.appendChild(coverSwatchRow);
    }
    renderCoverSwatches();
    coverSection.appendChild(coverColorRow);

    const fileInput = el("input", {
      type: "file",
      id: "coverFile",
      accept: "image/*",
      style: { display: "none" },
    });
    const fileBtn = el(
      "button",
      { class: "file-btn", type: "button" },
      icon("image", 18),
      editing && editing.cover && editing.cover.type === "image"
        ? text18n("form.cover.change")
        : text18n("form.cover.upload"),
    );
    fileBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        fileBtn.textContent = text18n("form.cover.compressing");
        // Cover Upload Button
        const compressed = await compressImage(file);
        pendingCover = { type: "image", value: compressed };
        updateCoverPreview();
        fileBtn.textContent = text18n("form.cover.ready");
      } catch (err) {
        toast(text18n("toast.imageError"));
        fileBtn.textContent = text18n("form.cover.upload");
      }
    });

    // Drag & Drop directly on cover preview
    setupDropZone(coverPreview, (compressed) => {
      pendingCover = { type: "image", value: compressed };
      updateCoverPreview();
      updatePreview();
      fileBtn.textContent = text18n("form.cover.ready");
    });

    // Simple upload button
    const imageControls = el(
      "div",
      { style: "margin-top: 12px;" },
      fileBtn,
      fileInput,
    );
    coverSection.appendChild(imageControls);
    form.appendChild(coverSection);

    function updateCoverPreview() {
      coverPreview.innerHTML = "";
      coverPreview.style.backgroundColor = ""; // reset

      if (!pendingCover) {
        coverPreview.appendChild(
          el(
            "span",
            { class: "placeholder" },
            text18n("form.cover.placeholder"),
          ),
        );
        coverPreview.appendChild(
          el(
            "span",
            { class: "placeholder2" },
            text18n("form.cover.placeholder2"),
          ),
        );
        if (coverColorRow) coverColorRow.style.display = "none";
        return;
      }

      if (pendingCover.type === "image") {
        coverPreview.appendChild(
          el("img", { src: pendingCover.value, alt: "cover" }),
        );
        if (coverColorRow) coverColorRow.style.display = "none";
      } else {
        // Emoji cover
        const emojiContainer = el("div", { class: "emoji-cover-container" });

        if (pendingCover.bgColor) {
          emojiContainer.style.backgroundColor = pendingCover.bgColor;
        }

        const emojiDiv = el(
          "div",
          { class: "emoji-large" },
          pendingCover.value,
        );
        emojiContainer.appendChild(emojiDiv);

        coverPreview.appendChild(emojiContainer);

        if (coverColorRow) coverColorRow.style.display = "block";
      }
    }
    updateCoverPreview();

    // ---- List detail section ----
    const listDetailSection = el("div", { class: "form-section" });
    listDetailSection.appendChild(
      el(
        "label",
        { class: "form-label" },
        text18n("form.name"),
        " ",
        el("span", { class: "req" }, text18n("form.required")),
      ),
    );

    // ---- Name ----
    const nameInput = el("input", {
      class: "form-input",
      id: "listName",
      type: "text",
      maxlength: String(MAX_NAME * 4),
      placeholder: text18n("form.name.placeholder"),
      value: editing ? editing.name : "",
    });
    const nameCount = el(
      "div",
      { class: "char-count" },
      (editing ? graphemeCount(editing.name) : 0) + " / " + MAX_NAME,
    );
    nameInput.addEventListener("input", () => {
      const n = graphemeCount(nameInput.value);
      nameCount.textContent = `${n} / ${MAX_NAME}`;
      nameCount.classList.toggle("over", n >= MAX_NAME);
      updatePreview();
    });
    listDetailSection.append(nameInput, nameCount);

    // ---- Description ----
    listDetailSection.appendChild(
      el("label", { class: "form-label" }, text18n("form.description")),
    );
    const descInput = el(
      "textarea",
      {
        class: "form-input",
        id: "listDesc",
        type: "text",
        maxlength: String(MAX_NAME * 4),
        placeholder: text18n("form.description.placeholder"),
        value: editing ? editing.description : "",
      },
      editing ? editing.description : "",
    );
    listDetailSection.append(descInput);
    form.appendChild(listDetailSection);

    // ---- Password ----
    const pwSection = el("div", { class: "form-section" });
    pwSection.appendChild(
      el("label", { class: "form-label" }, text18n("form.password")),
    );
    let defaultPw = "";
    try {
      defaultPw = localStorage.getItem(DEFAULT_PW_KEY) || "";
    } catch (e) { }
    const pwInput = el("input", {
      class: "form-input",
      id: "setPassword",
      type: "text",
      placeholder: text18n("form.password.placeholder"),
      value: editing ? editing.password || "" : defaultPw,
    });
    pwSection.appendChild(pwInput);
    pwSection.appendChild(
      el("div", { class: "form-hint" }, text18n("form.password.hint")),
    );
    const saveDefaultCheck = el(
      "label",
      { class: "checkbox-row" },
      el("input", {
        type: "checkbox",
        id: "saveDefaultPw",
        checked: !editing && !!defaultPw,
      }),
      el("span", {}, text18n("form.password.saveDefault")),
    );
    pwSection.appendChild(saveDefaultCheck);
    form.appendChild(pwSection);

    // ---- Items ----
    const itemsSection = el("div", { class: "form-section" });
    itemsSection.appendChild(
      el(
        "label",
        { class: "form-label" },
        text18n("form.items"),
        " ",
        el("span", { class: "req" }, text18n("form.required")),
      ),
    );
    const itemsContainer = el("div", { class: "tracks-container" });
    itemsSection.appendChild(itemsContainer);
    const addItemBtn = el(
      "button",
      { class: "add-track-btn", type: "button" },
      icon("plus", 18),
      text18n("form.addItem"),
    );
    addItemBtn.addEventListener("click", () => {
      items.push(makeEmptyItem());
      renderItems();
      updatePreview();
    });
    itemsSection.appendChild(addItemBtn);
    form.appendChild(itemsSection);

    function refreshItems(newItems) {
      items = newItems;
      renderItems();
      updatePreview();
    }

    let itemMountObs = null;
    let itemUnmountObs = null;

    function renderItems() {
      itemsContainer.innerHTML = "";
      if (itemMountObs) itemMountObs.disconnect();
      if (itemUnmountObs) itemUnmountObs.disconnect();

      const PLACEHOLDER_H = 120;
      const TRACK_MB = 10; // .track-item margin-bottom

      // Current DOM node per item index (placeholder or built editor)
      const nodes = items.map((_t, i) => {
        const ph = el("div", {
          class: "track-item-placeholder",
          "data-idx": String(i),
          style: { height: PLACEHOLDER_H + "px" },
        });
        itemsContainer.appendChild(ph);
        return ph;
      });

      function makePlaceholder(idx, height) {
        return el("div", {
          class: "track-item-placeholder",
          "data-idx": String(idx),
          style: {
            height: (height > 0 ? height : PLACEHOLDER_H) + "px",
            marginBottom: TRACK_MB + "px",
          },
        });
      }

      function mount(idx) {
        const ph = nodes[idx];
        const t = items[idx];
        if (!ph || ph.dataset.built || !t) return;
        const prevH = ph.offsetHeight;
        // Capture position before replaceWith detaches the placeholder
        const phBottom = ph.getBoundingClientRect().bottom;
        const editor = buildItemEditor(
          t, idx, items, renderItems, updatePreview,
        );
        editor.dataset.built = "1";
        ph.replaceWith(editor);
        nodes[idx] = editor;
        // Only compensate when the item was above the visible area (scrolling
        // up). Items below the viewport shifting down is natural when scrolling
        // down and should not be compensated.
        const viewTop = scrollArea.getBoundingClientRect().top;
        if (phBottom < viewTop)
          scrollArea.scrollTop += editor.offsetHeight - prevH;
      }

      function unmount(idx, observedNode) {
        const node = nodes[idx];
        if (!node || !node.dataset.built || node !== observedNode) return;
        const ph = makePlaceholder(idx, node.offsetHeight);
        node.replaceWith(ph);
        nodes[idx] = ph;
      }

      // Two observers with a dead zone between them prevent flicker.
      // Mount zone  = viewport ± 100 px
      // Unmount zone = viewport ± 300 px
      itemMountObs = new IntersectionObserver(
        (entries) => {
          for (const e of entries)
            if (e.isIntersecting)
              mount(parseInt(e.target.dataset.idx, 10));
        },
        { root: scrollArea, rootMargin: "100px 0px" },
      );

      itemUnmountObs = new IntersectionObserver(
        (entries) => {
          for (const e of entries)
            if (!e.isIntersecting)
              unmount(parseInt(e.target.dataset.idx, 10), e.target);
        },
        { root: scrollArea, rootMargin: "300px 0px" },
      );

      nodes.forEach((n) => {
        itemMountObs.observe(n);
        itemUnmountObs.observe(n);
      });
    }
    renderItems();

    // ---- Live preview ----
    const previewSection = el("div", { class: "form-section" });
    previewSection.appendChild(
      el("label", { class: "form-label" }, text18n("form.preview")),
    );
    const previewCard = el("div", { class: "preview-card" });
    const previewThumb = el("div", { class: "preview-thumb" });
    const previewBody = el("div", { class: "preview-body" });
    previewCard.append(previewThumb, previewBody);
    previewSection.appendChild(previewCard);
    form.appendChild(previewSection);

    function updatePreview() {
      previewThumb.innerHTML = "";

      if (pendingCover) {
        if (pendingCover.type === "image") {
          previewThumb.appendChild(
            el("img", { src: pendingCover.value, alt: "cover" }),
          );
        } else {
          // Emoji cover with background color
          const emojiContainer = el("div", { class: "thumb-emoji" });
          if (pendingCover.bgColor) {
            previewThumb.style.backgroundColor = pendingCover.bgColor;
          }
          emojiContainer.textContent = pendingCover.value;
          previewThumb.appendChild(emojiContainer);
        }
      } else {
        previewThumb.appendChild(el("div", { class: "thumb-fallback" }, "📋"));
      }

      // Rest of the function stays the same
      previewBody.innerHTML = "";
      const name = nameInput.value.trim() || text18n("item.unNamed");
      previewBody.appendChild(el("div", { class: "preview-title" }, name));

      const validItems = items.filter((t) => t.name || t.creator);
      previewBody.appendChild(
        el(
          "div",
          { class: "preview-meta" },
          el("span", { class: "auther" }, webxdc.selfName),
          el("span", { class: "dot" }),
          el(
            "span",
            {},
            text18n("form.preview.items", { n: validItems.length }),
          ),
        ),
      );
    }
    updatePreview();

    // ---------- Scroll down button ----------
    const scrollToBottomBtn = el(
      "button",
      {
        class: "fab-scroll-btn",
        onclick: () => {
          scrollArea.scrollTo({
            top: scrollArea.scrollHeight,
          });
        },
      },
      "↓",
    );

    // ---------- Scroll up button ----------
    const scrollToTopBtn = el(
      "button",
      {
        class: "fab-scroll-btn fab-scroll-up",
        onclick: () => {
          scrollArea.scrollTo({
            top: 0,
          });
        },
      },
      "↑",
    );

    scrollArea.appendChild(scrollToBottomBtn);
    scrollArea.appendChild(scrollToTopBtn);

    // ---- Share / Save ----
    const shareBtn = el(
      "button",
      { class: "btn-primary" },
      editing ? icon("save", 20) : icon("share", 20),
      editing ? text18n("btn.save") : text18n("btn.share"),
    );
    shareBtn.addEventListener("click", () => {
      const name = nameInput.value.trim();
      if (!name) {
        toast(text18n("toast.nameRequired"));
        nameInput.focus();
        return;
      }
      if (graphemeCount(name) > MAX_NAME) {
        toast(text18n("toast.nameTooLong"));
        return;
      }
      const description = descInput.value.trim();

      const pw = pwInput.value.trim();
      // Save default password if checkbox is checked
      const saveDefault = $("#saveDefaultPw");
      if (saveDefault && saveDefault.checked) {
        try {
          if (pw) localStorage.setItem(DEFAULT_PW_KEY, pw);
          else localStorage.removeItem(DEFAULT_PW_KEY);
        } catch (e) { }
      }

      const cleanItems = items
        .map((t) => ({
          id: t.id || uid(),
          name: t.name.trim(),
          creator: t.creator.trim(),
          description: t.description.trim(),
          emoji: t.emoji || "",
          emojiBgColor: t.emojiBgColor || "",
          image: t.image || "",
          pinned: !!t.pinned,
          links: (t.links || [])
            .map((l) => ({
              id: l.id || uid(),
              label: (l.label || "").trim(),
              url: (l.url ? validUrl(l.url) : "").trim(),
              expiresAt: l.expiresAt || null,
            }))
            .filter((l) => l.url),
        }))
        .filter(
          (t) =>
            t.name || t.creator || t.description || t.links.length || t.image,
        );

      // A link with a label but an empty URL would be silently dropped by the
      // filter above — flag it so the user can fill in the URL.
      for (let i = 0; i < items.length; i++) {
        const t = items[i];
        for (const l of t.links || []) {
          if ((l.label || "").trim() && !(l.url || "").trim()) {
            toast(text18n("toast.linkNeedsUrl", { n: i + 1 }));
            return;
          }
        }
      }

      if (cleanItems.length === 0) {
        toast(text18n("toast.noItems"));
        return;
      }
      for (let i = 0; i < cleanItems.length; i++) {
        const t = cleanItems[i];
        if (!t.name) {
          toast(text18n("toast.itemNeedsName", { n: i + 1 }));
          return;
        }
        if (!t.description && t.links.length === 0 && !t.image) {
          toast(text18n("toast.itemNeedsLinkOrDesc", { n: i + 1 }));
          return;
        }
        for (const l of t.links) {
          if (!isValidUrl(l.url)) {
            toast(text18n("toast.invalidLink", { n: i + 1 }));
            return;
          }
        }
      }

      if (editing) {
        editing.name = name;
        editing.description = description;
        editing.cover = pendingCover || { type: "emoji", value: "📋" };
        if (editing.cover.type === "emoji" && !editing.cover.bgColor) {
          editing.cover.bgColor = EMOJI_BG_PRESETS[0];
        }
        editing.items = cleanItems;
        editing.author = webxdc.selfName;
        editing.authorAddr = webxdc.selfAddr;
        editing.password = pw;
        editing.updatedAt = Date.now();
        broadcast("edit", editing.name, editing.id);
        toast(text18n("toast.updated"));
        viewingListId = editing.id;
      } else {
        const list = {
          id: uid(),
          name,
          description,
          cover: pendingCover || {
            type: "emoji",
            value: "📋",
            bgColor: EMOJI_BG_PRESETS[0],
          },
          author: webxdc.selfName,
          authorAddr: webxdc.selfAddr,
          password: pw,
          items: cleanItems,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          likes: [],
        };
        state.lists.push(list);
        broadcast("share", list.name, list.id);
        toast(text18n("toast.shared"));
        viewingListId = list.id;
      }
      showScreen("detail");
    });
    form.appendChild(shareBtn);
    screen.appendChild(scrollArea);
    return screen;
  }

  function setupDropZone(zone, onImage, maxImageSize) {
    if (!zone) return;

    const prevent = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };

    zone.addEventListener("dragenter", (e) => {
      prevent(e);
      zone.classList.add("dragover");
    });

    zone.addEventListener("dragover", prevent);

    zone.addEventListener("dragleave", (e) => {
      prevent(e);
      zone.classList.remove("dragover");
    });

    zone.addEventListener("drop", (e) => {
      prevent(e);
      zone.classList.remove("dragover");

      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith("image/")) {
        // image compressor in setupDropZone for all zones
        compressImage(file, maxImageSize)
          .then((compressed) => {
            onImage(compressed);
          })
          .catch(() => toast(text18n("toast.imageError")));
      } else {
        toast(text18n("toast.wrongImageFile"));
      }
    });
  }

  // ---------- Item Editor (within Create form) ----------
  function buildItemEditor(t, i, items, renderItems, updatePreview) {
    const item = el("div", { class: "track-item" });

    // Header
    const pinBtn = el(
      "button",
      {
        class: "track-pin" + (t.pinned ? " pinned" : ""),
        type: "button",
      },
      icon("pin", 16),
    );
    pinBtn.addEventListener("click", () => {
      t.pinned = !t.pinned;
      pinBtn.classList.toggle("pinned", t.pinned);
    });
    const head = el(
      "div",
      { class: "track-head" },
      el(
        "div",
        { class: "track-num" },
        text18n("form.item") + " " + String(i + 1),
      ),
      el(
        "div",
        { class: "track-head-actions" },
        items.length > 1 ? pinBtn : null,
        items.length > 1
          ? el(
            "button",
            {
              class: "track-remove",
              onclick: () => {
                items.splice(i, 1);
                renderItems();
                updatePreview();
              },
            },
            icon("trash", 16),
          )
          : null,
      ),
    );
    item.appendChild(head);

    // ==================== Visual Preview ====================
    const visualContainer = el("div", { class: "item-visual-container" });

    const previewWrapper = el("div", {
      class: "item-visual-preview drop-target",
    });

    const emojiLayer = el(
      "div",
      { class: "item-emoji-layer" },
      t.emoji || "📋",
    );
    if (t.emojiBgColor) emojiLayer.style.backgroundColor = t.emojiBgColor;

    const imageLayer = el("img", {
      class: "item-image-layer",
      src: t.image || "",
    });

    previewWrapper.append(emojiLayer, imageLayer);
    visualContainer.appendChild(previewWrapper);

    item.appendChild(visualContainer);

    // Handler
    const handleNewImage = (compressed) => {
      t.image = compressed;
      t.emoji = "";
      t.emojiBgColor = "";

      imageLayer.src = compressed;
      imageLayer.style.display = "block";
      emojiLayer.style.display = "none";

      updatePreview();
    };

    // Drag & Drop
    setupDropZone(
      previewWrapper,
      (compressed) => {
        t.image = compressed;
        imageLayer.src = compressed;
        imageLayer.style.display = "block";
        updatePreview();
      },
      MAX_SMALL_IMAGE_KILOBYTES,
    );

    // ==================== Controls ====================
    const controls = el("div", { class: "item-visual-controls" });

    const imageBtn = el(
      "button",
      { class: "mini-btn", type: "button" },
      icon("image", 16),
      t.image ? text18n("item.image.change") : text18n("item.image.upload"),
    );

    // Image Button
    const imgFileInput = el("input", {
      type: "file",
      accept: "image/*",
      style: { display: "none" },
    });
    imageBtn.addEventListener("click", () => imgFileInput.click());
    imgFileInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (file) {
        try {
          const compressed = await compressImage(
            file,
            MAX_SMALL_IMAGE_KILOBYTES,
          );
          handleNewImage(compressed);
        } catch {
          toast(text18n("toast.imageError"));
        }
      }
    });
    item.appendChild(imgFileInput);

    // Initial State
    if (t.image) {
      imageLayer.style.display = "block";
      emojiLayer.style.display = "none";
    } else {
      imageLayer.style.display = "none";
      emojiLayer.style.display = "block";
    }

    const colorRow = el("div", {
      class: "item-color-row",
      style: { display: t.emoji ? "flex" : "none", marginTop: "8px" },
    });

    const swatchRow = el("div", { class: "swatch-row" });
    EMOJI_BG_PRESETS.forEach((color) => {
      const sw = el("button", {
        class: "color-swatch" + (t.emojiBgColor === color ? " selected" : ""),
        style: { background: color },
      });
      sw.onclick = () => {
        t.emojiBgColor = color;
        emojiLayer.style.backgroundColor = color;
        $$(".color-swatch", swatchRow).forEach((s) =>
          s.classList.remove("selected"),
        );
        sw.classList.add("selected");
        updatePreview();
      };
      swatchRow.appendChild(sw);
    });

    const customColor = createCustomColorPicker(t.emojiBgColor, (newColor) => {
      t.emojiBgColor = newColor;
      emojiLayer.style.backgroundColor = newColor;
      updatePreview();
    });
    swatchRow.appendChild(customColor);
    colorRow.appendChild(swatchRow);

    controls.append(imageBtn, colorRow);
    visualContainer.appendChild(controls);

    // Emoji Input (always visible)
    const picker = buildEmojiPicker(t.emoji, (e) => {
      t.emoji = e;
      t.image = "";
      t.emojiBgColor = t.emojiBgColor || EMOJI_BG_PRESETS[0];

      emojiLayer.textContent = e;
      emojiLayer.style.backgroundColor = t.emojiBgColor;
      emojiLayer.style.display = "block";
      imageLayer.style.display = "none";

      colorRow.style.display = "flex";
      updatePreview();
    });

    item.appendChild(picker);

    // Name
    item.appendChild(
      el(
        "div",
        { class: "track-field" },
        el("input", {
          class: "form-input",
          type: "text",
          placeholder: text18n("item.name"),
          value: t.name,
          oninput: (e) => {
            t.name = e.target.value;
            updatePreview();
          },
        }),
      ),
    );

    // Creator
    item.appendChild(
      el(
        "div",
        { class: "track-field" },
        el("input", {
          class: "form-input",
          type: "text",
          placeholder: text18n("item.creator"),
          value: t.creator,
          oninput: (e) => {
            t.creator = e.target.value;
            updatePreview();
          },
        }),
      ),
    );

    // Description
    item.appendChild(
      el(
        "div",
        { class: "track-field" },
        el(
          "textarea",
          {
            class: "form-input",
            placeholder: text18n("form.description"),
            value: t.description,
            oninput: (e) => {
              t.description = e.target.value;
              updatePreview();
            },
          },
          t.description,
        ),
      ),
    );

    // Links Section
    const linksSection = el("div", { class: "item-links-section" });
    linksSection.appendChild(
      el("div", { class: "form-label-inline" }, text18n("item.links")),
    );
    const linksContainer = el("div", { class: "links-container" });
    linksSection.appendChild(linksContainer);

    function renderLinks() {
      linksContainer.innerHTML = "";
      t.links.forEach((l, li) => {
        const linkRow = el("div", { class: "link-row" });
        // Label
        linkRow.appendChild(
          el("input", {
            class: "form-input link-label-input",
            type: "text",
            placeholder: text18n("item.link.label"),
            value: l.label || "",
            oninput: (e) => {
              l.label = e.target.value;
              updatePreview();
            },
          }),
        );
        // URL
        linkRow.appendChild(
          el("input", {
            class: "form-input link-url-input",
            type: "url",
            placeholder: text18n("item.link.url"),
            value: l.url || "",
            oninput: (e) => {
              l.url = e.target.value;
              updatePreview();
            },
          }),
        );

        // Temp Link
        const tempWrap = el(
          "label",
          { class: "temp-link-wrap" },
          el("input", {
            type: "checkbox",
            checked: !!l.expiresAt,
            onchange: (e) => {
              l.expiresAt = e.target.checked
                ? Date.now() + 24 * 3600 * 1000
                : null;
              renderLinks();
              updatePreview();
            },
          }),
          el("span", {}, icon("clock", 14), text18n("item.link.temp")),
        );
        linkRow.appendChild(tempWrap);

        if (l.expiresAt) {
          const dt = new Date(l.expiresAt);
          const localISO = new Date(
            dt.getTime() - dt.getTimezoneOffset() * 60000,
          )
            .toISOString()
            .slice(0, 16);
          linkRow.appendChild(
            el("input", {
              class: "form-input link-deadline-input",
              type: "datetime-local",
              value: localISO,
              onchange: (e) => {
                if (e.target.value)
                  l.expiresAt = new Date(e.target.value).getTime();
                updatePreview();
              },
            }),
          );
        }

        linkRow.appendChild(
          el(
            "button",
            {
              class: "link-remove-btn",
              onclick: () => {
                t.links.splice(li, 1);
                renderLinks();
                updatePreview();
              },
            },
            icon("close", 14),
          ),
        );
        linksContainer.appendChild(linkRow);
      });
    }
    renderLinks();

    const addLinkBtn = el(
      "button",
      { class: "add-link-btn", type: "button" },
      icon("plus", 14),
      text18n("item.link.add"),
    );
    addLinkBtn.addEventListener("click", () => {
      t.links.push({ id: uid(), label: "", url: "", expiresAt: null });
      renderLinks();
      updatePreview();
    });
    linksSection.appendChild(addLinkBtn);
    item.appendChild(linksSection);

    return item;
  }

  // ---------- Telegram Import ----------
  const MEDIA_EMOJI_MAP = {
    photo: "📸",
    video_file: "🎬",
    voice_message: "🎙️",
    audio_file: "📋",
    sticker: "🎨",
    animation: "✨",
    video_message: "🎥",
    document: "📎",
    round_video: "🎬",
    contact: "👤",
  };

  function flattenTelegramText(textField) {
    if (typeof textField === "string") return textField;
    if (!Array.isArray(textField)) return "";
    return textField
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && part.text) return part.text;
        return "";
      })
      .join("");
  }

  function flattenTelegramTextWithLinks(textField) {
    if (!Array.isArray(textField)) return flattenTelegramText(textField);
    return textField
      .map((part) => {
        if (typeof part === "string") return escapeHtml(part);
        if (part && part.href) {
          const label = escapeHtml(part.text || part.href);
          const href = escapeHtml(part.href);
          return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
        }
        if (part && part.text) return escapeHtml(part.text);
        return "";
      })
      .join("");
  }

  function parseTelegramExport(data, maxMessages) {
    if (!data || !Array.isArray(data.messages)) return { name: "", description: "", items: [] };

    const allMessages = data.messages.filter((m) => m.type === "message");

    // Build a map of message id -> text for reply lookups (from all messages)
    const textById = new Map();
    for (const m of allMessages) {
      textById.set(m.id, flattenTelegramText(m.text));
    }

    let messages = allMessages;
    if (maxMessages > 0 && messages.length > maxMessages) {
      messages = messages.slice(-maxMessages);
    }

    const items = [];
    for (const msg of messages) {
      const text = flattenTelegramText(msg.text);
      if (!text && !msg.media_type) continue;

      const mediaEmoji = msg.media_type ? MEDIA_EMOJI_MAP[msg.media_type] || "💬" : "💬";
      const creator = msg.author || msg.from || "";

      // Format message date in app locale
      let title;
      if (msg.date) {
        try {
          const d = new Date(msg.date);
          const appLang = (window.i18n && window.i18n.getLang()) || "en";
          title = d.toLocaleString(appLang);
        } catch (e) {
          title = msg.date;
        }
      } else {
        title = "Message " + msg.id;
      }

      let description = (Array.isArray(msg.text) ? flattenTelegramTextWithLinks(msg.text) : text) || (msg.media_type ? "(" + mediaEmoji + " " + msg.media_type + ")" : "");
      if (msg.reply_to_message_id) {
        const repliedText = textById.get(msg.reply_to_message_id) || "";
        const snippet = repliedText.length > 40 ? repliedText.slice(0, 37) + "..." : repliedText;
        description = "↩ \"" + snippet + "\"\n" + description;
      }

      items.push({
        id: uid(),
        name: title || "Message " + msg.id,
        creator: creator,
        description: description,
        emoji: mediaEmoji,
        emojiBgColor: "",
        image: "",
        pinned: false,
        links: [],
      });
    }

    return {
      name: data.name || "Telegram Import",
      description: "Imported from Telegram " + (data.type || "chat"),
      cover: {
        type: "emoji",
        value: "💬",
        bgColor: "#33A5E2",
      },
      items,
    };
  }

  // ---------- Import Modal ----------
  function openImportModal(currentItems, onImport, onFullData) {
    const overlay = el("div", { class: "modal-overlay show" });
    const modal = el("div", { class: "modal" });
    modal.appendChild(el("div", { class: "modal-handle" }));
    modal.appendChild(el("h3", {}, text18n("form.import.title")));

    // Format selector
    let selectedFormat = "sharelist";
    const formatRow = el("div", { class: "import-format-row" });
    const fmtSharelist = el(
      "button",
      { class: "format-btn active", type: "button" },
      text18n("form.import.format.sharelist"),
    );
    const fmtTelegram = el(
      "button",
      { class: "format-btn", type: "button" },
      text18n("form.import.format.telegram"),
    );
    formatRow.append(fmtSharelist, fmtTelegram);
    modal.appendChild(formatRow);

    // ShareList textarea panel
    const ta = el("textarea", {
      class: "form-input import-textarea",
      placeholder: text18n("form.import.placeholder"),
      rows: 12,
    });

    // Telegram file panel
    const tgPanel = el("div", { class: "telegram-import-panel" });
    const tgHidden = el("input", { type: "file", accept: ".json", style: { display: "none" } });
    const tgDrop = el("div", { class: "telegram-drop-zone" },
      el("div", { class: "telegram-drop-icon" }, "📁"),
      el("span", {}, text18n("form.import.telegram.drop")),
    );
    tgDrop.addEventListener("click", () => tgHidden.click());
    tgDrop.addEventListener("dragover", (e) => { e.preventDefault(); tgDrop.classList.add("dragover"); });
    tgDrop.addEventListener("dragleave", () => tgDrop.classList.remove("dragover"));
    tgDrop.addEventListener("drop", (e) => {
      e.preventDefault();
      tgDrop.classList.remove("dragover");
      const file = e.dataTransfer.files[0];
      if (file) handleTelegramFile(file);
    });
    tgHidden.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (file) handleTelegramFile(file);
    });

    const tgFileName = el("div", { class: "telegram-file-name" });
    const maxMsgRow = el("div", { class: "telegram-max-row" });
    const maxMsgLabel = el("label", { class: "form-label-inline" }, text18n("form.import.telegram.maxMessages"));
    const maxMsgInput = el("input", {
      class: "form-input telegram-max-input",
      type: "number",
      value: "0",
    });
    const maxMsgHint = el("div", { class: "form-hint" }, text18n("form.import.telegram.maxMessages.hint"));
    maxMsgRow.append(maxMsgLabel, maxMsgInput);
    tgPanel.append(tgHidden, tgDrop, tgFileName, maxMsgRow, maxMsgHint);

    let telegramData = null;
    function handleTelegramFile(file) {
      if (!file || !file.name.endsWith(".json")) {
        toast(text18n("toast.importFailed"));
        return;
      }
      tgFileName.textContent = "📄 " + file.name;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          telegramData = JSON.parse(reader.result);
          tgFileName.classList.add("loaded");
        } catch (e) {
          telegramData = null;
          tgFileName.classList.remove("loaded");
          toast(text18n("toast.importFailed"));
        }
      };
      reader.readAsText(file);
    }

    // Format switching
    function switchFormat(fmt) {
      selectedFormat = fmt;
      fmtSharelist.classList.toggle("active", fmt === "sharelist");
      fmtTelegram.classList.toggle("active", fmt === "telegram");
      ta.style.display = fmt === "sharelist" ? "" : "none";
      tgPanel.style.display = fmt === "telegram" ? "" : "none";
    }
    fmtSharelist.addEventListener("click", () => switchFormat("sharelist"));
    fmtTelegram.addEventListener("click", () => switchFormat("telegram"));
    switchFormat("sharelist");

    modal.appendChild(ta);
    modal.appendChild(tgPanel);

    const importBtn = el(
      "button",
      { class: "btn-primary" },
      text18n("btn.import"),
    );

    importBtn.addEventListener("click", () => {
      try {
        if (selectedFormat === "telegram") {
          // Telegram import
          if (!telegramData) {
            toast(text18n("form.import.telegram.noMessages"));
            return;
          }
          const maxMsg = parseInt(maxMsgInput.value, 10);
          const effectiveMax = maxMsg === 0 ? Infinity : (maxMsg > 0 ? maxMsg : 200);
          const result = parseTelegramExport(telegramData, effectiveMax);
          if (!result.items.length) {
            toast(text18n("form.import.telegram.noMessages"));
            return;
          }

          const editing = createPrefill;
          if (editing) {
            editing.name = result.name;
            editing.description = result.description;
          }

          if (typeof onFullData === "function") {
            onFullData(result);
          }

          onImport(editing ? editing.items : result.items);
          toast(text18n("toast.imported"));
          overlay.remove();
        } else {
          // ShareList JSON import
          const data = JSON.parse(ta.value.trim());
          if (!data || typeof data !== "object") {
            throw new Error("Invalid JSON");
          }

          const listData =
            data.lists && Array.isArray(data.lists) ? data.lists[0] : data;

          if (!listData || !Array.isArray(listData.items)) {
            throw new Error("No items found");
          }

          const editing = createPrefill;

          if (editing) {
            if (listData.name) {
              editing.name = listData.name;
            }
            if (listData.description !== undefined) {
              editing.description = listData.description;
            }
            if (listData.cover) {
              editing.cover = { ...listData.cover };
            }

            editing.items = listData.items.map((t) => ({
              id: uid(),
              name: t.name || "",
              creator: t.creator || "",
              description: t.description || "",
              emoji: t.emoji || "",
              emojiBgColor: t.emojiBgColor || "",
              image: t.image || "",
              links: (t.links || [])
                .map((l) => ({
                  id: uid(),
                  label: l.label || "",
                  url: l.url || "",
                  expiresAt: l.expiresAt || null,
                }))
                .filter((l) => l.url),
            }));
          }

          if (typeof onFullData === "function") {
            onFullData(listData);
          }

          onImport(editing ? editing.items : listData.items);
          toast(text18n("toast.imported"));
          overlay.remove();
        }
      } catch (e) {
        console.error(e);
        const errMsg = e.message || String(e);
        copyToClipboard(errMsg);
        toast(text18n("toast.importError", { error: errMsg }));
      }
    });

    modal.appendChild(importBtn);

    const cancelBtn = el(
      "button",
      { class: "btn-secondary", onclick: () => overlay.remove() },
      text18n("settings.done"),
    );
    modal.appendChild(cancelBtn);

    overlay.appendChild(modal);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.remove();
    });

    document.body.appendChild(overlay);
  }

  // ---------- Detail Screen ----------
  function buildDetailScreen() {
    const screen = el("div", { id: "detail", class: "screen" });
    const p = state.lists.find((x) => x.id === viewingListId);
    if (!p || p.deletedAt) {
      showScreen("feed");
      return buildFeedScreen();
    }

    const header = el("header", { class: "header" });
    const isOwn = p.authorAddr === webxdc.selfAddr;
    const hasPassword = p.password.length > 0;
    const canEdit = isOwn || hasPassword;
    console.log(isOwn, hasPassword);

    header.appendChild(
      el(
        "button",
        { class: "icon-btn back-btn", onclick: () => showScreen("feed") },
        icon("back"),
      ),
    );
    header.appendChild(
      el("div", { class: "header-title" }, text18n("detail.title")),
    );
    if (canEdit) {
      const editBtn = el(
        "button",
        {
          class: "icon-btn",
        },
        icon("edit", 20),
      );

      editBtn.addEventListener("click", () => {
        if (isOwn) {
          // Author: edit directly
          createPrefill = p;
          showScreen("create");
        } else {
          // Non-author: password required
          const pw = prompt(text18n("detail.passwordPrompt"));
          if (pw === null) return;
          if (pw !== p.password) {
            toast(text18n("toast.wrongPassword"));
            return;
          }
          createPrefill = p;
          showScreen("create");
        }
      });
      header.appendChild(editBtn);

      // Delete button
      if (canEdit) {
        const deleteBtn = el(
          "button",
          { class: "icon-btn" },
          icon("trash", 18),
        );
        deleteBtn.addEventListener("click", () => deleteList(p));
        header.appendChild(deleteBtn);
      }
    }

    // Search button — available to everyone
    const searchBtn = el(
      "button",
      { class: "icon-btn", "aria-label": text18n("detail.searchPlaceholder") },
      icon("search", 20),
    );
    header.appendChild(searchBtn);

    screen.appendChild(header);

    const detail = el("div", { class: "detail" });

    // ---------- Scroll Container ----------
    const scrollArea = el("div", { class: "detail-scroll" });
    detail.appendChild(scrollArea);

    // Hero (inside scroll)
    const hero = el("div", { class: "detail-hero" });
    if (p.cover && p.cover.type === "image" && p.cover.value) {
      hero.appendChild(el("img", { src: p.cover.value, alt: p.name }));
    } else if (p.cover && p.cover.type === "emoji" && p.cover.value) {
      const emojiContainer = el("div", { class: "emoji-cover-container" });
      if (p.cover.bgColor) {
        emojiContainer.style.backgroundColor = p.cover.bgColor;
      }
      emojiContainer.appendChild(
        el("div", { class: "emoji-large" }, p.cover.value),
      );
      hero.appendChild(emojiContainer);
    } else {
      const letter = (p.name || "?").charAt(0).toUpperCase();
      hero.appendChild(el("div", { class: "gradient-fallback" }, letter));
    }

    const liked = p.likes && p.likes.includes(webxdc.selfAddr);
    const likeBtn = el(
      "button",
      {
        class: "detail-like like-btn" + (liked ? " liked" : ""),
        "aria-label": text18n("detail.likes", {
          n: (p.likes || []).length,
        }),
      },
      icon("heart", 20),
      el("span", { class: "like-count" }, String((p.likes || []).length)),
    );
    likeBtn.addEventListener("click", () => toggleLike(p.id));
    hero.appendChild(likeBtn);
    scrollArea.appendChild(hero);

    // Info (inside scroll)
    const info = el("div", { class: "detail-info" });
    info.appendChild(el("div", { class: "detail-title" }, p.name));
    info.appendChild(
      el(
        "div",
        { class: "detail-meta" },
        el("span", { class: "author" }, p.author || text18n("card.unknown")),
        el("span", { class: "dot" }),
        el("span", {}, text18n("detail.items", { n: (p.items || []).length })),
        el("span", { class: "dot" }),
        el("span", {}, timeAgo(p.createdAt)),
      ),
    );

    const actions = el("div", { class: "detail-actions" });
    const copyBtn = el(
      "button",
      { class: "btn-secondary" },
      icon("copy", 18),
      text18n("btn.copyLinks"),
    );
    copyBtn.addEventListener("click", () => copyList(p));
    const exportBtn = el(
      "button",
      { class: "btn-secondary" },
      icon("upload", 18),
      text18n("btn.export"),
    );
    exportBtn.addEventListener("click", () => exportListJSON(p));
    actions.append(copyBtn, exportBtn);
    info.appendChild(actions);

    const description = el(
      "div",
      {
        class: "detail-description",
      },
      renderTaggedText(p.description, ""),
    );
    info.appendChild(description);
    scrollArea.appendChild(info);

    // ---------- Search Bar for Items (inside scroll, sticky) ----------
    detailSearchOpen = false;
    detailSearchWrap = el("div", { class: "detail-search-wrap" });
    detailSearchWrap.style.display = "none";
    detailSearchBar = el("div", { class: "search-bar" });
    detailSearchInput = el("input", {
      type: "search",
      placeholder: text18n("detail.searchPlaceholder"),
    });
    detailSearchInput.addEventListener("input", () => {
      detailSearchQuery = detailSearchInput.value.trim().toLowerCase();
      detailSearchBar.classList.toggle("has-text", !!detailSearchInput.value);
      renderTracklist();
    });
    const clearSearchBtn = el(
      "button",
      {
        class: "clear-btn",
        onclick: () => {
          detailSearchInput.value = "";
          detailSearchQuery = "";
          detailSearchBar.classList.remove("has-text");
          renderTracklist();
        },
      },
      "×",
    );
    detailSearchBar.append(icon("search", 18), detailSearchInput, clearSearchBtn);
    detailSearchWrap.appendChild(detailSearchBar);
    scrollArea.appendChild(detailSearchWrap);

    // Toggle search bar visibility
    searchBtn.addEventListener("click", () => {
      detailSearchOpen = !detailSearchOpen;
      detailSearchWrap.style.display = detailSearchOpen ? "" : "none";
      if (detailSearchOpen) {
        detailSearchInput.focus();
      } else {
        // Clear filter when closing
        detailSearchQuery = "";
        detailSearchInput.value = "";
        detailSearchBar.classList.remove("has-text");
        renderTracklist();
      }
    });

    // ---------- Sort Bar for Items (inside scroll) ----------
    const itemSortBar = el("div", { class: "sort-bar" });

    const sortNewest = el(
      "button",
      {
        class: "sort-chip" + (currentItemSort === "newest" ? " active" : ""),
      },
      text18n("sort.newest"),
    );

    const sortOldest = el(
      "button",
      {
        class: "sort-chip" + (currentItemSort === "oldest" ? " active" : ""),
      },
      text18n("sort.oldest"),
    );

    sortNewest.addEventListener("click", () => {
      currentItemSort = "newest";
      renderTracklist();
      render();
    });

    sortOldest.addEventListener("click", () => {
      currentItemSort = "oldest";
      renderTracklist();
      render();
    });

    itemSortBar.append(sortNewest, sortOldest);
    scrollArea.appendChild(itemSortBar);

    // ---------- Tracklist (virtual scroll via IntersectionObserver) ----------
    const tracklist = el("div", { class: "tracklist" });
    scrollArea.appendChild(tracklist);

    let mountObs = null;
    let unmountObs = null;

    function renderTracklist() {
      tracklist.innerHTML = "";
      if (mountObs) mountObs.disconnect();
      if (unmountObs) unmountObs.disconnect();

      let items = [...(p.items || [])];

      // Filter by search query
      if (detailSearchQuery) {
        const q = detailSearchQuery;
        items = items.filter(
          (t) =>
            (t.name || "").toLowerCase().includes(q) ||
            (t.creator || "").toLowerCase().includes(q) ||
            (t.description || "").toLowerCase().includes(q) ||
            (t.links || []).some(
              (l) =>
                (l.label || "").toLowerCase().includes(q) ||
                (l.url || "").toLowerCase().includes(q),
            ),
        );
      }

      if (currentItemSort === "newest") items.reverse();
      items.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

      // Empty state when search yields no results
      if (items.length === 0 && detailSearchQuery) {
        tracklist.appendChild(
          el(
            "div",
            { class: "detail-no-results" },
            icon("search", 36),
            el("p", {}, text18n("feed.noresults.body")),
          ),
        );
        return;
      }

      // Current DOM node per item index (placeholder or built row)
      const nodes = items.map((_t, i) => {
        const ph = el("div", {
          class: "track-row-placeholder",
          "data-idx": String(i),
          style: "min-height:72px",
        });
        tracklist.appendChild(ph);
        return ph;
      });

      function mount(idx) {
        const ph = nodes[idx];
        const t = items[idx];
        if (!ph || ph.dataset.built || !t) return;
        const row = buildItemRow(p, t, idx);
        row.dataset.built = "1";
        ph.replaceWith(row);
        nodes[idx] = row;
      }

      function unmount(idx, observedNode) {
        // Guard: only unmount if the node we're about to collapse is still
        // the same one the observer was watching.  After mount() calls
        // replaceWith(), the old placeholder detaches and the observer fires
        // a final entry for it — but nodes[idx] already points to the new
        // row.  Without this check the freshly-built row would be
        // immediately torn down, causing items to vanish on open.
        const node = nodes[idx];
        if (!node || !node.dataset.built || node !== observedNode) return;
        const ph = el("div", {
          class: "track-row-placeholder",
          "data-idx": String(idx),
          style: { height: node.offsetHeight + "px" },
        });
        node.replaceWith(ph);
        nodes[idx] = ph;
      }

      // Two observers with a dead zone between them prevent the mount-
      // unmount-reposition loop that causes flicker:
      //   mount zone  = viewport ± 150 px
      //   unmount zone = viewport ± 400 px
      // Items in the 150–400 px gap are left untouched.
      mountObs = new IntersectionObserver(
        (entries) => {
          for (const e of entries)
            if (e.isIntersecting)
              mount(parseInt(e.target.dataset.idx, 10));
        },
        { root: scrollArea, rootMargin: "150px 0px" },
      );

      unmountObs = new IntersectionObserver(
        (entries) => {
          for (const e of entries)
            if (!e.isIntersecting)
              unmount(parseInt(e.target.dataset.idx, 10), e.target);
        },
        { root: scrollArea, rootMargin: "400px 0px" },
      );

      nodes.forEach((n) => {
        mountObs.observe(n);
        unmountObs.observe(n);
      });
    }

    screen.appendChild(detail);

    // Defer tracklist render until layout is resolved
    requestAnimationFrame(() => requestAnimationFrame(() => renderTracklist()));
    return screen;
  }

  function buildItemRow(p, t, i) {
    const row = el("div", {
      class: "track-row" + (t.pinned ? " pinned" : ""),
      "data-idx": String(i),
    });
    // Item number / visual
    const numWrap = el("div", { class: "track-row-visual" });
    if (t.image) {
      numWrap.appendChild(
        el("img", { src: t.image, alt: "", class: "track-row-img" }),
      );
    } else if (t.emoji) {
      const emojiDiv = el("div", { class: "track-row-emoji" }, t.emoji);
      if (t.emojiBgColor) emojiDiv.style.background = t.emojiBgColor;
      numWrap.appendChild(emojiDiv);
    } else {
      numWrap.appendChild(el("div", { class: "track-row-num" }, String(i + 1)));
    }
    row.appendChild(numWrap);

    const body = el("div", { class: "track-row-body" });
    const nameText = t.name || text18n("item.unNamed");
    const titleEl = el(
      "div",
      { class: "track-row-title" },
      t.pinned ? icon("pin", 14) : null,
      " ",
      renderTaggedText(nameText, detailSearchQuery),
    );
    body.appendChild(titleEl);
    if (t.creator)
      body.appendChild(
        el("div", { class: "track-row-artist" },
          renderTaggedText(t.creator, detailSearchQuery)),
      );
    if (t.description) {
      if (t.description.includes("<a ")) {
        body.appendChild(
          el("div", { class: "track-row-note", html: t.description }),
        );
      } else {
        body.appendChild(
          el("div", { class: "track-row-note" },
            renderTaggedText(t.description, detailSearchQuery)),
        );
      }
    }

    const linkList = el("div", { class: "track-row-links" });
    (t.links || []).forEach((l) => {
      const expired = isLinkExpired(l);
      const label = l.label || l.url;
      const linkItem = el("div", {
        class: "link-item" + (expired ? " expired" : ""),
      });

      if (expired) {
        // Strikethrough + "Expired" badge
        linkItem.appendChild(el("span", { class: "link-label" }, highlightMatch(label, detailSearchQuery)));
        linkItem.appendChild(
          el(
            "span",
            { class: "link-expired-badge" },
            text18n("item.link.expired"),
          ),
        );
      } else {
        // Active link – wrap in <a>
        const linkAnchor = el(
          "a",
          {
            class: "link-label",
            href: l.url,
            target: "_blank",
            rel: "noopener",
          },
          icon("link", 14),
          el("span", {}, highlightMatch(label, detailSearchQuery)),
        );
        linkItem.appendChild(linkAnchor);

        // If temporary, show remaining time
        if (l.expiresAt) {
          const remaining = timeRemaining(l.expiresAt);
          if (remaining) {
            linkItem.appendChild(
              el("span", { class: "link-time-badge" }, "⏳ " + remaining),
            );
          }
        }
      }
      linkList.appendChild(linkItem);
    });

    body.appendChild(linkList);
    row.appendChild(body);
    return row;
  }

  // Calculate remaining time of links
  function timeRemaining(expiresAt) {
    const diff = expiresAt - Date.now();
    if (diff <= 0) return null;
    const s = Math.floor(diff / 1000);
    const m = Math.floor(s / 60);
    const h = Math.floor(m / 60);
    const d = Math.floor(h / 24);
    if (d > 0) return `${d}d ${h % 24}h`;
    if (h > 0) return `${h}h ${m % 60}m`;
    if (m > 0) return `${m}m`;
    return `${s}s`;
  }

  // Reusable Custom Color Picker with icon
  function createCustomColorPicker(currentColor, onChange) {
    const wrap = el("label", { class: "custom-color-wrap" });

    const input = el("input", {
      type: "color",
      class: "color-swatch-custom",
      value: currentColor || "#ff2d55",
    });

    const editIcon = icon("edit", 16);

    wrap.appendChild(input);
    wrap.appendChild(editIcon);

    input.addEventListener("input", () => {
      onChange(input.value);
    });

    return wrap;
  }

  // ---------- Deletion ----------
  function deleteList(p) {
    const isOwn = p.authorAddr === webxdc.selfAddr;
    if (!confirm(text18n("detail.deleteConfirm"))) return;
    if (isOwn) {
      doDelete(p);
    } else if (p.password) {
      const pw = prompt(text18n("detail.passwordPrompt"));
      if (pw === null) return;
      if (pw !== p.password) {
        toast(text18n("toast.wrongPassword"));
        return;
      }
      doDelete(p);
    } else {
      toast(text18n("toast.deleteFailed"));
    }
  }

  function doDelete(p) {
    p.deletedAt = Date.now();
    p.updatedAt = Date.now();
    broadcast("delete", p.name, p.id);
    toast(text18n("toast.deleted"));
    showScreen("feed");
  }

  // ---------- Copy / Export ----------
  function copyList(p) {
    let text = "";

    if (p.cover && p.cover.type === "emoji" && p.cover.value) {
      text += p.cover.value + " ";
    }
    text += p.name + "\n";

    text +=
      text18n("item.creator") +
      ": " +
      (p.author || text18n("card.unknown")) +
      "\n";
    if (p.description) {
      text += text18n("form.description") + ": " + p.description + "\n";
    }
    text += "----------------------------\n\n";

    let items = [...(p.items || [])];

    if (currentItemSort === "newest") {
      items.reverse();
    }

    // Pinned items first in copied text
    items.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

    items.forEach((t) => {
      const pinPrefix = t.pinned ? "📌 " : "";
      const emoji = t.emoji || "*️⃣";
      text += pinPrefix + emoji + " " + (t.name || text18n("item.unNamed"));

      if (t.creator) {
        text += " — " + t.creator;
      }
      text += "\n";

      if (t.description) {
        text += "   `" + t.description.trim() + "`\n";
      }

      (t.links || []).forEach((l) => {
        const label = l.label ? l.label : l.url;
        const expired = isLinkExpired(l);

        if (expired) {
          text += `- [~~${label}~~](${l.url}) · ${text18n("item.link.expired")}\n`;
        } else {
          let timeStr = "";
          if (l.expiresAt) {
            const remaining = timeRemaining(l.expiresAt);
            if (remaining)
              timeStr = ` · ${remaining} ${text18n("item.link.expired")}`;
          }
          text += `- [${label}](${l.url})${timeStr}\n`;
        }
      });

      text += "\n";
    });

    copyToClipboard(text);
  }

  function exportListJSON(p) {
    try {
      const json = JSON.stringify(p, null, 2);

      copyToClipboard(json);

      toast(text18n("toast.exported") || "JSON copied to clipboard!");
    } catch (e) {
      toast(text18n("toast.exportFailed"));
    }
  }

  // ---------- Full Data Export / Import ----------
  function exportAllData() {
    try {
      const dataToExport = {
        lists: state.lists,
        version: "listshare_v1",
        exportedAt: Date.now(),
      };
      const json = JSON.stringify(dataToExport, null, 2);
      copyToClipboard(json);
      toast(text18n("toast.exported"));
    } catch (e) {
      console.error(e);
      toast(text18n("toast.exportFailed"));
    }
  }

  function openFullDataImportModal() {
    const overlay = el("div", { class: "modal-overlay show" });
    const modal = el("div", { class: "modal" });
    modal.appendChild(el("div", { class: "modal-handle" }));
    modal.appendChild(el("h3", {}, text18n("settings.data.importTitle")));

    const ta = el("textarea", {
      class: "form-input import-textarea",
      placeholder: text18n("form.import.placeholder"),
      rows: 15,
    });
    modal.appendChild(ta);

    const warning = el(
      "div",
      { class: "import-warning" },
      text18n("settings.data.importWarning"),
    );
    modal.appendChild(warning);

    const importBtn = el(
      "button",
      { class: "btn-primary" },
      text18n("btn.import"),
    );

    importBtn.addEventListener("click", () => {
      try {
        const input = ta.value.trim();
        if (!input) {
          toast("No data provided");
          return;
        }

        const data = JSON.parse(input);

        if (!data || !Array.isArray(data.lists)) {
          throw new Error("Invalid full data format");
        }

        // Complete replacement (safer and clearer for full backup)
        state.lists = data.lists.map((list) => ({ ...list })); // deep clone

        saveLocal();

        toast(text18n("toast.imported"));
        overlay.remove();

        // Force full refresh
        setTimeout(() => {
          location.reload();
        }, 800);
      } catch (e) {
        console.error(e);
        toast(text18n("toast.importFailed"));
      }
    });

    modal.appendChild(importBtn);

    const cancelBtn = el(
      "button",
      { class: "btn-secondary", onclick: () => overlay.remove() },
      text18n("settings.done"),
    );
    modal.appendChild(cancelBtn);

    overlay.appendChild(modal);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.remove();
    });

    document.body.appendChild(overlay);
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => toast(text18n("toast.copied")))
        .catch(() => fallbackCopy(text));
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    const ta = el("textarea", { style: { position: "fixed", top: "-9999px" } });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      toast(text18n("toast.copied"));
    } catch {
      toast(text18n("toast.copyFailed"));
    }
    document.body.removeChild(ta);
  }

  // ---------- Resend (repack .xdc with data + DEFLATE) ----------
  const APP_FILES = [
    "index.html",
    "icon.png",
    "manifest.toml",
    "scripts/main.js",
    "scripts/i18n.js",
    "scripts/emojis.js",
    "style.css",
    "fonts/Arad-Regular.woff2",
  ];

  // CRC32
  let crcTable = null;
  function makeCrcTable() {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      crcTable[n] = c;
    }
  }
  function crc32(bytes) {
    if (!crcTable) makeCrcTable();
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function bytesToBase64(bytes) {
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, chunk);
    }
    return btoa(binary);
  }

  async function compressDeflate(data) {
    try {
      const stream = new Blob([data])
        .stream()
        .pipeThrough(new CompressionStream("deflate-raw"));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (e) {
      console.warn("CompressionStream failed, using uncompressed", e);
      return new TextEncoder().encode(
        typeof data === "string" ? data : JSON.stringify(data),
      );
    }
  }

  async function fetchAppFiles() {
    const files = {};
    for (const path of APP_FILES) {
      try {
        const resp = await fetch(path);
        if (!resp.ok) continue;

        const isBinary =
          path.endsWith(".woff2") ||
          path.endsWith(".png") ||
          path.endsWith(".jpg");
        if (isBinary) {
          const buf = await resp.arrayBuffer();
          const data = new Uint8Array(buf);
          const crc = crc32(data);
          files[path] = {
            binary: true,
            compressed: false,
            data: data,
            uncompressedSize: data.length,
            crc: crc,
          };
        } else {
          const text = await resp.text();
          const encoder = new TextEncoder();
          const originalBytes = encoder.encode(text);
          const uncompressedSize = originalBytes.length;
          const crc = crc32(originalBytes);
          const compressed = await compressDeflate(originalBytes);
          files[path] = {
            binary: true,
            compressed: true,
            data: compressed,
            uncompressedSize: uncompressedSize,
            crc: crc,
          };
        }
      } catch (e) {
        console.warn("Could not fetch", path, e);
      }
    }
    return files;
  }

  function buildZip(files) {
    const enc = new TextEncoder();
    const fileEntries = [];
    let offset = 0;
    const chunks = [];

    for (const [path, file] of Object.entries(files)) {
      const dataBytes = file.data;
      const compressedSize = dataBytes.length;
      const uncompressedSize = file.uncompressedSize;
      const compressionMethod = file.compressed ? 8 : 0;
      const crc = file.crc;

      const nameBytes = enc.encode(path);
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);

      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0, true);
      lv.setUint16(8, compressionMethod, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, compressedSize, true);
      lv.setUint32(22, uncompressedSize, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      chunks.push(localHeader, dataBytes);

      fileEntries.push({
        nameBytes,
        crc,
        compressedSize,
        uncompressedSize,
        offset,
        compressionMethod,
      });

      offset += localHeader.length + dataBytes.length;
    }

    // Central Directory
    const cdChunks = [];
    let cdSize = 0;
    for (const fe of fileEntries) {
      const cdHeader = new Uint8Array(46 + fe.nameBytes.length);
      const cv = new DataView(cdHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0, true);
      cv.setUint16(10, fe.compressionMethod, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, fe.crc, true);
      cv.setUint32(20, fe.compressedSize, true);
      cv.setUint32(24, fe.uncompressedSize, true);
      cv.setUint16(28, fe.nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, fe.offset, true);
      cdHeader.set(fe.nameBytes, 46);

      cdChunks.push(cdHeader);
      cdSize += cdHeader.length;
    }

    // EOCD
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, fileEntries.length, true);
    ev.setUint16(10, fileEntries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);

    const all = [chunks, cdChunks, [eocd]].flat();
    const result = new Uint8Array(all.reduce((sum, c) => sum + c.length, 0));
    let pos = 0;
    for (const c of all) {
      result.set(c, pos);
      pos += c.length;
    }
    return result;
  }

  async function resendApp() {
    toast(text18n("toast.resendReady"));
    try {
      const files = await fetchAppFiles();

      const jsonStr = JSON.stringify(state);
      const jsonBytes = new TextEncoder().encode(jsonStr);
      const uncompressedSize = jsonBytes.length;
      const crc = crc32(jsonBytes);
      const compressedData = await compressDeflate(jsonBytes);

      files["data.json"] = {
        binary: true,
        compressed: true,
        data: compressedData,
        uncompressedSize: uncompressedSize,
        crc: crc,
      };

      const zipBytes = buildZip(files);
      const sizeMB = zipBytes.length / (1024 * 1024);

      if (sizeMB > 4) {
        toast(
          text18n("toast.resendTooLarge", {
            mb: Math.round(sizeMB * 10) / 10,
          }) || `File too large (${Math.round(sizeMB * 10) / 10} MB)`,
        );
        return;
      }

      const base64 = bytesToBase64(zipBytes);
      await webxdc.sendToChat({
        file: { base64, name: "list-share.xdc" },
        text: "ShareList app + some lists",
      });
    } catch (e) {
      console.error("resend failed", e);
      toast(text18n("toast.resendFailed"));
    }
  }

  // ---------- Load embedded data.json if present (repackaged app) ----------
  async function loadEmbeddedData() {
    try {
      const resp = await fetch("data.json");
      if (!resp.ok) return;
      const buffer = await resp.arrayBuffer();
      let jsonStr;
      try {
        const blob = new Blob([buffer]);
        const decompressedStream = blob
          .stream()
          .pipeThrough(new DecompressionStream("deflate-raw"));
        const decompressedBuffer = await new Response(
          decompressedStream,
        ).arrayBuffer();
        jsonStr = new TextDecoder().decode(decompressedBuffer);
      } catch (e) {
        jsonStr = new TextDecoder().decode(buffer);
      }
      const data = JSON.parse(jsonStr);
      if (data && Array.isArray(data.lists)) {
        const byId = new Map();
        for (const p of state.lists) byId.set(p.id, p);
        for (const p of data.lists) {
          const existing = byId.get(p.id);
          if (!existing || (p.updatedAt || 0) >= (existing.updatedAt || 0)) {
            byId.set(p.id, p);
          }
        }
        state.lists = Array.from(byId.values());
        saveLocal();
      }
    } catch (e) { }
  }

  // ---------- Main render ----------
  function render() {
    const active = $(".screen.active");
    if (!active) {
      showScreen("feed");
      return;
    }
    const id = active.id;
    if (id === "feed") renderFeedList();
    else if (id === "detail") {
      active.remove();
      showScreen("detail");
    }
  }

  // ---------- Deep Linking ----------
  function handleDeepLink() {
    const hash = window.location.hash;
    if (!hash || !hash.startsWith("#list/")) return;

    const listId = hash.slice(6); // #list/xxxx → xxxx
    const list = state.lists.find((l) => l.id === listId && !l.deletedAt);

    if (list) {
      viewingListId = list.id;
      showScreen("detail");
    } else {
      showScreen("feed");
    }
  }

  // ---------- Init ----------
  loadLocal();
  loadEmbeddedData().then(() => {
    renderFeedList();
    handleDeepLink();
  });
  showScreen("feed");
  renderFeedList();
  window._listshare = { state, broadcast };

  // ---------- Ctrl+F / Cmd+F override ----------
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "f") {
      e.preventDefault();
      if (viewingListId) {
        // Detail page — show and focus the internal search
        if (!detailSearchOpen) {
          detailSearchOpen = true;
          detailSearchWrap.style.display = "";
        }
        detailSearchInput.focus();
      } else if (feedSearchInput) {
        // Home page — focus the feed search
        feedSearchInput.focus();
      }
    }
  });
})();
