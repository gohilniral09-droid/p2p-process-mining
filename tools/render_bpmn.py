"""Render the AS-IS and TO-BE BPMN 2.0-style diagrams as SVG (docs/bpmn/).

The models are kept as code, so they stay consistent and versionable.
Notation: pool with swimlanes, start/end events, tasks, exclusive gateways,
sequence flows. Numbered red markers = pain points (AS-IS), numbered
green markers = improvements (TO-BE).

Run:  python tools/render_bpmn.py
"""
from __future__ import annotations

from html import escape
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "docs" / "bpmn"
COLW, LANEH, LABW, TOP, LEFT = 158, 128, 46, 70, 20
TW, TH, GW = 128, 58, 40
INK, MUTED, LINE = "#1f2733", "#5b6472", "#4a5566"


def wrap(text: str, width: int = 17) -> list[str]:
    words, lines, cur = text.split(), [], ""
    for w in words:
        if len(cur) + len(w) + (1 if cur else 0) > width:
            lines.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}".strip()
    if cur:
        lines.append(cur)
    return lines


class Diagram:
    def __init__(self, title, subtitle, lanes, ncols, accent):
        self.title, self.subtitle, self.lanes, self.ncols, self.accent = title, subtitle, lanes, ncols, accent
        self.nodes, self.flows, self.markers, self.legend = {}, [], [], []

    # geometry ---------------------------------------------------------
    def center(self, col, lane):
        return LEFT + LABW + COLW * col + COLW / 2, TOP + LANEH * lane + LANEH / 2

    def add(self, key, kind, col, lane, label="", style=""):
        x, y = self.center(col, lane)
        w, h = {"task": (TW, TH), "gw": (GW, GW), "start": (34, 34), "end": (34, 34)}[kind]
        self.nodes[key] = dict(kind=kind, x=x, y=y, w=w, h=h, label=label, style=style, col=col, lane=lane)

    def flow(self, a, b, label="", dashed=False, via=None):
        self.flows.append((a, b, label, dashed, via))

    def mark(self, key, n, kind="pain"):
        self.markers.append((key, n, kind))

    # rendering --------------------------------------------------------
    def _port(self, n, side):
        x, y, w, h = n["x"], n["y"], n["w"], n["h"]
        return {"r": (x + w / 2, y), "l": (x - w / 2, y), "t": (x, y - h / 2), "b": (x, y + h / 2)}[side]

    def _route(self, a, b, via):
        A, B = self.nodes[a], self.nodes[b]
        if via == "below":        # backward loop routed under the source lane
            p0 = self._port(A, "b"); p3 = self._port(B, "b")
            yb = max(A["y"], B["y"]) + LANEH / 2 - 8
            return [p0, (p0[0], yb), (p3[0], yb), p3]
        if via == "above":
            p0 = self._port(A, "t"); p3 = self._port(B, "t")
            ya = min(A["y"], B["y"]) - LANEH / 2 + 10
            return [p0, (p0[0], ya), (p3[0], ya), p3]
        if A["lane"] == B["lane"]:
            return [self._port(A, "r"), self._port(B, "l")]
        if A["col"] == B["col"]:
            return [self._port(A, "b" if B["y"] > A["y"] else "t"), self._port(B, "t" if B["y"] > A["y"] else "b")]
        if via == "vfirst":       # leave vertically, enter horizontally
            p0 = self._port(A, "b" if B["y"] > A["y"] else "t")
            p3 = self._port(B, "l" if B["x"] > A["x"] else "r")
            return [p0, (p0[0], p3[1]), p3]
        p0 = self._port(A, "r" if B["x"] > A["x"] else "l")
        p3 = self._port(B, "t" if B["y"] > A["y"] else "b")
        return [p0, (p3[0], p0[1]), p3]

    def svg(self):
        W = LEFT + LABW + COLW * self.ncols + 20
        H = TOP + LANEH * len(self.lanes) + 70
        o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
             f'font-family="Segoe UI, system-ui, sans-serif">',
             '<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">'
             f'<path d="M0,0 L10,5 L0,10 z" fill="{LINE}"/></marker></defs>',
             f'<rect width="{W}" height="{H}" fill="#ffffff"/>',
             f'<text x="{LEFT}" y="30" font-size="18" font-weight="700" fill="{INK}">{escape(self.title)}</text>',
             f'<text x="{LEFT}" y="50" font-size="12" fill="{MUTED}">{escape(self.subtitle)}</text>']
        # pool & lanes
        px, pw = LEFT, LABW + COLW * self.ncols
        o.append(f'<rect x="{px}" y="{TOP}" width="{pw}" height="{LANEH * len(self.lanes)}" fill="none" stroke="{LINE}" stroke-width="1.5"/>')
        for i, lane in enumerate(self.lanes):
            y = TOP + LANEH * i
            fill = "#f7f9fc" if i % 2 == 0 else "#ffffff"
            o.append(f'<rect x="{px + LABW}" y="{y}" width="{pw - LABW}" height="{LANEH}" fill="{fill}" stroke="#d5dbe5"/>')
            o.append(f'<rect x="{px}" y="{y}" width="{LABW}" height="{LANEH}" fill="#eef2f8" stroke="{LINE}"/>')
            cy = y + LANEH / 2
            lines = wrap(lane, 16)
            for k, ln in enumerate(lines):
                off = (k - (len(lines) - 1) / 2) * 13
                o.append(f'<text transform="translate({px + LABW / 2 + off + 4},{cy}) rotate(-90)" text-anchor="middle" '
                         f'font-size="11.5" font-weight="650" fill="{INK}">{escape(ln)}</text>')
        # flows
        for a, b, label, dashed, via in self.flows:
            pts = self._route(a, b, via)
            d = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
            dash = ' stroke-dasharray="5 4"' if dashed else ""
            o.append(f'<path d="{d}" fill="none" stroke="{LINE}" stroke-width="1.4" marker-end="url(#arr)"{dash}/>')
            if label:
                (x1, y1), (x2, y2) = pts[0], pts[1]
                lx, ly = (x1 + x2) / 2, (y1 + y2) / 2
                o.append(f'<text x="{lx + 4}" y="{ly - 5}" font-size="10.5" fill="{MUTED}" font-style="italic">{escape(label)}</text>')
        # nodes
        for key, n in self.nodes.items():
            x, y, w, h = n["x"], n["y"], n["w"], n["h"]
            if n["kind"] == "task":
                sys = n["style"] == "system"
                bad = n["style"] == "manual"
                fill = "#e8f1fc" if sys else "#fff4ec" if bad else "#ffffff"
                stroke = "#257de0" if sys else "#f47230" if bad else LINE
                o.append(f'<rect x="{x - w / 2}" y="{y - h / 2}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>')
                if sys:
                    o.append(f'<g transform="translate({x - w / 2 + 6},{y - h / 2 + 6})" stroke="#257de0" fill="none" stroke-width="1.2">'
                             '<circle cx="5" cy="5" r="4.5"/><circle cx="5" cy="5" r="1.6"/></g>')
                if bad:
                    o.append(f'<g transform="translate({x - w / 2 + 6},{y - h / 2 + 5})" stroke="#f47230" fill="none" stroke-width="1.2">'
                             '<path d="M1,9 L1,4 a1,1 0 0 1 2,0 L3,2 a1,1 0 0 1 2,0 L5,2.5 a1,1 0 0 1 2,0 L7,4 a1,1 0 0 1 2,0 L9,7 Q9,10 6,10 L3,10 Z"/></g>')
                lines = wrap(n["label"])
                for k, ln in enumerate(lines):
                    off = (k - (len(lines) - 1) / 2) * 13
                    o.append(f'<text x="{x}" y="{y + off + 4}" text-anchor="middle" font-size="11" fill="{INK}">{escape(ln)}</text>')
            elif n["kind"] == "gw":
                s = w / 2
                o.append(f'<path d="M{x},{y - s} L{x + s},{y} L{x},{y + s} L{x - s},{y} Z" fill="#fffbea" stroke="{LINE}" stroke-width="1.5"/>')
                o.append(f'<path d="M{x - 7},{y - 7} L{x + 7},{y + 7} M{x + 7},{y - 7} L{x - 7},{y + 7}" stroke="{LINE}" stroke-width="2"/>')
                for k, ln in enumerate(wrap(n["label"], 20)):
                    o.append(f'<text x="{x}" y="{y - s - 8 - 12 * (len(wrap(n["label"], 20)) - 1 - k)}" text-anchor="middle" font-size="10.5" fill="{MUTED}">{escape(ln)}</text>')
            else:
                end = n["kind"] == "end"
                o.append(f'<circle cx="{x}" cy="{y}" r="{w / 2}" fill="{"#fde9e9" if end else "#e7f7ea"}" stroke="{"#c0392b" if end else "#1e8e3e"}" stroke-width="{3.5 if end else 1.8}"/>')
                if n["label"]:
                    o.append(f'<text x="{x}" y="{y + w / 2 + 14}" text-anchor="middle" font-size="10.5" fill="{MUTED}">{escape(n["label"])}</text>')
        # markers
        for key, num, kind in self.markers:
            n = self.nodes[key]
            mx, my = n["x"] + n["w"] / 2 - 2, n["y"] - n["h"] / 2 + 2
            c = "#dc3c3d" if kind == "pain" else "#0a8a23"
            o.append(f'<circle cx="{mx}" cy="{my}" r="10" fill="{c}" stroke="#fff" stroke-width="2"/>'
                     f'<text x="{mx}" y="{my + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">{num}</text>')
        # legend
        ly = H - 40
        items = [("#ffffff", LINE, "User task"), ("#fff4ec", "#f47230", "Manual / paper-based"), ("#e8f1fc", "#257de0", "System / automated")]
        x = LEFT
        for fill, stroke, txt in items:
            o.append(f'<rect x="{x}" y="{ly}" width="22" height="14" rx="4" fill="{fill}" stroke="{stroke}"/>'
                     f'<text x="{x + 28}" y="{ly + 11}" font-size="11" fill="{MUTED}">{txt}</text>')
            x += 40 + len(txt) * 6.2
        c = "#dc3c3d" if self.accent == "pain" else "#0a8a23"
        o.append(f'<circle cx="{x + 8}" cy="{ly + 7}" r="8" fill="{c}"/><text x="{x + 8}" y="{ly + 11}" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">n</text>'
                 f'<text x="{x + 22}" y="{ly + 11}" font-size="11" fill="{MUTED}">{"Pain point (see process analysis)" if self.accent == "pain" else "Improvement (see process analysis)"}</text>')
        o.append(f'<line x1="{x + 260}" y1="{ly + 7}" x2="{x + 290}" y2="{ly + 7}" stroke="{LINE}" stroke-dasharray="5 4"/>'
                 f'<text x="{x + 296}" y="{ly + 11}" font-size="11" fill="{MUTED}">Off-process path</text>')
        o.append("</svg>")
        return "\n".join(o)


