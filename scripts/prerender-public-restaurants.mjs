import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadEnv } from "vite";

const siteUrl = "https://www.menusokone.com";
const outputDirectory = path.resolve("dist");
const env = loadEnv("production", process.cwd(), "");
const supabaseUrl = env.VITE_SUPABASE_URL;
const supabaseKey = env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Le pré-rendu SEO nécessite VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY dans l’environnement de build.",
  );
}

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const fetchTable = async (table, query = "") => {
  const response = await fetch(
    `${supabaseUrl.replace(/\/$/, "")}/rest/v1/${table}?${query}`,
    {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
    },
  );
  if (!response.ok) {
    throw new Error(
      `Lecture de ${table} pour le pré-rendu impossible (HTTP ${response.status}).`,
    );
  }
  return response.json();
};

const toInFilter = (values) => `in.(${values.join(",")})`;
const encodeImageUrl = (value) => {
  if (typeof value !== "string" || !/^https?:\/\//i.test(value)) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : "";
  } catch {
    return "";
  }
};

const restaurants = await fetchTable(
  "restaurants",
  new URLSearchParams({
    select: "id,name,status,is_suspended,phone,address,position,photo_url",
    is_suspended: "eq.false",
    order: "id.asc",
  }).toString(),
);
const publicRestaurants = restaurants.filter(
  (restaurant) => !restaurant.is_suspended,
);
const menuIds = [];
let menus = [];
let menuItems = [];
let menuDays = [];

if (publicRestaurants.length) {
  menus = await fetchTable(
    "menus",
    new URLSearchParams({
      select: "id,restaurant_id",
      is_active: "eq.true",
      restaurant_id: toInFilter(publicRestaurants.map((item) => item.id)),
    }).toString(),
  );
  menuIds.push(...menus.map((menu) => menu.id));

  if (menuIds.length) {
    const today = new Date().toISOString().slice(0, 10);
    [menuItems, menuDays] = await Promise.all([
      fetchTable(
        "menu_items",
        new URLSearchParams({
          select: "id,menu_id,name,description,price,image_url,is_available",
          menu_id: toInFilter(menuIds),
          order: "created_at.asc",
        }).toString(),
      ),
      fetchTable(
        "restaurant_menu_days",
        new URLSearchParams({
          select: "restaurant_id,menu_item_id",
          restaurant_id: toInFilter(publicRestaurants.map((item) => item.id)),
          menu_date: `eq.${today}`,
        }).toString(),
      ),
    ]);
  }
}

const menusByRestaurant = new Map(
  menus.map((menu) => [menu.restaurant_id, menu.id]),
);
const todayItemIdsByRestaurant = new Map();
for (const dayItem of menuDays) {
  const itemIds = todayItemIdsByRestaurant.get(dayItem.restaurant_id) ?? new Set();
  itemIds.add(dayItem.menu_item_id);
  todayItemIdsByRestaurant.set(dayItem.restaurant_id, itemIds);
}
const menuItemsByMenu = new Map();
for (const item of menuItems) {
  const items = menuItemsByMenu.get(item.menu_id) ?? [];
  items.push(item);
  menuItemsByMenu.set(item.menu_id, items);
}

const template = await readFile(path.join(outputDirectory, "index.html"), "utf8");
const generatedUrls = [`${siteUrl}/`];

