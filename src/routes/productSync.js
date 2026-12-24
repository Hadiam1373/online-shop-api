const express = require("express");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");

const router = express.Router();

router.post("/import", (req, res) => {
  const secret = process.env.SCRAPER_SYNC_SECRET;
  if (!secret || req.get("X-Scraper-Secret") !== secret) {
    return res.status(401).json({ message: "اسکریپ جمع‌آوری محصولات مجاز نیست." });
  }

  if (!req.body || !Array.isArray(req.body.products)) {
    return res.status(400).json({ message: "داده محصولات معتبر نیست." });
  }

  const payloadPath = path.join(os.tmpdir(), `scraper-sync-${process.pid}-${Date.now()}.json`);
  fs.writeFileSync(payloadPath, JSON.stringify({ products: req.body.products }), "utf8");

  execFile(
    process.execPath,
    [path.join("/app", "scripts", "sync-scraped-products.js"), payloadPath],
    { cwd: "/app", env: process.env, timeout: 300000, maxBuffer: 10 * 1024 * 1024 },
    (error, stdout, stderr) => {
      fs.rmSync(payloadPath, { force: true });
      if (error) {
        return res.status(500).json({
          message: "همگام‌سازی محصولات ناموفق بود.",
          output: `${stdout || ""}\n${stderr || ""}`.trim(),
        });
      }
      return res.json({ message: "محصولات همگام‌سازی شدند.", output: `${stdout || ""}\n${stderr || ""}`.trim() });
    },
  );
});

module.exports = router;