def as_is():
    d = Diagram("AS-IS: Procure-to-Pay (Nordwerk Industrietechnik GmbH, fictional)",
                "Reconstructed from the event log (3,400 cases, FY 2025) and stakeholder interviews",
                ["Requester (department)", "Approvers L1 / L2 / L3", "Procurement (Buyer)", "Supplier", "Accounts Payable", "Treasury"],
                13, "pain")
    d.add("s", "start", 0, 0, "Demand arises")
    d.add("pr", "task", 1, 0, "Create purchase requisition (free text)", "manual")
    d.add("a1", "task", 2, 1, "Approve L1 (Head of Department)")
    d.add("rw", "task", 3, 0, "Rework & resubmit requisition")
    d.add("g1", "gw", 3, 1, "≥ €1,000?")
    d.add("a2", "task", 4, 1, "Approve L2 (Head of Procurement)")
    d.add("g2", "gw", 5, 1, "≥ €10,000?")
    d.add("a3", "task", 6, 1, "Approve L3 (CFO)")
    d.add("mav", "task", 3, 3, "Goods ordered by phone / e-mail (no PO)", "manual")
    d.add("po", "task", 7, 2, "Create PO manually in ERP")
    d.add("send", "task", 8, 2, "Send PO as PDF by e-mail")
    d.add("dlv", "task", 9, 3, "Deliver goods")
    d.add("gr", "task", 10, 0, "Record goods receipt")
    d.add("inv", "task", 10, 3, "Send invoice (paper / PDF)", "manual")
    d.add("key", "task", 10, 4, "Scan & key invoice manually", "manual")
    d.add("g3", "gw", 11, 4, "3-way match OK?")
    d.add("blk", "task", 12, 3, "Block; clarify variance with buyer, re-match", "manual")
    d.add("clr", "task", 11, 5, "Clear invoice, pay in weekly run")
    d.add("e", "end", 12, 5, "Paid")
    d.flow("s", "pr"); d.flow("pr", "a1", via="vfirst"); d.flow("a1", "g1")
    d.flow("g1", "a2", "yes"); d.flow("a2", "g2"); d.flow("g2", "a3", "yes")
    d.flow("a1", "rw", "rejected", via="vfirst")
    d.flow("rw", "pr", via="above")
    d.flow("g1", "po", "no", via="vfirst"); d.flow("g2", "po", "no", via="vfirst"); d.flow("a3", "po", via="vfirst")
    d.flow("po", "send"); d.flow("send", "dlv", via="vfirst"); d.flow("dlv", "inv"); d.flow("dlv", "gr", via="vfirst")
    d.flow("inv", "key"); d.flow("key", "g3"); d.flow("g3", "clr", "yes"); d.flow("g3", "blk", "no")
    d.flow("clr", "e")
    d.flow("s", "mav", "maverick", dashed=True, via="vfirst")
    d.flow("mav", "po", "retroactive PO", dashed=True)
    d.mark("a1", 1); d.mark("a2", 2); d.mark("mav", 3); d.mark("key", 4); d.mark("blk", 5); d.mark("clr", 6); d.mark("g3", 7)
    return d


