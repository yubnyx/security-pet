"""Build the page: well-known incidents with quizzes (content/cases.json; the browser
shows one a day, in turn) plus recent headlines from the feeds (title and link only).

    python3 build.py                       # writes site/index.html
    python3 -m unittest discover tests     # build tests
    node --test tests/*.test.js            # game rule tests
"""
import base64
import datetime as dt
import hashlib
import html
import json
import pathlib
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit

ROOT = pathlib.Path(__file__).parent
KST = dt.timezone(dt.timedelta(hours=9))
MAX_BYTES = 5_000_000
KEV = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json"
FEEDS = {
    "보호나라": "https://www.boho.or.kr/kr/rss.do?bbsId=B0000133",
    "데일리시큐": "https://www.dailysecu.com/rss/allArticle.xml",
    "The Hacker News": "https://feeds.feedburner.com/TheHackersNews",
    "Dark Reading": "https://www.darkreading.com/rss.xml",
    "SANS ISC": "https://isc.sans.edu/rssfeed.xml",
}
# slot label, sources it may draw from, pattern the title must match
SLOTS = [
    ("국내 권고", ["보호나라"], r"."),
    ("AI 보안", ["The Hacker News", "Dark Reading", "데일리시큐"],
     r"(?<![A-Za-z])(AI|LLMs?|GPT|Copilot|Claude|Gemini|MCP|chatbots?)(?![A-Za-z])|prompt injection|인공지능|생성형|프롬프트|에이전트"),
    ("국내 뉴스", ["데일리시큐"], r"취약점|악성|랜섬|해킹|해커|침해|유출|피싱|공격|제로데이|CVE-"),
    ("해외 뉴스", ["The Hacker News", "Dark Reading", "SANS ISC"],
     r"vulnerab|exploit|ransom|breach|zero-day|malware|phish|hack|attack|flaw|CVE-|RCE|backdoor|patch"),
]
THREAT = re.compile(
    r"취약점|악성|랜섬|해킹|해커|침해|유출|피싱|공격|제로데이|CVE-|vulnerab|exploit|ransom|breach|zero-day"
    r"|malware|phish|hack|attack|flaw|RCE|backdoor|inject", re.I)
URGENT = re.compile(r"제로데이|악용|긴급|랜섬|유출|zero-day|actively|active exploit|under attack|in the wild|critical|RCE", re.I)

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (security-daily)"})
    with urllib.request.urlopen(req, timeout=20) as r:
        body = r.read(MAX_BYTES + 1)
    if len(body) > MAX_BYTES:
        raise ValueError("response too large")
    return body


def parse_date(text):
    text = (text or "").strip()
    try:
        d = parsedate_to_datetime(text)
    except (TypeError, ValueError, IndexError):
        try:
            d = dt.datetime.fromisoformat(text)
        except ValueError:
            return None
    return (d if d.tzinfo else d.replace(tzinfo=KST)).astimezone(KST)


def parse_feed(body, source):
    """Feeds are untrusted: no DTDs, https links only, text is escaped at render time."""
    if b"<!DOCTYPE" in body[:2000].upper() or b"<!ENTITY" in body.upper():
        raise ValueError("feed contains a DTD")
    items = []
    for it in ET.fromstring(body.strip()).iter("item"):
        title = html.unescape(" ".join((it.findtext("title") or "").split()))
        link = (it.findtext("link") or "").strip()
        date = parse_date(it.findtext("pubDate"))
        if title and date and urlsplit(link).scheme == "https":
            items.append({"title": title, "link": link, "date": date, "source": source})
    return items


def pick(items_by_source, now, max_age_days=3):
    """One item per slot: matching title, recent, urgent wording first, then newest."""
    chosen, used = [], set()
    for label, sources, pattern in SLOTS:
        rx = re.compile(pattern, re.I)
        pool = [i for s in sources for i in items_by_source.get(s, [])
                if i["link"] not in used and rx.search(i["title"])
                and now - i["date"] <= dt.timedelta(days=30 if s == "보호나라" else max_age_days)]
        if label == "AI 보안":
            pool = [i for i in pool if THREAT.search(i["title"])]
        if not pool:
            continue
        # 보호나라 is already curated advisories, so just take the newest
        best = max(pool, key=lambda i: (label != "국내 권고" and bool(URGENT.search(i["title"])), i["date"]))
        used.add(best["link"])
        chosen.append(dict(best, label=label))
    return chosen