for (const restaurant of publicRestaurants) {
  const slug = String(restaurant.id);
  const canonicalUrl = `${siteUrl}/restaurants/${slug}/`;
  const menuId = menusByRestaurant.get(restaurant.id);
  const todayIds = todayItemIdsByRestaurant.get(restaurant.id) ?? new Set();
  const todayDishes = (menuItemsByMenu.get(menuId) ?? [])
    .filter((item) => todayIds.has(item.id))
    .sort((left, right) => left.name.localeCompare(right.name, "fr"));
  const dishText = todayDishes
    .slice(0, 3)
    .map((dish) => dish.name)
    .join(", ");
  const description = dishText
    ? `Découvrez ${restaurant.name} à Sokone et son menu du jour : ${dishText}.`
    : `Découvrez le restaurant ${restaurant.name} à Sokone, son adresse et son menu du jour.`;
  const photoUrl = encodeImageUrl(restaurant.photo_url);
  const image = photoUrl || `${siteUrl}/open-graph-logo.png?v=2`;
  const statusLabel = restaurant.status === "Ouvert" ? "Ouvert" : "Fermé";
  const mapUrl =
    typeof restaurant.position === "string" &&
    /^https?:\/\/\S+$/i.test(restaurant.position.trim())
      ? restaurant.position.trim()
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          restaurant.position || restaurant.address || restaurant.name,
        )}`;
  const telephone = String(restaurant.phone ?? "").split(/[\\/;,]+/)[0].trim();
  const schema = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: restaurant.name,
    url: canonicalUrl,
    image,
    address: {
      "@type": "PostalAddress",
      streetAddress: restaurant.address || undefined,
      addressLocality: "Sokone",
      addressCountry: "SN",
    },
    ...(telephone ? { telephone } : {}),
  };
  const jsonLd = JSON.stringify(schema).replace(/</g, "\\u003c");
  const renderedDishes = todayDishes.length
    ? todayDishes
        .map(
          (dish) => `<li class="dish">
            <div>
              <h3>${escapeHtml(dish.name)}</h3>
              ${dish.description ? `<p>${escapeHtml(dish.description)}</p>` : ""}
            </div>
            <span class="price">${Number(dish.price).toLocaleString("fr-FR")} FCFA</span>
            <span class="availability">${dish.is_available ? "Disponible" : "Indisponible"}</span>
          </li>`,
        )
        .join("")
    : '<li class="empty">Le restaurant n’a pas encore publié de menu du jour.</li>';
  let restaurantPage = template
    .replace(/<script type="module" crossorigin src="[^"]+"><\/script>/, "")
    .replace(/\s*<link rel="stylesheet" crossorigin href="[^"]+">/, "")
    .replace(
      /<title>[\s\S]*?<\/title>/,
      `<title>${escapeHtml(restaurant.name)} – Menu du jour à Sokone | Menu Restaurant Sokone</title>`,
    )
    .replace(
      /<meta name="description" content="[^"]*" \/>/,
      `<meta name="description" content="${escapeHtml(description)}" />`,
    )
    .replace(
      /<link rel="canonical" href="[^"]*" \/>/,
      `<link rel="canonical" href="${canonicalUrl}" />`,
    )
    .replace(
      /<meta property="og:url" content="[^"]*" \/>/,
      `<meta property="og:url" content="${canonicalUrl}" />`,
    )
    .replace(
      /<meta property="og:title" content="[^"]*" \/>/,
      `<meta property="og:title" content="${escapeHtml(restaurant.name)} – Menu du jour à Sokone" />`,
    )
    .replace(
      /<meta property="og:description" content="[^"]*" \/>/,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
    )
    .replace(
      /<meta property="og:image" content="[^"]*" \/>/,
      `<meta property="og:image" content="${escapeHtml(image)}" />`,
    )
    .replace(
      /<meta property="og:image:secure_url" content="[^"]*" \/>/,
      `<meta property="og:image:secure_url" content="${escapeHtml(image)}" />`,
    )
    .replace(
      /<meta property="og:image:alt" content="[^"]*" \/>/,
      `<meta property="og:image:alt" content="${escapeHtml(`Menu du jour de ${restaurant.name} à Sokone`)}" />`,
    )
    .replace(
      /<meta name="twitter:title" content="[^"]*" \/>/,
      `<meta name="twitter:title" content="${escapeHtml(restaurant.name)} – Menu du jour à Sokone" />`,
    )
    .replace(
      /<meta name="twitter:description" content="[^"]*" \/>/,
      `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    )
    .replace(
      /<meta name="twitter:image" content="[^"]*" \/>/,
      `<meta name="twitter:image" content="${escapeHtml(image)}" />`,
    )
    .replace(
      "</head>",
      `<script type="application/ld+json">${jsonLd}</script>\n  </head>`,
    )
    .replace(
      '<div id="root"></div>',
      `<div id="root">
      <main class="restaurant-seo-page">
        <header class="seo-header">
          <a href="/" class="seo-brand"><img src="/open-graph-logo.png" alt="" /><span>MENU RESTAURANT SOKONE</span></a>
        </header>
        <article class="seo-content">
          <p class="eyebrow">RESTAURANT À SOKONE</p>
          <h1>${escapeHtml(restaurant.name)}</h1>
          <p class="description">${escapeHtml(description)}</p>
          <div class="restaurant-meta">
            <span class="status ${restaurant.status === "Ouvert" ? "open" : "closed"}">${statusLabel}</span>
            ${restaurant.address ? `<a href="${escapeHtml(mapUrl)}" target="_blank" rel="noreferrer">${escapeHtml(restaurant.address)} · Voir sur la carte</a>` : ""}
            ${telephone ? `<a href="tel:${escapeHtml(telephone.replace(/[^\d+]/g, ""))}">Appeler le restaurant</a>` : ""}
          </div>
          <section aria-labelledby="daily-menu-title" id="menu">
            <h2 id="daily-menu-title">Menu du jour</h2>
            <ul class="dish-list">${renderedDishes}</ul>
          </section>
          <a class="menu-action" href="/?restaurant_id=${restaurant.id}">Ouvrir le menu et commander</a>
          <a class="back-link" href="/">Découvrir tous les restaurants de Sokone</a>
        </article>
        <footer class="seo-footer">© ${new Date().getFullYear()} Menu Restaurant Sokone · Développé par Lamine Fall</footer>
      </main>
      <style>
        *{box-sizing:border-box}body{margin:0;background:#fff8f1;color:#34251d;font-family:Arial,sans-serif}
        .restaurant-seo-page{min-height:100vh;display:flex;flex-direction:column}
        .seo-header{padding:18px max(20px,calc((100vw - 980px)/2));background:#fff;border-bottom:1px solid #f1e4d7}
        .seo-brand{display:inline-flex;align-items:center;gap:10px;color:#422b1f;font-weight:800;font-size:13px;text-decoration:none;letter-spacing:.04em}
        .seo-brand img{width:36px;height:36px;object-fit:contain}
        .seo-content{width:min(760px,calc(100% - 32px));margin:48px auto;padding:clamp(20px,5vw,40px);border:1px solid #f0dfd0;border-radius:20px;background:#fff;box-shadow:0 12px 35px rgba(67,40,20,.06)}
        .eyebrow{margin:0 0 10px;color:#bd5d2c;font-size:11px;font-weight:700;letter-spacing:.12em}
        h1{margin:0;color:#302118;font-size:clamp(28px,6vw,42px);line-height:1.15}
        .description{color:#716253;line-height:1.65}
        .restaurant-meta{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:20px 0 28px}
        .restaurant-meta a{color:#8f4b24;font-size:13px;text-decoration:none}
        .status{padding:6px 10px;border-radius:999px;font-size:11px;font-weight:700}.status.open{color:#18794e;background:#eaf8ef}.status.closed{color:#64748b;background:#eef2f7}
        h2{margin:0 0 12px;font-size:20px}.dish-list{display:grid;gap:10px;margin:0;padding:0;list-style:none}
        .dish{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 14px;padding:14px;border:1px solid #f0e9e1;border-radius:12px;background:#fffdfa}
        .dish h3{margin:0;font-size:15px}.dish p{margin:5px 0 0;color:#85786b;font-size:12px;line-height:1.5}
        .price{color:#bd5d2c;font-weight:700;font-size:13px}.availability{grid-column:1/-1;color:#65756b;font-size:11px}
        .empty{padding:16px;border:1px solid #f0e9e1;border-radius:12px;color:#766a5e;font-size:13px}
        .menu-action{display:block;margin-top:22px;padding:13px 18px;border-radius:12px;color:#fff;text-align:center;text-decoration:none;font-weight:700;background:linear-gradient(135deg,#ed873d,#cf5d2b)}
        .back-link{display:block;margin-top:16px;color:#8f4b24;text-align:center;font-size:13px}
        .seo-footer{margin-top:auto;padding:20px;color:#75685b;text-align:center;font-size:12px;border-top:1px solid #f1e4d7;background:#fff}
        @media(max-width:520px){.seo-content{margin:22px auto}.restaurant-meta{align-items:flex-start;flex-direction:column}}
      </style>`,
    );
  if (photoUrl) {
    restaurantPage = restaurantPage.replace(
      /\s*<meta property="og:image:(?:width|height)" content="\d+" \/>/g,
      "",
    );
  }
  const analyticsConfig = JSON.stringify({
    supabaseUrl,
    supabaseKey,
    restaurantId: restaurant.id,
  }).replace(/</g, "\\u003c");
  restaurantPage = restaurantPage.replace(
    "</body>",
    `<script>
      (() => {
        const config = ${analyticsConfig};
        let activeSince = document.visibilityState === "visible" ? Date.now() : null;
        let pendingSeconds = 0;
        let sending = false;
        const flush = async () => {
          if (activeSince !== null) {
            const elapsed = Math.floor((Date.now() - activeSince) / 1000);
            if (elapsed > 0) {
              pendingSeconds += elapsed;
              activeSince += elapsed * 1000;
            }
          }
          if (sending || pendingSeconds < 1) return;
          const duration = Math.min(pendingSeconds, 60);
          pendingSeconds -= duration;
          sending = true;
          try {
            const response = await fetch(config.supabaseUrl + "/rest/v1/rpc/record_public_page_time", {
              method: "POST",
              headers: {
                apikey: config.supabaseKey,
                Authorization: "Bearer " + config.supabaseKey,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                p_page_key: "restaurant_menu",
                p_restaurant_id: config.restaurantId,
                p_duration_seconds: duration,
              }),
              keepalive: true,
            });
            if (!response.ok) throw new Error("HTTP " + response.status);
          } catch (error) {
            pendingSeconds += duration;
            console.error("Impossible d’enregistrer le temps de consultation.", error);
          } finally {
            sending = false;
          }
        };
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") {
            if (activeSince === null) activeSince = Date.now();
          } else {
            void flush();
            activeSince = null;
          }
        });
        window.addEventListener("pagehide", () => void flush());
        window.setInterval(() => void flush(), 30000);
      })();
    </script>
    </body>`,
  );
  const outputPath = path.join(
    outputDirectory,
    "restaurants",
    slug,
    "index.html",
  );
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, restaurantPage);
  generatedUrls.push(canonicalUrl);
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${generatedUrls
  .map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`)
  .join("\n")}\n</urlset>\n`;
await writeFile(path.join(outputDirectory, "sitemap.xml"), sitemap);
console.log(
  `SEO pré-rendu : ${publicRestaurants.length} fiche(s) restaurant, ${generatedUrls.length} URL(s) dans le sitemap.`,
);
