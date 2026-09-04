<p align="center">
  <img src="./icon.png" alt="icon">
</p>
<h1 align="center">ShareList</h1>

**ShareList** is a [webxdc](https://webxdc.org) app that runs inside **Delta Chat**, letting you create and share beautiful lists with your chat members:

- 📋 **Lists** — Build lists of anything: music, movies, shopping, recommendations, and more
- 🎨 **Covers** — Give every list a cover: an emoji with a background color, or a photo from your device
- 🧩 **Items** — Each item can have a title, creator, description, emoji or image, and links
- 🔗 **Links with deadlines** — Add links that expire on a chosen date; expired links are shown as struck through
- 📌 **Pin items** — Pin important items to the top of a list
- ❤️ **Likes** — Let members like lists and sort by the most popular
- 🔍 **Search & sorting** — Search items and creators, and sort by newest, oldest, most items, or most liked
- 🏷️ **Tags** — Use `#tags` in list names for easy filtering
- 📥 **Telegram import** — Import chats from Telegram JSON exports with inline links
- 👁️ **Live preview** — See a card preview of your list while you edit it
- 🖼️ **Client-side image compression** — Images are compressed on-device before they're stored, so lists stay small
- ⌨️ **Keyboard shortcuts** — `Ctrl+F` / `Cmd+F` to quickly search
- 📜 **Virtual scroll** — Smooth scrolling for large lists on detail and edit pages
- 🔒 **Password protection** — The creator can delete a list; others need the list password to delete it
- 💬 **Share to a chat** — New and edited lists are sent as webxdc updates, with deep links straight to the list
- 📤 **Export & backup** — Copy a list as text or JSON, or back up and restore all your data
- 🔁 **Resend** — Resend the app itself with all current lists, packaged as a fresh `.xdc`
- 🌐 **Multi-language** — All UI text is managed through i18n files


## Screenshot

![feed](./git-assets/feed.webp) ![detail](./git-assets/list.webp)

## Creating Lists with AI

<details>
<summary>How use AI to generate lists?</summary>

Paste the prompt below into any AI chat along with your topic. The AI will output a JSON you can directly import into ShareList.

```
I need you to create a list with below structure.

The JSON format is:
{
  "name": "List name (required)",
  "description": "Optional description",
  "cover": {
    "type": "emoji or anything else just in one cluster",
    "value": "A single emoji for the cover",
    "bgColor": "#hex background color for the emoji"
  },
  "items": [
    {
      "name": "Item title (required)",
      "creator": "Optional creator or source",
      "description": "Optional description or notes",
      "emoji": "emoji or anything else just in one cluster",
      "emojiBgColor": "Optional #hex background color",
      "pinned": false,
      "links": [
        {
          "label": "Link display text",
          "url": "https://example.com",
          "expiresAt": null
        }
      ]
    }
  ]
}

Rules:
- Every item MUST have a "name".
- If you provide "emojiBgColor": must be a hex color like "#ffffff".
- At least, one of item description or item link is required.
- Each link needs "label" and "url".
- "pinned" (true/false) pins an item to the top of the list.
- "expiresAt" on a link is a Unix timestamp in ms for temporary links, or null for permanent.
- Output the JSON object in a codeblock with json format.

---

```

**How to use:**
1. Copy the prompt above, Write your list topic after it
3. Send in an AI chat
4. Copy the JSON output
5. In ShareList, tap **Send Your own list**, then tap the **import** icon (↓) at header, paste the JSON, and tap Import

</details>

## Development

The app is plain HTML/CSS/JS with no build step. Open `index.html` directly in a browser to develop — outside Delta Chat a built-in `webxdc` fallback kicks in, so the app works with `localStorage` persistence and sharing simply becomes a no-op.

To test real chat integration, you have two options:
1. Run /git-assets/make-xdc.sh and it will create /temp/app.xdc
2. Package the app directory into a `.zip` archive, rename the extension to `.xdc`, and send it into any supported messenger(like DeltaChat).

### Adding a language

Add a new dictionary entry in `/scripts/i18n.js` (copy the `en` block and translate the strings).
