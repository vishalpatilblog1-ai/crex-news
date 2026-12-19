import fetch from "node-fetch";

const USER_AGENTS = [
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
];

function randomUA() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchViaFallback(url) {
  const attempts = [];
  const key = process.env.SCRAPER_API_KEY; // optional paid proxy, India IP
  if (key) {
    attempts.push({
      name: "scraperapi",
      url: `https://api.scraperapi.com/?api_key=${encodeURIComponent(key)}&country_code=in&url=${encodeURIComponent(url)}`,
      headers: {},
    });
  }
  attempts.push({
    name: "jina",
    url: `https://r.jina.ai/${url}`,
    headers: { "X-Return-Format": "html" },
  });

  for (const a of attempts) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25000);
      const res = await fetch(a.url, {
        headers: a.headers,
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        console.warn(`⚠️ NDTV fallback ${a.name} status ${res.status}`);
        continue;
      }
      const html = await res.text();
      if (html && html.length > 2000) {
        console.log(`✅ NDTV fetched via ${a.name}`);
        return html;
      }
      console.warn(
        `⚠️ NDTV fallback ${a.name} short body (${html ? html.length : 0})`,
      );
    } catch (err) {
      // never log a.url, it can contain the API key
      console.warn(`⚠️ NDTV fallback ${a.name} failed: ${err.name}`);
    }
  }
  return null;
}

export async function fetchNDTVArticle(url) {
  const maxRetries = 3;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // Small random delay to avoid looking like a bot (300–900ms)
      if (attempt > 1) await sleep(300 * attempt + Math.random() * 400);

      const res = await fetch(url, {
        headers: {
          "User-Agent": randomUA(),
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
          "Accept-Language": "en-IN,en-GB;q=0.9,en-US;q=0.8,en;q=0.7",
          "Accept-Encoding": "gzip, deflate, br",
          Connection: "keep-alive",
          "Cache-Control": "max-age=0",
          "Sec-Fetch-Dest": "document",
          "Sec-Fetch-Mode": "navigate",
          "Sec-Fetch-Site": "none",
          "Sec-Fetch-User": "?1",
          "Upgrade-Insecure-Requests": "1",
          Referer: "https://www.ndtv.com/cricket",
          DNT: "1",
        },
        redirect: "follow",
      });

      if (res.status === 403) {
        console.warn(`⚠️ NDTV 403 on attempt ${attempt}/${maxRetries}`);
        if (attempt === maxRetries) {
          const html = await fetchViaFallback(url);
          if (html) return html;
          throw new Error(
            `Failed to fetch article after ${maxRetries} attempts: 403 Forbidden`,
          );
        }
        continue;
      }

      if (!res.ok) {
        throw new Error(`Failed to fetch article: ${res.status}`);
      }

      return await res.text();
    } catch (err) {
      if (attempt === maxRetries) throw err;
      console.warn(
        `⚠️ fetchNDTVArticle attempt ${attempt} failed: ${err.message}`,
      );
    }
  }
}
