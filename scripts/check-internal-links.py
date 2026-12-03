from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit


class PageLinks(HTMLParser):
    def __init__(self, file):
        super().__init__()
        self.links = set()
        self.canonical = None
        self.feed(file.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag not in {"a", "area", "link"}:
            return

        attrs = dict(attrs)
        href = attrs.get("href")
        if href:
            self.links.add(href)
            if tag == "link" and attrs.get("rel") == "canonical":
                self.canonical = href


def main():
    dist = Path("dist")
    home = dist / "index.html"
    if not home.is_file():
        raise SystemExit("Build the site before checking internal links.")

    site = PageLinks(home).canonical
    if not site or urlsplit(site).scheme not in {"http", "https"} or not urlsplit(site).netloc:
        raise SystemExit("The built homepage needs an absolute canonical URL.")

    site_host = urlsplit(site).netloc.lower()
    pages = sorted(dist.rglob("*.html"))
    missing = []

    for file in pages:
        relative_path = file.relative_to(dist).as_posix()
        if file.name == "index.html":
            relative_path = relative_path.removesuffix("index.html")
        page_url = urljoin(site, quote(relative_path))

        for href in sorted(PageLinks(file).links):
            target = urlsplit(urljoin(page_url, href))
            if target.scheme not in {"http", "https"} or target.netloc.lower() != site_host:
                continue

            route = Path(unquote(target.path).lstrip("/"))
            destination = dist / route
            if ".." in route.parts or not (destination.is_file() or (destination / "index.html").is_file()):
                missing.append(f"{file.relative_to(dist)}: {href}")

    if missing:
        raise SystemExit("Broken internal paths:\n" + "\n".join(missing))

    print(f"Internal paths resolve on all {len(pages)} generated HTML pages.")


if __name__ == "__main__":
    main()