def kev_item(body):
    v = max(json.loads(body)["vulnerabilities"], key=lambda v: v["dateAdded"])
    cve = v["cveID"]
    if not re.fullmatch(r"CVE-\d{4}-\d{4,}", cve):
        raise ValueError("unexpected CVE id")
    return {"label": "실제 악용 중", "source": "CISA KEV", "link": f"https://nvd.nist.gov/vuln/detail/{cve}",
            "title": f"{v['vendorProject']} {v['product']} 취약점 악용 확인 ({cve})",
            "date": parse_date(v["dateAdded"])}


QUIZ_TYPES = {"blank", "order", "pick", "log"}


def https(url):
    u = urlsplit(url) if isinstance(url, str) else None
    return bool(u and u.scheme == "https" and u.hostname)


def validate_content(cases):
    """The cases are drafted with an AI model, so never trust them.
    Raises ValueError naming the first bad field."""
    def need(ok, where, msg):
        if not ok:
            raise ValueError(f"{where}: {msg}")

    def text(v, where, limit, optional=False):
        if optional and v is None:
            return
        need(isinstance(v, str) and v.strip(), where, "must be non-empty text")
        need(len(v) <= limit, where, f"longer than {limit}")
        need(not re.search(r"[\x00-\x08\x0b-\x1f\x7f]", v), where, "control character")

    def quiz(q, where, first):
        need(isinstance(q, dict), where, "must be an object")
        need(q.get("type") in QUIZ_TYPES, where + ".type", f"one of {sorted(QUIZ_TYPES)}")
        need(q.get("level") in ((1,) if first else (2, 3)), where + ".level", "1 for the first quiz, 2 or 3 for the second")
        text(q.get("question"), where + ".question", 200)
        opts = q.get("options")
        need(isinstance(opts, list) and 2 <= len(opts) <= 6, where + ".options", "2 to 6 options")
        for i, o in enumerate(opts):
            text(o, f"{where}.options[{i}]", 120)
        need(len(set(opts)) == len(opts), where + ".options", "duplicate option")
        ans = q.get("answer")
        need(isinstance(ans, list) and ans and all(type(a) is int and 0 <= a < len(opts) for a in ans),
             where + ".answer", "option indexes")
        need(len(set(ans)) == len(ans), where + ".answer", "repeated index")
        kind = q["type"]
        if kind == "blank":
            text(q.get("text"), where + ".text", 300)
            slots = [int(k) for k in re.findall(r"\{(\d)\}", q["text"])]
            need(slots == list(range(len(ans))), where + ".text", "needs {0}, {1}, ... once each, one per answer")
        elif kind == "order":
            need(sorted(ans) == list(range(len(opts))), where + ".answer", "must order every option")
        else:
            need(len(ans) == 1, where + ".answer", "exactly one answer")
        if "why_wrong" in q:
            w = q["why_wrong"]
            need(isinstance(w, list) and len(w) == len(opts), where + ".why_wrong", "one entry per option")
            for i, x in enumerate(w):
                if i not in ans:
                    text(x, f"{where}.why_wrong[{i}]", 200)
        text(q.get("hint"), where + ".hint", 200)
        text(q.get("explain"), where + ".explain", 400)

    def card(n, where):
        need(isinstance(n, dict), where, "must be an object")
        for key, limit in (("kind", 20), ("title", 120), ("source", 60)):
            text(n.get(key), f"{where}.{key}", limit)
        text(n.get("title_en"), where + ".title_en", 200, optional=True)
        text(n.get("source_name"), where + ".source_name", 40, optional=True)
        need(https(n.get("url")), where + ".url", "every card needs an https link to the original")
        if "license" in n:
            lic = n["license"]
            need(isinstance(lic, dict), where + ".license", "must be an object")
            text(lic.get("text"), where + ".license.text", 40)
            need("url" not in lic or https(lic["url"]), where + ".license.url", "https only")
        terms = n.get("terms")
        need(isinstance(terms, dict), where + ".terms", "must be an object")
        for k, v in terms.items():
            text(k, f"{where}.terms key", 30)
            text(v, f"{where}.terms[{k}]", 200)
        pts = n.get("points")
        need(isinstance(pts, list) and 1 <= len(pts) <= 5, where + ".points", "1 to 5 points")
        for i, p in enumerate(pts):
            text(p, f"{where}.points[{i}]", 220)
            for t in re.findall(r"\[(.+?)\]", p):
                need(t in terms, f"{where}.points[{i}]", f"[{t}] has no entry in terms")
        qs = n.get("quiz")
        need(isinstance(qs, list) and 1 <= len(qs) <= 2, where + ".quiz", "1 or 2 quizzes")
        for i, q in enumerate(qs):
            quiz(q, f"{where}.quiz[{i}]", i == 0)

    need(isinstance(cases, list) and cases, "cases", "must be a non-empty list")
    for k, c in enumerate(cases):
        at = f"cases[{k}]"
        need(isinstance(c, dict), at, "must be an object")
        text(c.get("name"), at + ".name", 40)
        need(isinstance(c.get("news"), list) and 1 <= len(c["news"]) <= 8, at + ".news", "1 to 8 cards")
        for i, n in enumerate(c["news"]):
            card(n, f"{at}.news[{i}]")
        card(c.get("term"), at + ".term")
    return cases


