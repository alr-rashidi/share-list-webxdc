/* i18n module for List Share.
 * Loaded before main.js. Exposes window.i18n = { t, setLang, getLang, available, dir }.
 * Locale data is inlined for offline use (webxdc). No build step.
 */
(function () {
  "use strict";

  const LOCALES = {
    en: {
      _name: "English",
      "app.title": "List Share",
      "feed.searchPlaceholder": "Search items & creators…",
      "feed.fab": "Send Your Own List",
      "feed.empty.title": "No lists yet",
      "feed.empty.body":
        "Be the first to share a list. Tap the button below to get started.",
      "feed.noresults.title": "No results",
      "feed.noresults.body":
        "No lists match your search. Try a different item or creator name.",
      "sort.newest": "Newest",
      "sort.oldest": "Oldest",
      "sort.items": "Most items",
      "sort.likes": "Most liked",
      "card.items": "{n} item",
      "card.items_plural": "{n} items",
      "card.unknown": "Unknown",
      "time.justNow": "just now",
      "time.minutesAgo": "{n}m ago",
      "time.hoursAgo": "{n}h ago",
      "time.daysAgo": "{n}d ago",
      "create.title": "New List",
      "edit.title": "Edit List",
      "form.cover": "Cover",
      "form.cover.emojiSearchPlaceholder": "Search Emoji...",
      "form.cover.customEmojiPlaceholder": "Paste or type an emoji…",
      "form.cover.customEmojiInvalid": "Not a valid emoji",
      "form.cover.placeholder": "Pick an emoji or upload an image",
      "form.cover.placeholder2": "Also you can Drop an image here",
      "form.cover.upload": "Upload Image",
      "form.cover.change": "Change Image",
      "form.cover.compressing": "Compressing…",
      "form.cover.ready": "Image ready — Change",
      "form.emojiBgColor": "Emoji background color",
      "form.name": "List Name",
      "form.name.placeholder": "My Awesome List",
      "form.description": "Description",
      "form.description.placeholder": "List description",
      "form.required": "Required",
      "form.password": "Password (optional)",
      "form.password.placeholder": "Password to protect this list",
      "form.password.hint": "Used to authorize deletion if the app is re-sent.",
      "form.password.saveDefault": "Save as default for new lists",
      "form.item": "Item",
      "form.items": "Items",
      "form.addItem": "Add Item",
      "form.preview": "Live Preview",
      "form.preview.items": "{n} item(s)",
      "form.preview.more": "+{n} more…",
      "form.import": "Import",
      "form.import.title": "Import JSON",
      "form.import.placeholder": "Paste exported JSON here…",
      "item.name": "Item Name",
      "item.creator": "Creator",
      "item.emoji": "Emoji",
      "item.emojiBgColor": "Emoji Background color",
      "item.image": "Image",
      "item.image.upload": "Upload",
      "item.image.change": "Change",
      "item.links": "Links",
      "item.link.label": "Label (optional)",
      "item.link.url": "URL",
      "item.link.add": "Add link",
      "item.link.temp": "Temporary",
      "item.link.deadline": "Deadline",
      "item.link.expired": "expired",
      "item.pin": "Pin",
      "item.unpin": "Unpin",
      "item.unNamed": "UnNamed",
      "btn.share": "Share to Group",
      "btn.save": "Save Changes",
      "btn.copyLinks": "Copy Links",
      "btn.export": "Export JSON",
      "btn.export.text": "Export Text",
      "btn.open": "Open",
      "btn.delete": "Delete",
      "btn.resend": "Resend",
      "btn.import": "Import",
      "detail.title": "List",
      "detail.items": "{n} items",
      "detail.likes": "{n} like",
      "detail.likes_plural": "{n} likes",
      "detail.deleteConfirm": "Delete the list? This cannot be undone.",
      "detail.passwordPrompt": "Enter list password:",
      "detail.searchPlaceholder": "Search items…",
      "toast.nameRequired": "Please enter a list name",
      "toast.nameTooLong": "Name too long",
      "toast.noItems": "Add at least one item",
      "toast.itemNeedsName": "Item {n}: needs a title",
      "toast.itemNeedsLinkOrDesc": "Item {n}: add a link or description",
      "toast.linkNeedsUrl": "Item {n}: link needs a URL",
      "toast.invalidLink": "Item {n}: invalid link URL",
      "toast.updated": "List updated!",
      "toast.shared": "List shared!",
      "toast.deleted": "List deleted",
      "toast.deleteFailed": "Could not delete list",
      "toast.wrongPassword": "Wrong password",
      "toast.wrongImageFile": "Just image allowed",
      "toast.imageError": "Could not process image",
      "toast.copied": "Copied to clipboard",
      "toast.copyFailed": "Copy failed — select and copy manually",
      "toast.exported": "JSON exported",
      "toast.exportFailed": "Export failed",
      "toast.imported": "JSON imported",
      "toast.importFailed": "Invalid JSON",
      "toast.importError": "Import error: {error}",
      "toast.resendReady": "Preparing resend…",
      "toast.resendFailed": "Could not prepare resend",
      "toast.resendTooLarge": "App too large to resend ({mb} MB)",
      "info.share": "{x} Shared new list: {y}",
      "info.edit": "{x} Updated the list: {y}",
      "info.delete": "{x} Deleted the list: {y}",
      "info.update": "List updated",
      "settings.title": "Settings",
      "settings.language": "Language",
      "settings.language.auto": "Automatic",
      "settings.resend": "Resend",
      "settings.resend.btn": "Resend app with all lists",
      "settings.done": "Done",
      "settings.data.title": "Data Backup",
      "settings.data.export": "Export Data (JSON)",
      "settings.data.import": "Import Data (JSON)",
      "settings.data.importTitle": "Import All Data",
      "settings.data.importPlaceholder": "Paste full JSON data here...",
      "settings.data.importWarning": "⚠️ This will replace ALL current lists!",
      "form.import.format": "Format",
      "form.import.format.sharelist": "ShareList JSON",
      "form.import.format.telegram": "Telegram Export",
      "form.import.telegram.title": "Import from Telegram",
      "form.import.telegram.placeholder": "Select your result.json file from Telegram Desktop export",
      "form.import.telegram.drop": "Drop result.json here or click to browse",
      "form.import.telegram.maxMessages": "Max messages",
      "form.import.telegram.maxMessages.hint": "Import the newest N messages (0 = all)",
      "form.import.telegram.noMessages": "No messages found in the export",
    },
    fa: {
      _name: "فارسی",
      "app.title": "فهرست‌رسان",
      "feed.searchPlaceholder": "جستجوی نام‌ها و سازندگان…",
      "feed.fab": "فهرست خود را بفرستید",
      "feed.empty.title": "هنوز فهرستی نیست",
      "feed.empty.body":
        "نخستین کسی باشید که فهرستی را هم‌رسانی می‌کنید. دکمهٔ پایین را بزنید تا آغاز کنید.",
      "feed.noresults.title": "نتیجه‌ای نیست",
      "feed.noresults.body":
        "هیچ فهرستی با جستجوی شما هم‌خوانی ندارد. نام چیز یا سازنده دیگری را بیازمایید.",
      "sort.newest": "جدیدترین",
      "sort.oldest": "قدیمی‌ترین",
      "sort.items": "بیشترین چیز",
      "sort.likes": "بیشترین پسند",
      "card.items": "{n} چیز",
      "card.items_plural": "{n} چیز",
      "card.unknown": "ناشناخته",
      "time.justNow": "اکنون",
      "time.minutesAgo": "{n} دقیقه پیش",
      "time.hoursAgo": "{n} ساعت پیش",
      "time.daysAgo": "{n} روز پیش",
      "create.title": "فهرست جدید",
      "edit.title": "ویرایش فهرست",
      "form.cover": "جلد",
      "form.cover.emojiSearchPlaceholder": "جستجوی شکلک (انگلیسی)",
      "form.cover.customEmojiPlaceholder": "شکلکی بچسبانید یا تایپ کنید…",
      "form.cover.customEmojiInvalid": "شکلک معتبر نیست",
      "form.cover.placeholder": "شکلکی انتخاب یا تصویری بارگذاری کنید",
      "form.cover.placeholder2": "همچنین میتوانید تصویر را اینجا بکشید",
      "form.cover.upload": "بارگذاری تصویر",
      "form.cover.change": "تغییر تصویر",
      "form.cover.compressing": "فشرده‌سازی…",
      "form.cover.ready": "تصویر آماده است — تغییر",
      "form.emojiBgColor": "رنگ پس‌زمینه شکلک",
      "form.name": "نام فهرست",
      "form.name.placeholder": "فهرست شگفت‌انگیز من",
      "form.description": "توضیحات",
      "form.description.placeholder": "درباره فهرست شما",
      "form.required": "الزامی",
      "form.password": "گذرواژه (اختیاری)",
      "form.password.placeholder": "گذرواژه برای محافظت از این فهرست",
      "form.password.hint": "برای اجازهٔ حذف اگر برنامه دوباره فرستاده شد.",
      "form.password.saveDefault": "ذخیره به‌عنوان پیش‌فرض برای فهرست‌های جدید",
      "form.item": "چیز",
      "form.items": "چیزها",
      "form.addItem": "افزودن چیزی دیگر",
      "form.preview": "پیش‌نمایش زنده",
      "form.preview.items": "{n} چیز",
      "form.preview.more": "+{n} چیز دیگر…",
      "form.import": "وارد کردن",
      "form.import.title": "وارد کردن (JSON)",
      "form.import.placeholder": "JSON صادرشده را اینجا بچسبانید…",
      "item.name": "نام",
      "item.creator": "سازنده",
      "item.emoji": "شکلک",
      "item.emojiBgColor": "رنگ پس‌زمینهٔ شکلک",
      "item.image": "تصویر",
      "item.image.upload": "بارگذاری",
      "item.image.change": "تغییر",
      "item.links": "پیوندها",
      "item.link.label": "برچسب (اختیاری)",
      "item.link.url": "نشانی",
      "item.link.add": "افزودن پیوند",
      "item.link.temp": "موقت",
      "item.link.deadline": "مهلت",
      "item.link.expired": "منقضی",
      "item.pin": "سنجاق",
      "item.unpin": "برداشتن سنجاق",
      "item.unNamed": "بدون نام",
      "btn.share": "هم‌رسانی با گروه",
      "btn.save": "ذخیرهٔ تغییرات",
      "btn.copyLinks": "رونویسی فهرست",
      "btn.export": "استخراج فهرست",
      "btn.export.text": "صادر کردن متن",
      "btn.open": "باز کردن",
      "btn.delete": "حذف",
      "btn.resend": "بازفرست",
      "btn.import": "وارد کردن",
      "detail.title": "فهرست",
      "detail.items": "{n} چیز",
      "detail.likes": "{n} پسند",
      "detail.likes_plural": "{n} پسند",
      "detail.deleteConfirm": "این فهرست حذف شود؟ این کار بازگشت‌ناپذیر است.",
      "detail.passwordPrompt": "گذرواژه این فهرست را وارد کنید:",
      "detail.searchPlaceholder": "جستجوی چیزها...",
      "toast.nameRequired": "لطفا نامی برای فهرست وارد کنید",
      "toast.nameTooLong": "نام بیش از حد طولانی‌ست",
      "toast.noItems": "دست‌کم یک چیز بیافزایید",
      "toast.itemNeedsName": "چیز {n}: نام لازم است",
      "toast.itemNeedsLinkOrDesc": "چیز {n}: پیوند یا توضیح بیفزایید",
      "toast.linkNeedsUrl": "چیز {n}: پیوند نشانی لازم دارد",
      "toast.invalidLink": "چیز {n}: نشانی نامعتبر",
      "toast.updated": "فهرست به‌روزرسانی شد!",
      "toast.shared": "فهرست هم‌رسانی شد!",
      "toast.deleted": "فهرست حذف شد",
      "toast.deleteFailed": "حذف فهرست ممکن نیست",
      "toast.wrongPassword": "گذرواژه نادرست",
      "toast.wrongImageFile": "فقط تصویر مجاز است",
      "toast.imageError": "پردازش تصویر به مشکل خورد",
      "toast.copied": "در بریده‌دان رونویسی شد",
      "toast.copyFailed": "رونویسی شکست خورد — دستی رونویسی کنید",
      "toast.exported": "JSON صادر شد",
      "toast.exportFailed": "صادر کردن شکست خورد",
      "toast.imported": "JSON وارد شد",
      "toast.importFailed": "JSON نامعتبر",
      "toast.importError": "خطای وارد کردن: {error}",
      "toast.resendReady": "آماده‌سازی بازفرست…",
      "toast.resendFailed": "آماده‌سازی بازفرست ممکن نیست",
      "toast.resendTooLarge":
        "برنامه برای بازفرست بیش از حد بزرگ است ({mb} مگابایت)",
      "info.share": "{x} ✅ فهرستی هم‌رسانی کرد: {y}",
      "info.edit": "{x} ✏️ فهرستی را ویرایش کرد: {y}",
      "info.delete": "{x} ❌ فهرستی را پاک کرد: {y}",
      "info.update": "به‌روزرسانی فهرست",
      "settings.title": "تنظیمات",
      "settings.language": "زبان",
      "settings.language.auto": "خودکار",
      "settings.resend": "بازفرست",
      "settings.resend.btn": "دوباره فرستادن برنامه با همه فهرست‌هایش",
      "settings.done": "انجام شد",
      "settings.data.title": "پشتیبان‌گیری داده‌های برنامه",
      "settings.data.export": "صادر کردن (JSON)",
      "settings.data.import": "وارد کردن (JSON)",
      "settings.data.importTitle": "وارد کردن داده‌های برنامه",
      "settings.data.importWarning": "⚠️ این کار تمام فهرست‌های کنونی را پاک می‌کند!",
      "form.import.format": "قالب",
      "form.import.format.sharelist": " خروجی فهرست‌رسان",
      "form.import.format.telegram": "خروجی تلگرام",
      "form.import.telegram.title": "وارد کردن از تلگرام",
      "form.import.telegram.placeholder": "فایل result.json را از خروجی تلگرام انتخاب کنید",
      "form.import.telegram.drop": "result.json را اینجا بکشید یا کلیک کنید",
      "form.import.telegram.maxMessages": "حداکثر پیام",
      "form.import.telegram.maxMessages.hint": "آخرین N پیام وارد شود (0 = همه)",
      "form.import.telegram.noMessages": "پیامی در خروجی یافت نشد",
    },
  };

  const RTL = new Set(["ar", "he", "fa", "ur"]);
  const STORAGE_KEY = "listshare_lang";
  let current = "en";

  function detect() {
    const stored =
      (typeof localStorage !== "undefined" &&
        localStorage.getItem(STORAGE_KEY)) ||
      null;
    if (stored && LOCALES[stored]) return stored;
    const nav = (navigator.language || "en").toLowerCase();
    const base = nav.split("-")[0];
    if (LOCALES[base]) return base;
    return "en";
  }

  function pluralKey(n) {
    return n === 1 ? "" : "_plural";
  }

  function t(key, vars) {
    const table = LOCALES[current] || LOCALES.en;
    let str = table[key];
    if (str === undefined) str = LOCALES.en[key];
    if (str === undefined) return key;
    if (vars) {
      if (typeof vars.n === "number") {
        const pk = key + pluralKey(vars.n);
        if (table[pk] !== undefined) str = table[pk];
        else if (LOCALES.en[pk] !== undefined) str = LOCALES.en[pk];
      }
      str = str.replace(/\{(\w+)\}/g, (_, k) =>
        vars[k] !== undefined ? String(vars[k]) : "{" + k + "}",
      );
    }
    return str;
  }

  function setLang(code) {
    if (!LOCALES[code]) code = "en";
    current = code;
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch (e) {}
    const dir = RTL.has(code) ? "rtl" : "ltr";
    document.documentElement.lang = code;
    document.documentElement.dir = dir;
  }

  function getLang() {
    return current;
  }
  function dir() {
    return RTL.has(current) ? "rtl" : "ltr";
  }
  function available() {
    return Object.keys(LOCALES).map((k) => ({
      code: k,
      name: LOCALES[k]._name || k,
    }));
  }

  setLang(detect());

  window.i18n = { t, setLang, getLang, available, dir, LOCALES };
})();
