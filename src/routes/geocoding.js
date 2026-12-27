const express = require("express");
const nodeFetch = require("node-fetch");

const router = express.Router();
const cache = new Map();
let lastRequestAt = 0;

const waitForNominatimSlot = async () => {
  const waitMs = Math.max(0, 1100 - (Date.now() - lastRequestAt));
  if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
  lastRequestAt = Date.now();
};

router.get("/search", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (q.length < 3) return res.json([]);
    const cacheKey = `search:${q}`;
    if (cache.has(cacheKey)) return res.json(cache.get(cacheKey));

    await waitForNominatimSlot();
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", q);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "fa");
    url.searchParams.set("countrycodes", "ir");
    url.searchParams.set("limit", "8");

    const response = await nodeFetch(url.toString(), {
      headers: {
        "User-Agent": "OnlineShopCheckout/1.0",
        "Referer": process.env.API_URL || "http://localhost:5000",
      },
    });
    if (!response.ok) return res.status(response.status).json({ message: "جستجوی آدرس ناموفق بود." });
    const results = await response.json();
    cache.set(cacheKey, results);
    return res.json(results);
  } catch {
    return res.status(502).json({ message: "سرویس نقشه در دسترس نیست." });
  }
});

router.get("/reverse", async (req, res) => {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return res.status(400).json({ message: "مختصات نقشه نامعتبر است." });
    }
    const cacheKey = `reverse:${lat.toFixed(5)}:${lon.toFixed(5)}`;
    if (cache.has(cacheKey)) return res.json(cache.get(cacheKey));

    await waitForNominatimSlot();
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lon));
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "fa");
    url.searchParams.set("zoom", "18");

    const response = await nodeFetch(url.toString(), {
      headers: {
        "User-Agent": "OnlineShopCheckout/1.0",
        "Referer": process.env.API_URL || "http://localhost:5000",
      },
    });
    if (!response.ok) return res.status(response.status).json({ message: "دریافت آدرس ناموفق بود." });
    const result = await response.json();
    cache.set(cacheKey, result);
    return res.json(result);
  } catch {
    return res.status(502).json({ message: "سرویس نقشه در دسترس نیست." });
  }
});

module.exports = router;
