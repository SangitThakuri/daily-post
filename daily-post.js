/**
 * daily-post.js
 * -----------------------------------------------------------------------
 * A beginner-friendly script that automates ONE daily motivational post:
 *
 *   1. Generate the article text (title, body, SEO meta, hashtags)
 *      using the Anthropic Claude API.
 *   2. Generate a high-quality image for the post using the OpenAI
 *      Images API (gpt-image-1).
 *   3. Save the article + image locally as a JSON file + PNG, so your
 *      website can read it and rebuild/display it (works with almost
 *      any static site generator or simple Node/Express site).
 *   4. Post the image + caption to your Facebook Page using the
 *      Facebook Graph API.
 *
 * HOW TO RUN IT ONCE MANUALLY:
 *   node daily-post.js
 *
 * HOW TO RUN IT AUTOMATICALLY EVERY DAY:
 *   See the README.md in this folder for 3 easy options
 *   (cron, GitHub Actions, or a simple always-on server).
 * -----------------------------------------------------------------------
 */

// ---- 1. Load environment variables from a .env file -------------------
// This keeps your secret API keys OUT of your code (very important!).
require("dotenv").config();

const fs = require("fs");
const path = require("path");

// ---- 2. Read secrets & config from environment variables --------------
const {
  ANTHROPIC_API_KEY,      // from console.anthropic.com
  OPENAI_API_KEY,         // from platform.openai.com
  FB_PAGE_ID,             // your Facebook Page's numeric ID
  FB_PAGE_ACCESS_TOKEN,   // a long-lived Page Access Token
} = process.env;

// Where generated posts get saved — directly inside site/posts, so the
// website in ./site can read them with no extra copying step.
const POSTS_DIR = path.join(__dirname, "site", "posts");
const IMAGES_DIR = path.join(__dirname, "site", "posts", "images");

// Make sure the folders exist
fs.mkdirSync(POSTS_DIR, { recursive: true });
fs.mkdirSync(IMAGES_DIR, { recursive: true });

// -------------------------------------------------------------------------
// STEP 1: Generate the article text with Claude
// -------------------------------------------------------------------------
async function generateArticle() {
  console.log("📝 Generating today's motivational article with Claude...");

  const prompt = `Write ONE short, original, high-quality motivational blog post for today.

Return ONLY valid JSON (no markdown fences, no extra text) with this exact shape:
{
  "title": "a punchy, SEO-friendly title, under 60 characters",
  "slug": "a-url-safe-slug-like-this",
  "metaDescription": "an SEO meta description, under 155 characters",
  "body": "the full article body in 3-5 short paragraphs, plain text with \\n\\n between paragraphs",
  "facebookCaption": "a short, engaging caption for a Facebook post version of this, under 400 characters, can include 2-4 relevant hashtags at the end",
  "imagePrompt": "a detailed prompt describing a beautiful, high-quality, inspirational photo-realistic image that matches the theme of this post (no text/words in the image)"
}`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1500,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!response.ok) {
    throw new Error(`Claude API error: ${response.status} ${await response.text()}`);
  }

  const data = await response.json();
  const rawText = data.content.map((block) => block.text || "").join("");

  // Strip any accidental ```json fences before parsing
  const cleaned = rawText.replace(/```json|```/g, "").trim();
  return JSON.parse(cleaned);
}

// -------------------------------------------------------------------------
// STEP 2: Generate a high-quality image with OpenAI's image API
// -------------------------------------------------------------------------
async function generateImage(imagePrompt, slug) {
  console.log("🎨 Generating image with OpenAI...");

  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-image-1",
      prompt: imagePrompt,
      size: "1024x1024",
      quality: "high",
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI Image API error: ${response.status} ${await response.text()}`);
  }

  const data = await response.json();
  const base64Image = data.data[0].b64_json;

  const imagePath = path.join(IMAGES_DIR, `${slug}.png`);
  fs.writeFileSync(imagePath, Buffer.from(base64Image, "base64"));

  console.log(`✅ Image saved to ${imagePath}`);
  return imagePath;
}

// -------------------------------------------------------------------------
// STEP 3: Save the article + image reference as JSON (for your website)
// -------------------------------------------------------------------------
function saveArticle(article, imagePath) {
  const record = {
    title: article.title,
    slug: article.slug,
    metaDescription: article.metaDescription,
    body: article.body,
    imageFile: path.basename(imagePath),
    publishedAt: new Date().toISOString(),
  };

  const jsonPath = path.join(POSTS_DIR, `${article.slug}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(record, null, 2));

  console.log(`✅ Article saved to ${jsonPath}`);
  updateManifest(record);
  return jsonPath;
}

// -------------------------------------------------------------------------
// Keeps posts/manifest.json up to date — a lightweight index the website
// reads to know which posts exist, without needing a database or server.
// -------------------------------------------------------------------------
function updateManifest(newRecord) {
  const manifestPath = path.join(POSTS_DIR, "manifest.json");

  let manifest = [];
  if (fs.existsSync(manifestPath)) {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  }

  // Remove any existing entry with the same slug (in case of a re-run), then add the new one
  manifest = manifest.filter((p) => p.slug !== newRecord.slug);
  manifest.push({
    title: newRecord.title,
    slug: newRecord.slug,
    metaDescription: newRecord.metaDescription,
    imageFile: newRecord.imageFile,
    publishedAt: newRecord.publishedAt,
  });

  // Newest first
  manifest.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`✅ Manifest updated (${manifest.length} total posts)`);
}


// -------------------------------------------------------------------------
// STEP 4: Post the image + caption to your Facebook Page
// -------------------------------------------------------------------------
async function postToFacebook(imagePath, caption) {
  console.log("📤 Posting to Facebook...");

  // Facebook's photo-upload endpoint accepts multipart form data.
  const form = new FormData();
  form.append("caption", caption);
  form.append("access_token", FB_PAGE_ACCESS_TOKEN);
  form.append(
    "source",
    new Blob([fs.readFileSync(imagePath)]),
    path.basename(imagePath)
  );

  const response = await fetch(
    `https://graph.facebook.com/v20.0/${FB_PAGE_ID}/photos`,
    { method: "POST", body: form }
  );

  const result = await response.json();

  if (!response.ok) {
    throw new Error(`Facebook API error: ${JSON.stringify(result)}`);
  }

  console.log(`✅ Posted to Facebook! Post ID: ${result.post_id || result.id}`);
  return result;
}

// -------------------------------------------------------------------------
// MAIN: run all four steps in order
// -------------------------------------------------------------------------
async function main() {
  try {
    // Basic sanity check so beginners get a clear error instead of a crash
    const required = {
      ANTHROPIC_API_KEY,
      OPENAI_API_KEY,
      FB_PAGE_ID,
      FB_PAGE_ACCESS_TOKEN,
    };
    const missing = Object.entries(required)
      .filter(([, v]) => !v)
      .map(([k]) => k);

    if (missing.length > 0) {
      console.error(
        `❌ Missing required environment variables: ${missing.join(", ")}\n` +
          `   Copy .env.example to .env and fill these in first.`
      );
      process.exit(1);
    }

    const article = await generateArticle();
    const imagePath = await generateImage(article.imagePrompt, article.slug);
    saveArticle(article, imagePath);
    await postToFacebook(imagePath, article.facebookCaption);

    console.log("\n🎉 Done! Today's motivational post is live.");
  } catch (err) {
    console.error("❌ Something went wrong:", err.message);
    process.exit(1);
  }
}

main();
