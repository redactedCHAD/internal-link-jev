#!/usr/bin/env python3
"""Select conservative, verbatim anchor phrases locally. No writing API is used."""
import json
import re
import unicodedata

from _env import WORKDIR

HERE = WORKDIR
ALLOC = HERE / "data" / "allocation.json"
OUT = HERE / "data" / "links.json"
PAGES = HERE / "data" / "pages.json"

STOP = {
    "the", "and", "for", "with", "your", "you", "how", "what", "that",
    "this", "these", "from", "into", "about", "where", "when", "which",
    "a", "an", "to", "of", "in", "on", "is", "are", "we", "our", "it",
    "que", "con", "para", "los", "las", "del", "una", "por", "como",
    "des", "les", "le", "la", "el", "der", "die", "das", "und", "de",
}
BAD_OPENERS = STOP | {"use", "using", "see", "read", "learn", "click", "check", "find", "make", "build"}
BANNED = {"click here", "read more", "learn more", "this guide", "haz clic aquí", "leer más"}
BAD_INSIDE = {"a", "an", "the", "this", "that", "these", "is", "are", "has", "have",
              "by", "using", "to", "in", "with", "from", "for", "on", "at", "your",
              "our", "you", "we", "and", "or", "can", "will", "then", "than", "where",
              "as", "until", "when", "each", "before", "after", "through",
              "between", "against", "why", "how", "completely"}
BAD_VERBS = {"help", "handle", "bind", "implement", "validating", "navigate", "choose",
             "select", "create", "set", "get", "uses", "include", "including",
             "require", "requires", "required", "need", "needs", "allow", "allows",
             "return", "returns", "returning", "stabilize", "reset", "restore",
             "patch", "feather", "address", "addressed", "repairs", "completed",
             "transform", "compounds", "crews"}
TITLE_NOISE = {"ace", "handy", "servi", "local", "denve", "north", "metro",
               "home", "homeo", "color", "co", "repai", "speci", "befor", "first", "winte", "city"}
WORD = re.compile(r"(?u)\b[\w][\w'’\-]*(?:[.,]\d+)*\b")


def stem(word):
    norm = unicodedata.normalize("NFKD", word.lower()).encode("ascii", "ignore").decode()
    norm = re.sub(r"[^a-z0-9]", "", norm)
    return norm[:5] if len(norm) >= 3 and norm not in STOP else ""


def topic_words(value):
    return {s for m in WORD.finditer(value) if (s := stem(m.group()))}


def choose_anchor(value, title, description):
    """Use only a short, on-topic span already present after the opening words."""
    words = list(WORD.finditer(value))
    title_terms = topic_words(title.split("|")[0]) - TITLE_NOISE
    description_terms = topic_words(description)
    if not title_terms or len(words) < 7:
        return None
    best = None
    for start in range(4, len(words) - 1):
        for length in range(2, min(4, len(words) - start) + 1):
            span_words = words[start:start + length]
            span = value[span_words[0].start():span_words[-1].end()]
            gaps = [value[a.end():b.start()] for a, b in zip(span_words, span_words[1:])]
            if any(not gap.isspace() for gap in gaps):
                continue
            if span_words[0].group().lower() in BAD_OPENERS or span.lower() in BANNED:
                continue
            word_values = [m.group().lower() for m in span_words]
            if span_words[0].group()[0].isdigit():
                continue
            if any(w in BAD_INSIDE for w in word_values) or any(w in BAD_VERBS for w in word_values):
                continue
            terms = topic_words(span)
            title_hits = terms & title_terms
            if not title_hits:
                continue
            score = len(title_hits) * 5 + len(terms & description_terms) * 2 - 2 * (length - 2) - start / 100
            if best is None or score > best[0]:
                best = (score, span)
    return best[1] if best else None


def main():
    alloc = json.loads(ALLOC.read_text(encoding="utf-8"))
    pages = {p["canon"]: p for p in json.loads(PAGES.read_text(encoding="utf-8"))}
    out = []
    for c in alloc:
        target = pages.get(c["target_canon"], {})
        anchor = choose_anchor(c["text"], c["target_title"],
                               " ".join([target.get("h1", ""), target.get("description", "")]))
        if not anchor:
            continue
        entry = dict(c, anchor=anchor, action="review",
                     review_reason="locally selected anchor; confirm wording and target")
        entry["preview"] = c["text"].replace(anchor, f"[{anchor}]({c['target']})", 1)
        out.append(entry)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"anchors written: {len(out)} of {len(alloc)} allocated links")
    print("All anchors need human review because selection is local and rule based.")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
