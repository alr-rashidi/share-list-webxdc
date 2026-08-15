<p align="center">
  <img src="./icon.png" alt="icon">
</p>
<h1 align="center">ShareList</h1>

**ShareList** is a [webxdc](https://webxdc.org) app that runs inside **Delta Chat**, letting you create and share beautiful lists with your chat members:

- 📋 **Lists** — Build lists of anything: music, movies, shopping, recommendations, and more
- 🎨 **Covers** — Give every list a cover: an emoji with a background color, or a photo from your device
- 🧩 **Items** — Each item can have a title, creator, description, emoji or image, and links
- 🔗 **Links with deadlines** — Add links that expire on a chosen date; expired links are shown as struck through
- ❤️ **Likes** — Let members like lists and sort by the most popular
- 🔍 **Search & sorting** — Search items and creators, and sort by newest, oldest, most items, or most liked
- 👁️ **Live preview** — See a card preview of your list while you edit it
- 🖼️ **Client-side image compression** — Images are compressed on-device before they're stored, so lists stay small
- 🔒 **Password protection** — The creator can delete a list; others need the list password to delete it
- 💬 **Share to a chat** — New and edited lists are sent as webxdc updates, with deep links straight to the list
- 📤 **Export & backup** — Copy a list as text or JSON, or back up and restore all your data
- 🔁 **Resend** — Resend the app itself with all current lists, packaged as a fresh `.xdc`
- 🌐 **Multi-language** — All UI text is managed through i18n files


## Screenshot

![feed](./git-assets/feed.webp) ![detail](./git-assets/list.webp)

## Development

The app is plain HTML/CSS/JS with no build step. Open `index.html` directly in a browser to develop — outside Delta Chat a built-in `webxdc` fallback kicks in, so the app works with `localStorage` persistence and sharing simply becomes a no-op.

To test real chat integration, package the folder as a `.zip` file, rename it to `.xdc` and share it in a DeltaChat chat.

### Adding a language

Add a new dictionary entry in `/scripts/i18n.js` (copy the `en` block and translate the strings).