def load_content():
    return validate_content(json.loads((ROOT / "content" / "cases.json").read_text(encoding="utf-8")))


def script_json(value):
    """JSON that is safe inside <script>: no </script>, no <!--."""
    return (json.dumps(value, ensure_ascii=False, separators=(",", ":"))
            .replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026"))


def sha(code):
    return "'sha256-" + base64.b64encode(hashlib.sha256(code.encode()).digest()).decode() + "'"


def render(cases, headlines, now):
    e = html.escape
    plain_card = lambda n: (
        f'<article><p>{e(n["kind"])}</p><h2>{e(n["title"])}</h2><p>{e(n["source"])}</p><ul>'
        + "".join(f"<li>{e(re.sub(r'[][]', '', p))}</li>" for p in n["points"])
        + f'</ul><a href="{e(n["url"])}" target="_blank" rel="noopener noreferrer">원문 보기</a></article>')
    plain = ('<h1>보안 데일리</h1><p>유명한 보안 사고 모음. 자바스크립트를 켜면 펫과 퀴즈가 나와요.</p>'
             + "".join(plain_card(n) for c in cases for n in c["news"] + [c["term"]])
             + ("<h2>요즘 보안 소식</h2><ul>" + "".join(
                 f'<li><a href="{e(h["url"])}" target="_blank" rel="noopener noreferrer">{e(h["title"])}</a> {e(h["source"])}</li>'
                 for h in headlines) + "</ul>" if headlines else ""))
    data = {"cases": cases, "headlines": headlines, "built": f"{now:%Y-%m-%d}"}
    game = (ROOT / "game.js").read_text(encoding="utf-8")
    app = (ROOT / "app.js").read_text(encoding="utf-8")
    values = {"PLAIN": plain, "DATA": script_json(data), "GAME": game, "APP": app,
              "HASHES": f"{sha(game)} {sha(app)}", "BUILT": f"{now:%Y-%m-%d %H:%M}"}
    # one pass, so text that happens to contain {{...}} is never expanded
    return re.sub(r"\{\{(\w+)\}\}", lambda m: values[m.group(1)],
                  (ROOT / "template.html").read_text(encoding="utf-8"))


def headlines(now):
    """Recent news: title, source and link only (see SOURCES.md)."""
    by_source, items = {}, []
    for source, url in FEEDS.items():
        try:
            by_source[source] = parse_feed(fetch(url), source)
        except Exception as ex:  # one dead feed must not kill the day
            print(f"{source}: FAILED {ex}", file=sys.stderr)
    try:
        items.append(kev_item(fetch(KEV)))
    except Exception as ex:
        print(f"CISA KEV: FAILED {ex}", file=sys.stderr)
    items += pick(by_source, now)
    return [{"title": i["title"], "source": f'{i["source"]}, {i["date"].month}월 {i["date"].day}일', "url": i["link"]}
            for i in items if https(i["link"])]


def main():
    now = dt.datetime.now(KST)
    cases = load_content()
    heads = [] if "--offline" in sys.argv else headlines(now)
    out = ROOT / "site" / "index.html"
    out.write_text(render(cases, heads, now), encoding="utf-8")
    print(f"{len(cases)} cases, {len(heads)} headlines -> {out}")


if __name__ == "__main__":
    main()

