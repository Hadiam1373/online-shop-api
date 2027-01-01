"""
Daily product scraper for appbthc.ir.

Run directly:
    python scrape_prices_full.py

By default every run refreshes the list and product details. Use --keep-caches
to resume or reuse the previous cache.
"""
import argparse
import json
import os
import re
import subprocess
import time
from pathlib import Path

from playwright.sync_api import sync_playwright


URL = "https://appbthc.ir/search/group-%D9%82%D8%B7%D8%B9%D8%A7%D8%AA-%D9%BE%DA%A9%DB%8C%D8%AC"

HEADLESS = True
BROWSER_CHANNEL = "chrome"
PROXY = None

LIST_ITEM_SELECTOR = ".searchPage__productListItemContainer--vertical"
SCROLL_PAUSE = 1.8
MAX_IDLE_ROUNDS = 6
MAX_SCROLLS = 3000

LIMIT_PRODUCTS = None
DETAIL_DELAY = 1.0
SAVE_EVERY = 20

BRAND_SELECTOR = ".productPage__simpleInfoActionBrandLink"
DESCRIPTION_SELECTOR = ".productPage__simpleInfoDescription"
CATEGORY_SELECTOR = ".productPage__simpleInfoGroupLink"
ORIGINAL_PRICE_SELECTOR = ".productPage__simpleBiggesPriceLineThrough"
DISCOUNT_PRICE_SELECTOR = ".productPage__simpleDiscountPrice"
DISCOUNT_PERCENTAGE_SELECTOR = ".productPage__simpleDiscountPercentage"

NAME_BAD_CHARS = "/\\|*#@~^<>{}[]=_" 

SCRAPER_CACHE_DIR = os.getenv("SCRAPER_CACHE_DIR")
if SCRAPER_CACHE_DIR:
    scraper_cache_dir = Path(SCRAPER_CACHE_DIR)
    scraper_cache_dir.mkdir(parents=True, exist_ok=True)
    LIST_CACHE = str(scraper_cache_dir / "list_cache.json")
    DETAIL_CACHE = str(scraper_cache_dir / "details_cache.json")
    LOG_FILE = str(scraper_cache_dir / "scrape_log.txt")
else:
    LIST_CACHE = "list_cache.json"
    DETAIL_CACHE = "details_cache.json"
    LOG_FILE = "scrape_log.txt"
DATABASE_SYNC_SCRIPT = Path(__file__).resolve().parent / "online-shop" / "scripts" / "sync-scraped-products.js"
DATABASE_PROJECT_DIR = DATABASE_SYNC_SCRIPT.parent.parent

PERSIAN_DIGITS = str.maketrans(
    "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩",
    "01234567890123456789",
)

LIST_JS = """
(items) => items.map(el => {
  const a = el.querySelector('a');
  const name = el.querySelector('h4');
  const price = el.querySelector('.searchPage__productItemDetailPrice--vertical');
  const img = el.querySelector('img');
  return {
    product_id: a ? (a.id || '') : '',
    name: name ? name.textContent.trim() : '',
    price_text: price ? price.textContent.trim() : '',
    url: a ? a.href : '',
    image: img ? (img.currentSrc || img.src) : '',
  };
})
"""

DETAIL_JS = """
({brandSel, descSel, categorySel, originalPriceSel, discountPriceSel, discountPercentageSel}) => {
  const txt = s => {
    const el = document.querySelector(s);
    return el ? el.innerText : '';
  };
  const categoryText = txt(categorySel).replace(/^دسته\\s+بندی\\s*:\\s*/, '').trim();
  return {
    brand: txt(brandSel),
    description: txt(descSel),
    category: categoryText,
    original_price: txt(originalPriceSel),
    discount_price: txt(discountPriceSel),
    discount_percentage: txt(discountPercentageSel),
  };
}
"""


def log(message):
    line = f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {message}"
    print(line, flush=True)
    with open(LOG_FILE, "a", encoding="utf-8") as log_file:
        log_file.write(line + "\n")


def clean_price(text):
    digits = re.sub(r"[^\d]", "", (text or "").translate(PERSIAN_DIGITS))
    return int(digits) if digits else None


def clean_text(text):
    text = (text or "").replace("\xa0", " ")
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.splitlines()]
    return "\n".join(ln for ln in lines if ln)


def clean_name(name):
    name = (name or "").replace("\xa0", " ")
    for ch in NAME_BAD_CHARS:
        name = name.replace(ch, " ")
    return re.sub(r"\s+", " ", name).strip()


def load_json(path, default):
    if os.path.exists(path):
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    return default


def save_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)


def launch_browser(playwright):
    kwargs = {"headless": HEADLESS}
    executable_path = os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE")
    if executable_path:
        kwargs["executable_path"] = executable_path
    elif BROWSER_CHANNEL:
        kwargs["channel"] = BROWSER_CHANNEL
    if PROXY:
        kwargs["proxy"] = PROXY
    return playwright.chromium.launch(**kwargs)


