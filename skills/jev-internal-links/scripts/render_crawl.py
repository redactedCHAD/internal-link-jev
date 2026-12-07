#!/usr/bin/env python3
"""Crawl JavaScript-rendered pages from a URL or local sitemap with Playwright."""
import asyncio
import json
import sys

from playwright.async_api import async_playwright

from _env import WORKDIR
from crawl import parse, sitemap_urls

if len(sys.argv) < 2:
    sys.exit("usage: python render_crawl.py <sitemap URL or local XML file>")

OUT = WORKDIR / "data" / "pages.json"


async def main():
    urls = list(dict.fromkeys(sitemap_urls(sys.argv[1])))
    print(f"sitemap: {len(urls)} urls (rendered)", flush=True)
    sem = asyncio.Semaphore(4)
    results = [None] * len(urls)

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(channel="chrome", headless=True)
        context = await browser.new_context()

        async def visit(index, url):
            async with sem:
                page = await context.new_page()
                try:
                    response = await page.goto(url, wait_until="domcontentloaded", timeout=60000)
                    if response is None or response.status != 200:
                        raise RuntimeError(f"HTTP {response.status if response else 'no response'}")
                    try:
                        await page.wait_for_function(
                            "document.title.trim().length > 0 && "
                            "document.querySelector('h1') && "
                            "document.querySelectorAll('p').length > 3",
                            timeout=30000,
                        )
                    except Exception:
                        # A listing or team page may genuinely have very few paragraphs.
                        pass
                    data = parse(url, await page.content())
                    if data["word_count"] == 0 and any(part in url for part in ("/city/", "/services/", "/blog/")):
                        await page.wait_for_timeout(5000)
                        data = parse(url, await page.content())
                    results[index] = data
                except Exception as exc:
                    results[index] = {"url": url, "error": str(exc).splitlines()[0]}
                finally:
                    await page.close()
                if (index + 1) % 10 == 0 or index + 1 == len(urls):
                    print(f"  {index + 1}/{len(urls)}", flush=True)

        await asyncio.gather(*(visit(i, u) for i, u in enumerate(urls)))
        await browser.close()

    ok = [page for page in results if "error" not in page]
    bad = [page for page in results if "error" in page]
    inbound = {page["canon"]: 0 for page in ok}
    for page in ok:
        for target in page["outlinks"]:
            if target in inbound and target != page["canon"]:
                inbound[target] += 1
    for page in ok:
        page["inbound_links"] = inbound[page["canon"]]

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(ok, ensure_ascii=True, indent=1), encoding="utf-8")
    print(f"\nok: {len(ok)}  failed: {len(bad)}")
    for page in bad[:5]:
        print("  FAIL", page["url"], page["error"])
    print(f"passages: {sum(len(page['passages']) for page in ok):,}")
    print(f"orphans (0 inbound): {sum(page['inbound_links'] == 0 for page in ok)}")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    asyncio.run(main())
