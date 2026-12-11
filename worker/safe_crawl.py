"""Bounded HTML-only hosted crawl. No browser, proxies, external resources or local XML.

Every HTTPS connection is pinned to a validated public DNS answer with TLS hostname
verification. Redirects stay on the input host, are revalidated, and require robots
permission. The existing local skill's unrestricted crawler is never invoked here.
"""
import argparse
import http.client
import ipaddress
import json
import socket
import ssl
import sys
import threading
import time
import xml.etree.ElementTree as ET
from collections import deque
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser

UA = 'Pathworthy/1.0'


def public_addresses(host, resolver=socket.getaddrinfo):
    answers = resolver(host, 443, type=socket.SOCK_STREAM)
    addresses = list(dict.fromkeys(a[4][0] for a in answers))
    if not addresses or any(not ipaddress.ip_address(a).is_global or
                            getattr(ipaddress.ip_address(a), 'ipv4_mapped', None) is not None
                            for a in addresses):
        raise ValueError('Destination DNS includes a non-public address')
    return addresses


def normalize(url, host=None):
    if len(url) > 2048 or any(ord(c) < 33 for c in url) or '\\' in url:
        raise ValueError('Invalid URL')
    p = urlsplit(url)
    if p.scheme != 'https' or not p.hostname or p.username or p.password or p.port not in (None, 443):
        raise ValueError('Only public HTTPS on port 443 is supported')
    name = p.hostname.encode('idna').decode('ascii').lower()
    if host and name != host:
        raise ValueError('Destination is outside the input hostname')
    return urlunsplit(('https', name, p.path or '/', p.query, ''))


class PinnedHTTPS(http.client.HTTPSConnection):
    def __init__(self, host, address):
        super().__init__(host, 443, timeout=15, context=ssl.create_default_context())
        self.address = address

    def connect(self):
        sock = socket.create_connection((self.address, 443), self.timeout)
        try:
            self.sock = self._context.wrap_socket(sock, server_hostname=self.host)
        except BaseException:
            sock.close()
            raise