def collect_list(browser, keep_caches):
    if keep_caches:
        cached = load_json(LIST_CACHE, None)
        if cached:
            log(f"Loaded product list from cache: {len(cached)} products")
            return cached

    context = browser.new_context(locale="fa-IR", viewport={"width": 1366, "height": 900})
    page = context.new_page()
    for attempt in range(3):
        try:
            page.goto(URL, wait_until="domcontentloaded", timeout=60000)
            break
        except Exception as error:
            log(f"[list retry {attempt + 1}/3] {error}")
            if attempt == 2:
                context.close()
                raise
            time.sleep(5)
    page.wait_for_selector(LIST_ITEM_SELECTOR, timeout=30000)

    seen, idle = {}, 0
    for i in range(MAX_SCROLLS):
        items = page.eval_on_selector_all(LIST_ITEM_SELECTOR, LIST_JS)
        before = len(seen)
        for item in items:
            key = item["product_id"] or item["url"] or item["name"]
            if key and key not in seen:
                seen[key] = item

        idle = idle + 1 if len(seen) == before else 0
        log(f"[scroll {i + 1}] total products: {len(seen)} (idle rounds: {idle})")
        if idle >= MAX_IDLE_ROUNDS:
            log("No new products after several scrolls, list is complete.")
            break

        page.mouse.wheel(0, 4000)
        page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
        try:
            page.wait_for_load_state("networkidle", timeout=5000)
        except Exception:
            pass
        time.sleep(SCROLL_PAUSE)

    context.close()
    rows = list(seen.values())
    save_json(LIST_CACHE, rows)
    return rows


def scrape_detail(page, url):
    for attempt in range(3):
        try:
            page.goto(url, wait_until="domcontentloaded", timeout=45000)
            page.wait_for_selector("h1", timeout=20000)
            return page.evaluate(
                DETAIL_JS,
                {
                    "brandSel": BRAND_SELECTOR,
                    "descSel": DESCRIPTION_SELECTOR,
                    "categorySel": CATEGORY_SELECTOR,
                    "originalPriceSel": ORIGINAL_PRICE_SELECTOR,
                    "discountPriceSel": DISCOUNT_PRICE_SELECTOR,
                    "discountPercentageSel": DISCOUNT_PERCENTAGE_SELECTOR,
                },
            )
        except Exception as error:
            log(f"[retry {attempt + 1}/3] {error}")
            time.sleep(2)
    log(f"[!] Failed to load product page, skipping: {url}")
    return None


def collect_details(browser, rows, keep_caches):
    cache = load_json(DETAIL_CACHE, {}) if keep_caches else {}
    todo = [row for row in rows if row["url"] and row["url"] not in cache]
    if LIMIT_PRODUCTS:
        todo = todo[:LIMIT_PRODUCTS]
    log(f"Product details: {len(cache)} cached, {len(todo)} to fetch")

    context = browser.new_context(locale="fa-IR", viewport={"width": 1366, "height": 900})
    page = context.new_page()
    page.route(
        "**/*",
        lambda route: route.abort()
        if route.request.resource_type in ("image", "font", "media")
        else route.continue_(),
    )

    for number, row in enumerate(todo, 1):
        log(f"[{number}/{len(todo)}] Fetching: {row['name'][:60]}")
        detail = scrape_detail(page, row["url"])
        if detail is not None:
            cache[row["url"]] = detail
        if number % SAVE_EVERY == 0:
            save_json(DETAIL_CACHE, cache)
            log(f"Progress saved to {DETAIL_CACHE}")
        time.sleep(DETAIL_DELAY)

    save_json(DETAIL_CACHE, cache)
    context.close()
    return cache


def build_database_rows(rows, details):
    output = []
    for row in rows:
        detail = details.get(row["url"], {})
        list_price = clean_price(row["price_text"])
        original_price = clean_price(detail.get("original_price")) or list_price
        discount_price = clean_price(detail.get("discount_price"))
        category_text = clean_text(detail.get("category"))
        output.append(
            {
                "product_id": row["product_id"],
                "name": clean_name(row["name"]),
                "price": original_price,
                "original_price": original_price,
                "discount_price": discount_price,
                "discount_percentage": clean_text(detail.get("discount_percentage")) or None,
                "brand": clean_text(detail.get("brand")),
                "description": clean_text(detail.get("description")),
                "category": category_text or None,
                "url": row["url"],
                "image": row["image"],
            }
        )
    return output


def sync_database(products):
    api_url = os.getenv("SCRAPER_SYNC_API_URL")
    if api_url:
        import urllib.request
        payload = json.dumps({"products": products}, ensure_ascii=False).encode("utf-8")
        request = urllib.request.Request(
            api_url,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "X-Scraper-Secret": os.getenv("SCRAPER_SYNC_SECRET", ""),
            },
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=300) as response:
            result = response.read().decode("utf-8")
            print(result)
        log("Database sync completed through API")
        return

    if not DATABASE_SYNC_SCRIPT.exists():
        raise RuntimeError(f"Database sync script not found: {DATABASE_SYNC_SCRIPT}")

    payload_path = DATABASE_PROJECT_DIR / ".scraper_sync_payload.json"
    payload_path.write_text(
        json.dumps({"products": products}, ensure_ascii=False),
        encoding="utf-8",
    )
    try:
        result = subprocess.run(
            ["node", str(DATABASE_SYNC_SCRIPT), str(payload_path)],
            cwd=str(DATABASE_PROJECT_DIR),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if result.stdout:
            print(result.stdout.strip())
        if result.stderr:
            print(result.stderr.strip(), flush=True)
        if result.returncode != 0:
            raise RuntimeError(f"Database sync failed with exit code {result.returncode}")
    finally:
        payload_path.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--keep-caches",
        action="store_true",
        help="Reuse cached list and details instead of refreshing everything",
    )
    args = parser.parse_args()

    with sync_playwright() as playwright:
        browser = launch_browser(playwright)
        rows = collect_list(browser, args.keep_caches)
        if not rows:
            log("No products found. Check the URL and selectors.")
            return 1
        details = collect_details(browser, rows, args.keep_caches)
        browser.close()

    products = build_database_rows(rows, details)
    sync_database(products)
    log("Daily update completed successfully")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
