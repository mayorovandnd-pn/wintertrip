import json
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG = "http://schemas.openxmlformats.org/package/2006/relationships"
NS = {"w": W, "r": R}


def q(ns, name):
    return f"{{{ns}}}{name}"


def run_text(node):
    pieces = []
    for child in node.iter():
        if child.tag == q(W, "t"):
            pieces.append(child.text or "")
        elif child.tag == q(W, "tab"):
            pieces.append("\t")
        elif child.tag in {q(W, "br"), q(W, "cr")}:
            pieces.append("\n")
    return "".join(pieces)


def parse_paragraph(p, rels):
    ppr = p.find("w:pPr", NS)
    style = None
    num_id = None
    ilvl = None
    if ppr is not None:
        pstyle = ppr.find("w:pStyle", NS)
        if pstyle is not None:
            style = pstyle.get(q(W, "val"))
        numpr = ppr.find("w:numPr", NS)
        if numpr is not None:
            n = numpr.find("w:numId", NS)
            l = numpr.find("w:ilvl", NS)
            num_id = n.get(q(W, "val")) if n is not None else None
            ilvl = l.get(q(W, "val")) if l is not None else None

    parts = []
    links = []
    for child in p:
        if child.tag == q(W, "hyperlink"):
            txt = run_text(child)
            rid = child.get(q(R, "id"))
            anchor = child.get(q(W, "anchor"))
            url = rels.get(rid, {}).get("target") if rid else None
            if anchor and not url:
                url = f"#{anchor}"
            parts.append(txt)
            links.append({"text": txt, "url": url})
        elif child.tag == q(W, "r"):
            parts.append(run_text(child))
        elif child.tag in {q(W, "ins"), q(W, "del"), q(W, "smartTag"), q(W, "sdt")}:
            parts.append(run_text(child))
    return {
        "type": "paragraph",
        "style": style,
        "numId": num_id,
        "level": ilvl,
        "text": "".join(parts).strip(),
        "links": links,
    }


def parse_table(tbl, rels):
    rows = []
    for tr in tbl.findall("w:tr", NS):
        row = []
        for tc in tr.findall("w:tc", NS):
            paras = [parse_paragraph(p, rels) for p in tc.findall("w:p", NS)]
            row.append({"text": "\n".join(p["text"] for p in paras if p["text"]), "paragraphs": paras})
        rows.append(row)
    return {"type": "table", "rows": rows}


def main(docx_path, out_path):
    with zipfile.ZipFile(docx_path) as zf:
        doc = ET.fromstring(zf.read("word/document.xml"))
        rels_root = ET.fromstring(zf.read("word/_rels/document.xml.rels"))
        rels = {}
        for rel in rels_root.findall(f"{{{PKG}}}Relationship"):
            rels[rel.get("Id")] = {
                "target": rel.get("Target"),
                "type": rel.get("Type"),
                "mode": rel.get("TargetMode"),
            }
        body = doc.find("w:body", NS)
        blocks = []
        for child in body:
            if child.tag == q(W, "p"):
                blocks.append(parse_paragraph(child, rels))
            elif child.tag == q(W, "tbl"):
                blocks.append(parse_table(child, rels))
        result = {
            "source": str(Path(docx_path).resolve()),
            "blocks": blocks,
            "externalRelationships": {k: v for k, v in rels.items() if v.get("mode") == "External"},
        }
    Path(out_path).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
