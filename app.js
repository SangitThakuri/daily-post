/**
 * app.js — reads posts/manifest.json (written daily by daily-post.js)
 * and renders:
 *   1. The hero: today's (most recent) post, full text + image
 *   2. The day-ribbon: a scrollable strip of every past day
 *   3. The archive grid: full cards for older posts
 *
 * No build step, no framework, no database — just static JSON + images
 * that daily-post.js drops into the /posts folder each day.
 */

const APP = document.getElementById("app");
const POSTS_PATH = "posts/manifest.json";

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function renderEmptyState() {
  APP.innerHTML = `
    <div class="empty-state wrap">
      <h2>No posts yet</h2>
      <p>Run the daily bot once to generate your first post:</p>
      <p><code>node daily-post.js</code></p>
    </div>
  `;
}

function renderApp(manifest) {
  if (!manifest || manifest.length === 0) {
    renderEmptyState();
    return;
  }

  const [today, ...rest] = manifest;
  const archive = rest.slice(0, 9); // cap the grid; older posts still live in manifest.json

  // ---- Update SEO / social meta tags for today's post ----
  document.getElementById("page-title").textContent = `${today.title} — Daybreak`;
  document.getElementById("meta-description").setAttribute("content", today.metaDescription || "");
  document.getElementById("og-title").setAttribute("content", today.title);
  document.getElementById("og-description").setAttribute("content", today.metaDescription || "");
  document.getElementById("og-image").setAttribute("content", `posts/images/${today.imageFile}`);
  document.getElementById("canonical-link").setAttribute("href", `#${today.slug}`);
  document.getElementById("post-count").textContent = `${manifest.length} day${manifest.length === 1 ? "" : "s"} running`;

  // ---- Hero ----
  const heroHtml = `
    <section class="hero" id="${today.slug}">
      <div class="hero-grid">
        <div class="hero-text">
          <div class="hero-eyebrow">${formatDate(today.publishedAt)} · Today's thought</div>
          <h1 class="hero-title">${escapeHtml(today.title)}</h1>
          <div class="hero-body" id="today-body">Loading…</div>
        </div>
        <div class="hero-image">
          <img src="posts/images/${today.imageFile}" alt="${escapeHtml(today.title)}" />
        </div>
      </div>
    </section>
  `;

  // ---- Day ribbon (signature element) ----
  const ribbonChips = manifest
    .map((post, i) => {
      const isToday = i === 0;
      const dotColor = i % 2 === 0 ? "var(--coral)" : "var(--gold)";
      return `
        <button class="day-chip ${isToday ? "is-today" : ""}" data-slug="${post.slug}">
          <div class="chip-date"><span class="chip-dot" style="background:${dotColor}"></span>${formatDate(post.publishedAt)}</div>
          <div class="chip-title">${escapeHtml(post.title)}</div>
        </button>
      `;
    })
    .join("");

  const ribbonHtml = `
    <div class="wrap">
      <div class="day-ribbon-label">Every day so far</div>
      <div class="day-ribbon">${ribbonChips}</div>
    </div>
  `;

  // ---- Archive grid ----
  const archiveCards = archive
    .map(
      (post) => `
        <a class="archive-card" href="#${post.slug}" data-slug="${post.slug}">
          <img src="posts/images/${post.imageFile}" alt="${escapeHtml(post.title)}" loading="lazy" />
          <div class="archive-card-body">
            <div class="archive-card-date">${formatDate(post.publishedAt)}</div>
            <h3 class="archive-card-title">${escapeHtml(post.title)}</h3>
          </div>
        </a>
      `
    )
    .join("");

  const archiveHtml = archive.length
    ? `
      <div class="wrap">
        <div class="archive-label">Recent days</div>
        <div class="archive-grid">${archiveCards}</div>
      </div>
    `
    : "";

  APP.innerHTML = `<div class="wrap">${""}</div>`; // reset
  APP.innerHTML = heroHtml + ribbonHtml + archiveHtml;

  // Fetch and inject today's full body text (kept separate so the hero
  // can render instantly while the body text streams in)
  fetch(`posts/${today.slug}.json`)
    .then((r) => r.json())
    .then((full) => {
      const paragraphs = full.body
        .split("\n\n")
        .map((p) => `<p>${escapeHtml(p)}</p>`)
        .join("");
      document.getElementById("today-body").innerHTML = paragraphs;
    })
    .catch(() => {
      document.getElementById("today-body").innerHTML = "<p>Couldn't load today's full post.</p>";
    });

  // Day-ribbon chips scroll to / open the matching post
  document.querySelectorAll(".day-chip, .archive-card").forEach((el) => {
    el.addEventListener("click", (e) => {
      const slug = el.getAttribute("data-slug");
      if (slug === today.slug) {
        document.getElementById(today.slug).scrollIntoView({ behavior: "smooth" });
        e.preventDefault();
      }
      // Older posts: for a fuller build-out, this could route to a
      // dedicated /post/<slug>.html page. For now the hero always
      // shows the latest post, and older ones open in the same view
      // via their own JSON if you extend this further.
    });
  });
}

fetch(POSTS_PATH)
  .then((r) => {
    if (!r.ok) throw new Error("No manifest yet");
    return r.json();
  })
  .then(renderApp)
  .catch(() => renderEmptyState());
