"""Fetch verified author metrics from OpenAlex. Fail closed; never overwrite on error."""
import datetime
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

ORCID = "0000-0003-0233-1826"
ORCID_URL = "https://orcid.org/" + ORCID
URL = "https://api.openalex.org/authors/orcid:" + ORCID
DEST = Path(__file__).resolve().parent.parent / "scholar-metrics.json"


def checked_metrics(data):
    identifier = data.get("id", "")
    if not isinstance(identifier, str) or not re.fullmatch(r"https://openalex\.org/A\d+", identifier):
        raise ValueError("Invalid author identifier")
    if data.get("orcid") != ORCID_URL:
        raise ValueError("Author ORCID mismatch")
    name = re.sub(r"[^a-z]", "", str(data.get("display_name", "")).lower())
    if name not in ("seongjuhwang", "hwangseongju"):
        raise ValueError("Author name mismatch")
    stats = data["summary_stats"]
    citations, h_index, i10_index = data["cited_by_count"], stats["h_index"], stats["i10_index"]
    if any(type(n) is not int or n < 0 or n > 9007199254740991 for n in (citations, h_index, i10_index)):
        raise ValueError("Invalid metric types")
    if not (h_index > 0 and citations >= h_index*h_index and i10_index >= min(h_index, 10) and citations >= i10_index*10):
        raise ValueError("Inconsistent metrics")
    return dict(source="OpenAlex", orcid=ORCID, author_id=identifier.rsplit("/", 1)[-1],
                citations=citations, h_index=h_index, i10_index=i10_index, method="api")


def self_test():
    fixture = dict(id="https://openalex.org/A123", orcid=ORCID_URL, display_name="Seong-Ju Hwang",
                   cited_by_count=15730, summary_stats=dict(h_index=65, i10_index=253))
    assert checked_metrics(fixture)["i10_index"] == 253
    for patch in (dict(orcid="https://orcid.org/0000-0000-0000-0000"), dict(display_name="Other Person"),
                  dict(id="https://example.com/A123"), dict(cited_by_count=True), dict(cited_by_count=0),
                  dict(summary_stats=dict(h_index=65, i10_index=-1))):
        try:
            checked_metrics(dict(fixture, **patch))
        except (ValueError, KeyError, TypeError):
            continue
        raise AssertionError("Invalid response accepted")
    seed = json.loads(DEST.read_text(encoding="utf-8"))
    assert seed["source"] == "OpenAlex" and seed["orcid"] == ORCID
    assert type(seed["citations"]) is int and type(seed["h_index"]) is int and type(seed["i10_index"]) is int
    assert seed["h_index"] > 0 and seed["citations"] >= seed["h_index"]**2 and seed["citations"] >= 10*seed["i10_index"]
    assert (seed["method"] == "manual" and seed["author_id"] is None) or (seed["method"] == "api" and re.fullmatch(r"A\d+", seed["author_id"]))
    print("OpenAlex identity, metric validation and stored data tests passed")


def main():
    try:
        settings = json.loads((DEST.parent / 'data/professor.json').read_text(encoding='utf-8')).get('citationMetrics', {})
        if settings.get('mode') == 'manual':
            print('Manual citation metrics enabled; automatic lookup skipped')
            return
        headers = {"Accept": "application/json", "User-Agent": "ANML21 research metrics maintenance"}
        key = os.environ.get("OPENALEX_API_KEY", "").strip()
        if key:
            headers["Authorization"] = "Bearer " + key
        # Never forward an optional secret to a redirect destination.
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, req, fp, code, msg, headers, newurl):
                return None
        request = urllib.request.Request(URL, headers=headers)
        with urllib.request.build_opener(NoRedirect()).open(request, timeout=60) as response:
            result = checked_metrics(json.load(response))
        result["updated_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
        temp = DEST.with_suffix(".json.tmp")
        temp.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
        temp.replace(DEST)
        print("OpenAlex metrics validated")
    except Exception:
        raise SystemExit("OpenAlex query or validation failed; previous data retained") from None


if __name__ == "__main__":
    self_test() if "--test" in sys.argv else main()
