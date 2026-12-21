"""Append flight director courses without moving published goods or skills."""
import json
from pathlib import Path


def install(offer, courses, rows):
    assert len(courses) == 299 and len(rows) == 3716 and courses[84]["name"] == "统御"
    for name, factor, needs in (
        ("阵型领航", 5, [[84, 5]]),
        ("阵列统筹", 8, [[84, 5], [299, 1]]),
    ):
        i = len(courses)
        item = offer("教材 · " + name, "piloting", "manual", 40_000_000, 10,
                     need=needs, stats={"course": i})
        assert item == 8716 + i - 299
        rows[-1]["art"] = 6839
        courses.append(dict(name=name, factor=factor, primary=0, secondary=4, need=needs, item=item))


def verify(source):
    """Optional numeric check against an unpacked CCP JSONL static data export."""
    def extract(table):
        rows = {}
        with (source / (table + ".jsonl")).open("rb") as stream:
            for line in stream:
                row = json.loads(line)
                if row["typeID"] in (57317, 57318):
                    rows[row["typeID"]] = row
        assert sorted(rows) == [57317, 57318]
        return rows

    types, dogma = extract("types"), extract("typeDogma")
    stock = json.loads((Path(__file__).resolve().parents[2] / "internal/sim/territory.json").read_bytes())
    source_skills, attributes = {3348: 84, 57317: 299}, {164: 0, 168: 4}
    for i, key in enumerate((57317, 57318), 299):
        course = stock["courses"][i]
        book = stock["articles"][course["item"] - 5000]
        d = {a["attributeID"]: a["value"] for a in dogma[key]["dogmaAttributes"]}
        assert [course["primary"], course["secondary"]] == [attributes[d[180]], attributes[d[181]]]
        assert course["factor"] == d[275]
        needs = [[source_skills[d[a]], d[a + 95]] for a in (182, 183, 184) if d.get(a)]
        assert course["need"] == book["need"] == needs and book["stats"]["course"] == i
        assert book["price"] == types[key]["basePrice"]
        assert book["volume"] == types[key]["volume"] * 1000
        print(key, i, course["item"], "verified")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    verify(parser.parse_args().source)
