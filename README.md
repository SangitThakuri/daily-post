# Daily Motivation Bot

## The website (`/site`)

`site/index.html` is a plain HTML/CSS/JS site — no build step, no
framework. It reads `site/posts/manifest.json` (written automatically by
`daily-post.js` each time it runs) and renders:

- **Hero** — today's (most recent) post, full text + image, with the page's
  `<title>` and meta description updated for SEO/social sharing.
- **Day ribbon** — a horizontal strip of every day so far, since the
  content really is a daily sequence.
- **Archive grid** — full cards for the most recent past posts.

To preview it locally:
```
cd site
python3 -m http.server 8000
```
Then open http://localhost:8000 in your browser. Sample demo posts are
included in `site/posts/` so you can see it populated before your bot has
run for the first time — delete those and let the bot generate real ones
whenever you're ready.

To host it live, any static hosting service works (Netlify, Vercel,
GitHub Pages, Cloudflare Pages) — just point it at the `site/` folder and
make sure your daily automation (see below) writes into `site/posts/`
on the same server/repo so the live site picks up each new post.


Generates ONE high-quality, SEO-friendly motivational article + image every
day, saves it for your website, and posts it to your Facebook Page.

## What it does, step by step

1. **Writes the article** — title, SEO meta description, body, and a
   Facebook caption — using the Claude API.
2. **Generates an image** — a high-quality, photo-realistic inspirational
   image using OpenAI's image API.
3. **Saves everything locally** in `posts/` (JSON) and `posts/images/`
   (PNG), so your website can display it.
4. **Posts to Facebook** — uploads the image with the caption to your Page.

## Setup (one-time)

### 1. Install Node.js
You need Node.js 18 or newer. Check with:
```
node -v
```

### 2. Install dependencies
```
cd daily-motivation-bot
npm install
```

### 3. Get your API keys

- **Anthropic (Claude) API key**: https://console.anthropic.com/settings/keys
- **OpenAI API key** (for images): https://platform.openai.com/api-keys
- **Facebook Page ID & Access Token**:
  1. Create a Facebook App at https://developers.facebook.com/apps
  2. Add the "Facebook Login" and request `pages_manage_posts` +
     `pages_read_engagement` permissions.
  3. Use the Graph API Explorer (https://developers.facebook.com/tools/explorer)
     to generate a **Page Access Token** for your specific Page (not a user token).
  4. Exchange it for a **long-lived token** (lasts ~60 days) using Facebook's
     token debug/exchange tool, or set up a refresh flow — otherwise you'll
     need to regenerate it every 60 days.
  5. Your Page ID is under Page Settings > About, or via the Graph API Explorer.

### 4. Configure your secrets
```
cp .env.example .env
```
Then open `.env` and paste in your real keys.

### 5. Test it manually
```
npm start
```
You should see console logs for each step, and a new post should appear on
your Facebook Page.

## Automating it to run every day

Pick ONE of these:

### Option A: Cron job (if you have your own server/VPS)
```
crontab -e
```
Add this line to run it every day at 9:00 AM server time:
```
0 9 * * * cd /full/path/to/daily-motivation-bot && /usr/bin/node daily-post.js >> daily-post.log 2>&1
```

### Option B: GitHub Actions (free, no server needed)
Create `.github/workflows/daily-post.yml` in your repo:
```yaml
name: Daily Motivation Post
on:
  schedule:
    - cron: "0 13 * * *"   # 13:00 UTC daily — adjust for your timezone
  workflow_dispatch: {}      # lets you also trigger it manually

jobs:
  post:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 18
      - run: cd daily-motivation-bot && npm install
      - run: cd daily-motivation-bot && node daily-post.js
        env:
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
          OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
          FB_PAGE_ID: ${{ secrets.FB_PAGE_ID }}
          FB_PAGE_ACCESS_TOKEN: ${{ secrets.FB_PAGE_ACCESS_TOKEN }}
```
Add each secret under your repo's Settings > Secrets and variables > Actions.
Committing the generated `posts/` folder back to the repo is optional — you
could add a commit step if you want your site to rebuild from it automatically.

### Option C: A scheduling service (Vercel Cron, Render Cron Jobs, etc.)
Most hosting platforms with a "Cron Jobs" feature can just run
`node daily-post.js` on a schedule — point it at this script and set the
same environment variables in their dashboard.

## Notes on quality & SEO

- The Claude prompt asks for a punchy, sub-60-character title and a
  meta description under 155 characters — the two things Google cares
  about most for SEO snippets.
- The image prompt explicitly asks for no text/words baked into the image,
  since AI-generated text in images is usually garbled and hurts quality.
- Consider adding the generated `metaDescription` and `slug` fields into
  your site's `<head>` meta tags and URL structure when you render each post.

## Costs to expect

- Claude API: a few cents per article (short text generation).
- OpenAI image generation (gpt-image-1, 1024x1024, high quality): roughly
  $0.02–$0.19 per image depending on current pricing — check
  https://platform.openai.com/docs/pricing for current rates.
- Facebook Graph API: free.

## Troubleshooting

- **"Missing required environment variables"** — you forgot to fill in `.env`.
- **Facebook API error about permissions** — your access token doesn't have
  `pages_manage_posts`, or it expired (tokens need periodic renewal).
- **Image looks low quality** — try making `imagePrompt` more specific in
  the Claude prompt, or bump `size` to `"1536x1024"` in `generateImage()`.
