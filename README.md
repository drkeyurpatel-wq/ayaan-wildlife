# Ayaan Patel — Wildlife Photography

A 5-page photography portfolio site.

---

## How to use this site

### Open it
Just double-click `index.html` to see it in your browser.

### Add your photos (the easy way)

1. Put your photo files into the `images/` folder.
   Example: `images/lion-gir-2024.jpg`

2. Open `js/photos.js` in any text editor (VS Code, Notepad, anything).

3. Find an entry that looks like this:
   ```js
   {
     src: "https://images.unsplash.com/...",
     title: "Asiatic Lion",
     park: "gir",
     species: "lions",
     featured: true,
     caption: "Male at the waterhole, late evening light"
   },
   ```

4. Replace the `src` with your photo path:
   ```js
   src: "images/lion-gir-2024.jpg",
   ```

5. Save the file. Refresh the browser. Done.

### Field rules

| Field | What it does | Allowed values |
|---|---|---|
| `src` | Photo path or URL | `images/your-photo.jpg` |
| `title` | Species name | Any text |
| `park` | Which park | `gir`, `tadoba`, `jawai`, `corbett`, `pench`, `kabini`, `ranthambore` |
| `species` | Animal type | `lions`, `tigers`, `leopards`, `birds`, `deer`, `elephants`, `other` |
| `featured` | Show on homepage? | `true` or `false` (pick about 5 to feature) |
| `caption` | Small note (optional) | Any text |

### Update contact info

Open `contact.html`, find the section that says `Coming Soon`, and replace with your real number, email, and Instagram handle.

---

## Deploy to the internet (free)

The easiest free hosting is **Vercel**.

### Option A: Drag and drop (no GitHub needed)

1. Go to https://vercel.com/new
2. Sign up free with Google.
3. Click "Deploy a static site" → drag the whole `ayaan-wildlife` folder.
4. Vercel gives you a free URL like `ayaan-wildlife.vercel.app`.

That's it.

### Option B: Through GitHub (recommended for updates)

1. Make a free GitHub account at https://github.com
2. Create a new repository called `ayaan-wildlife`.
3. Upload all the files in this folder.
4. Go to https://vercel.com/new → import the repository → click Deploy.

Every time you push a change to GitHub, the site auto-updates.

---

## File map

```
ayaan-wildlife/
├── index.html       ← Home page
├── gallery.html     ← Gallery with filters
├── stories.html     ← Field stories
├── about.html       ← About + parks list
├── contact.html     ← Contact info (edit your details here)
├── css/style.css    ← All styling (don't break this)
├── js/photos.js     ← YOUR PHOTOS LIVE HERE — edit this often
├── js/main.js       ← Site logic (leave alone)
└── images/          ← Drop your photos here
```

---

## Tips

- Photo files should be under 500KB each for fast loading. Use https://squoosh.app to compress.
- Best photo dimensions: roughly 1600px on the long side.
- The homepage shows whichever 5 photos have `featured: true` — pick your strongest work.
- The lightbox (click any photo to enlarge) works automatically.
- Mobile-friendly out of the box.

Made by Ayaan, 2026 🐾