def to_be():
    d = Diagram("TO-BE: Procure-to-Pay (target process)",
                "Guided buying, rule-based approvals, structured e-invoices and exception-only AP handling",
                ["Requester (department)", "Approvers (by exception)", "Procurement (Buyer)", "Supplier", "ERP / P2P system", "Accounts Payable & Treasury"],
                13, "gain")
    d.add("s", "start", 0, 0, "Demand arises")
    d.add("pr", "task", 1, 0, "Guided buying: catalog or requisition")
    d.add("bud", "task", 2, 4, "Budget check & approval rule engine", "system")
    d.add("g1", "gw", 3, 4, "Catalog & < €1,000?")
    d.add("a1", "task", 4, 1, "Approve (≥ €1,000; L2 only ≥ €10,000)")
    d.add("po", "task", 5, 4, "Auto-create & send PO", "system")
    d.add("cat", "task", 5, 2, "Maintain catalogs & frame contracts")
    d.add("dlv", "task", 6, 3, "Deliver goods")
    d.add("ein", "task", 7, 3, "Send e-invoice (XRechnung / ZUGFeRD)")
    d.add("gr", "task", 6, 0, "Confirm goods receipt (mobile)")
    d.add("match", "task", 8, 4, "Auto 3-way match (±2% / €50 tolerance) + duplicate check", "system")
    d.add("g2", "gw", 9, 4, "Exception?")
    d.add("exc", "task", 9, 5, "Resolve exception (SLA 2 days)")
    d.add("pay", "task", 10, 4, "Discount-optimised payment proposal", "system")
    d.add("run", "task", 11, 5, "Release payment run")
    d.add("e", "end", 12, 5, "Paid (on time, Skonto taken)")
    d.flow("s", "pr"); d.flow("pr", "bud", via="vfirst"); d.flow("bud", "g1")
    d.flow("g1", "po", "yes: auto-approved"); d.flow("g1", "a1", "no", via="vfirst"); d.flow("a1", "po", via="vfirst")
    d.flow("cat", "po", dashed=True)
    d.flow("po", "dlv", via="vfirst"); d.flow("dlv", "ein"); d.flow("dlv", "gr", via="vfirst"); d.flow("ein", "match", via="vfirst")
    d.flow("match", "g2"); d.flow("g2", "pay", "no"); d.flow("g2", "exc", "yes"); d.flow("exc", "pay"); d.flow("pay", "run")
    d.flow("run", "e")
    d.mark("g1", 1, "gain"); d.mark("a1", 2, "gain"); d.mark("cat", 3, "gain"); d.mark("ein", 4, "gain")
    d.mark("match", 5, "gain"); d.mark("pay", 6, "gain")
    return d


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "as_is.svg").write_text(as_is().svg(), encoding="utf-8")
    (OUT / "to_be.svg").write_text(to_be().svg(), encoding="utf-8")
    print(f"Wrote {OUT / 'as_is.svg'} and {OUT / 'to_be.svg'}")


if __name__ == "__main__":
    main()