class Crawler:
    def __init__(self, site, pages, max_passages=1200):
        self.site = normalize(site)
        self.host = urlsplit(self.site).hostname
        self.limit = pages
        self.max_passages = max_passages
        self.total_bytes = 0
        self.requests = 0
        self.deadline = time.monotonic() + 600
        self.robot = RobotFileParser()
        self.failures = []

    def raw(self, url, robots=False):
        for _ in range(5):
            url = normalize(url, self.host)
            if not robots and not self.robot.can_fetch(UA, url):
                raise ValueError('robots.txt disallows this URL')
            if time.monotonic() > self.deadline or self.requests >= self.limit + 50:
                raise ValueError('Crawl time or request budget reached')
            addresses = public_addresses(self.host)
            self.requests += 1
            conn = PinnedHTTPS(self.host, addresses[0])
            deadline = None
            try:
                conn.connect()
                sock = conn.sock
                def interrupt():
                    try:
                        sock.shutdown(socket.SHUT_RDWR)
                    except OSError:
                        pass
                deadline = threading.Timer(20, interrupt)
                deadline.daemon = True
                deadline.start()
                p = urlsplit(url)
                conn.request('GET', p.path + ('?' + p.query if p.query else ''),
                             headers={'User-Agent': UA, 'Accept-Encoding': 'identity'})
                response = conn.getresponse()
                if response.status in (301, 302, 303, 307, 308):
                    # Re-resolve and validate the next hop before connecting to it.
                    url = urljoin(url, response.getheader('Location', ''))
                    continue
                body = response.read(2 * 1024 * 1024 + 1)
                self.total_bytes += len(body)
                if len(body) > 2 * 1024 * 1024 or self.total_bytes > 64 * 1024 * 1024:
                    raise ValueError('Crawl byte budget reached')
                if response.getheader('Content-Encoding', 'identity') != 'identity':
                    raise ValueError('Compressed responses are not accepted')
                return response.status, response.getheader('Content-Type', ''), body.decode('utf-8', errors='replace'), url
            finally:
                if deadline:
                    deadline.cancel()
                conn.close()
        raise ValueError('Redirect budget reached')

    def run(self, folder):
        from bs4 import BeautifulSoup
        # Import only the local parser; its network helpers are never called.
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'skills/jev-internal-links/scripts'))
        from crawl import parse
        origin = 'https://' + self.host
        code, _, text, _ = self.raw(origin + '/robots.txt', robots=True)
        if code == 200:
            self.robot.parse(text.splitlines())
        elif code in (404, 410):
            self.robot.parse([])
        else:
            raise ValueError('robots.txt could not be established')
        if not self.robot.can_fetch(UA, self.site):
            raise ValueError('robots.txt disallows the requested site')
        crawl_delay = self.robot.crawl_delay(UA) or 0
        if crawl_delay > 10:
            raise ValueError('robots.txt crawl delay is above this worker’s limit')
        delay = max(0.2, crawl_delay)
        queue, seen = deque([self.site]), set()
        maps = deque((u, 0) for u in (self.robot.site_maps() or [origin + '/sitemap.xml']))
        map_seen = set()
        while maps and len(map_seen) < 12 and len(queue) < self.limit * 5:
            url, depth = maps.popleft()
            if url in map_seen:
                continue
            map_seen.add(url)
            try:
                code, _, xml, _ = self.raw(url)
                if code != 200:
                    continue
                root = ET.fromstring(xml)
                locs = [e.text.strip() for e in root.iter() if e.tag.split('}')[-1] == 'loc' and e.text][:self.limit * 5]
                for loc in locs:
                    loc = normalize(loc, self.host)
                    if root.tag.split('}')[-1] == 'sitemapindex' and depth < 2:
                        maps.append((loc, depth + 1))
                    elif root.tag.split('}')[-1] == 'urlset':
                        queue.append(loc)
                time.sleep(delay)
            except (ValueError, OSError, ET.ParseError, http.client.HTTPException):
                self.failures.append({'stage': 'sitemap', 'reason': 'unavailable or outside permitted scope'})
        pages, attempted, passage_count = [], 0, 0
        while queue and attempted < self.limit:
            url = queue.popleft()
            if url in seen:
                continue
            seen.add(url)
            attempted += 1
            try:
                code, content_type, html, final = self.raw(url)
                if code != 200 or 'text/html' not in content_type.lower():
                    raise ValueError('Page is not successful HTML')
                if final in {p['url'] for p in pages}:
                    continue
                page = parse(final, html)
                page['passages'] = [p for p in page['passages'] if len(p['text']) <= 3000][:min(30, max(0, self.max_passages - passage_count))]
                passage_count += len(page['passages'])
                pages.append(page)
                # Link discovery is bounded too, for sites with missing/partial sitemaps.
                if len(queue) < self.limit * 5:
                    for a in BeautifulSoup(html, 'lxml').find_all('a', href=True)[:1000]:
                        try:
                            link = normalize(urljoin(final, a['href']), self.host)
                            if not urlsplit(link).query and link not in seen:
                                queue.append(link)
                        except ValueError:
                            pass
            except (ValueError, OSError, http.client.HTTPException):
                self.failures.append({'stage': 'page', 'reason': 'fetch failed, blocked or outside permitted scope'})
            time.sleep(delay)
        if not pages:
            raise ValueError('No successful HTML pages were crawled')
        inbound = {p['canon']: 0 for p in pages}
        for p in pages:
            for target in p['outlinks']:
                if target in inbound and target != p['canon']:
                    inbound[target] += 1
        for p in pages:
            p['inbound_links'] = inbound[p['canon']]
        data = folder / 'data'
        data.mkdir(parents=True, exist_ok=True)
        (data / 'pages.json').write_text(json.dumps(pages), encoding='utf-8')
        summary = {'successful_pages': len(pages), 'attempted_pages': attempted, 'failed_fetches': len(self.failures),
                   'bounded_passages': passage_count, 'request_count': self.requests, 'bytes': self.total_bytes,
                   'html_only': True, 'input_hostname_only': True, 'page_limit_reached': bool(queue),
                   'notes': ['JavaScript rendering is disabled.', 'Long paragraphs and passages beyond the worker limit are excluded.']}
        (data / 'crawl-status.json').write_text(json.dumps(summary), encoding='utf-8')
        print(json.dumps(summary))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', required=True)
    ap.add_argument('--dir', type=Path, required=True)
    ap.add_argument('--pages', type=int, required=True)
    args = ap.parse_args()
    if not 1 <= args.pages <= 5000:
        raise ValueError('Invalid page limit')
    Crawler(args.url, args.pages).run(args.dir)
