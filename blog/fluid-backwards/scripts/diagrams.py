"""Schematic diagrams of the network for the blog (inline SVG).  Writes each one into web/blog/index.html between
<!-- diagram:NAME --> and <!-- /diagram:NAME --> markers.  Layout facts are from the Poseidon-T config and scOT/model.py:
patch 4 (conv), embed 48, depths [4,4,4,4], heads 3/6/12/24, window 16 (level 1: 4 windows, deeper: one), merge 2x2,
ConvNeXt skip blocks [2,2,2,0] added to the decoder, conditional layer norms LN(z) a(t) + b(t) after attention and MLP
(Swin V2 post-norm), patch recovery = transposed conv 4x4 + 5x5 conv.  Run: python web/scripts/diagrams.py"""
import re
from pathlib import Path

INK, SOFT, LINE, WASH, TOK = "#1b1d24", "#5a5f6e", "#9aa1b1", "#eef1f7", "#d5dbe8"
TEAL, VAL, JVP = "#00806a", "#c2551c", "#1f6fc9"
VAL_T, JVP_T = "#fdf0e8", "#e9f2fc"
PAGE = Path(__file__).resolve().parents[1] / "blog" / "index.html"


def defs(p, colors):
    return "<defs>" + "".join(
        f'<marker id="{p}{n}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
        f'<path d="M0 1 L9 5 L0 9 z" fill="{c}"/></marker>' for n, c in colors.items()) + "</defs>"


def text(x, y, s, size=13, fill=INK, anchor="start", weight=400, italic=False):
    st = ' font-style="italic"' if italic else ""
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}"{st}>{s}</text>'


def box(x, y, w, h, stroke=LINE, fill="#fff", rx=6, sw=1.2):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'


def arrow(d, m, color=INK, dash=False, sw=1.5):
    da = ' stroke-dasharray="5 4"' if dash else ""
    return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{sw}"{da} marker-end="url(#{m})"/>'


def tbadge(x, y):
    return (f'<circle cx="{x}" cy="{y}" r="8.5" fill="{TEAL}"/>'
            + text(x, y + 4, "t", 12, "#fff", "middle", 600, True))


def grid(cx, cy, s, n, windows):
    """A square of n x n tokens; thick lines mark the attention windows (windows x windows of them)."""
    x0, y0, c = cx - s / 2, cy - s / 2, s / n
    o = [f'<rect x="{x0}" y="{y0}" width="{s}" height="{s}" fill="{TOK}"/>']
    o += [f'<path d="' + "".join(f"M{x0 + i * c:.2f} {y0}v{s}M{x0} {y0 + i * c:.2f}h{s}" for i in range(1, n))
          + '" stroke="#fff" stroke-width="0.6"/>']
    w = s / windows
    o += [f'<path d="' + "".join(f"M{x0 + i * w:.2f} {y0}v{s}M{x0} {y0 + i * w:.2f}h{s}" for i in range(1, windows))
          + f'" stroke="{INK}" stroke-width="1.4"/>' if windows > 1 else ""]
    o += [f'<rect x="{x0}" y="{y0}" width="{s}" height="{s}" fill="none" stroke="{INK}" stroke-width="1.4"/>']
    return "".join(o)


def stack(cx, y0, s, labels):
    """Four channels as offset squares, back to front."""
    o, d = [], 5
    for i, lab in enumerate(labels):
        x, y = cx - s / 2 + (len(labels) - 1 - i) * d, y0 + i * d
        o.append(f'<rect x="{x}" y="{y}" width="{s}" height="{s}" fill="{TOK if i < 3 else "#fff"}" stroke="{INK}" stroke-width="1.2"/>')
    o.append(text(cx, y0 + 3 * d + s / 2 + 5, "ρ, v<tspan font-size='10' dy='3'>x</tspan><tspan dy='-3'>, v</tspan><tspan font-size='10' dy='3'>y</tspan><tspan dy='-3'>, p</tspan>", 12, SOFT, "middle"))
    return "".join(o)


def svg(name, w, h, label, body):
    return (f'<svg viewBox="0 0 {w} {h}" role="img" aria-label="{label}" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">'
            + body + "</svg>")


# ---------------------------------------------------------------- 1. the U
def unet():
    W, H = 760, 470
    xt_e, xb_e, xb_d, xt_d, bw, bh = 95, 150, 460, 665, 150, 46
    levels = [(176, 72, 32, 48, 2), (266, 52, 16, 96, 1), (350, 36, 8, 192, 1), (428, 24, 4, 384, 1)]
    o = [defs("ua", {"k": INK, "s": SOFT})]
    # input and output
    o.append(stack(xt_e, 12, 64, "ρuvp"))
    o.append(text(170, 34, "the state now", 13, INK, weight=600))
    o.append(text(170, 52, "128 × 128 pixels", 12, SOFT))
    o.append(stack(xt_d, 12, 64, "ρuvp"))
    o.append(text(622, 34, "the state a time t later", 13, INK, "end", 600))
    o.append(text(622, 52, "128 × 128 pixels", 12, SOFT, "end"))
    o.append(arrow(f"M{xt_e} 95 V{levels[0][0] - 39}", "uak"))
    o.append(text(xt_e + 10, 113, "cut into 4 × 4-pixel patches,", 12, SOFT))
    o.append(text(xt_e + 10, 128, "each becomes 48 numbers", 12, SOFT))
    o.append(arrow(f"M{xt_d} {levels[0][0] - 39} V95", "uak"))
    o.append(text(xt_d - 10, 113, "patches back to pixels,", 12, SOFT, "end"))
    o.append(text(xt_d - 10, 128, "then a 5 × 5 smoothing", 12, SOFT, "end"))
    # time
    o.append(box(325, 20, 110, 30, TEAL, "#e6f4f1", 15))
    o.append(text(380, 40, "time step t", 13, TEAL, "middle", 600))
    o.append(text(372, 76, "enters every block marked", 12, SOFT, "middle"))
    o.append(tbadge(460, 72))
    for k, (y, s, n, c, win) in enumerate(levels):
        size = f"{n} × {n} patches of {c}"
        o.append(grid(xt_e, y, s, n, win)); o.append(grid(xt_d, y, s, n, win))
        for xb in (xb_e, xb_d):
            o.append(box(xb, y - bh / 2, bw, bh))
            o.append(text(xb + bw / 2, y - 4, "4 Swin blocks", 13, INK, "middle", 600))
            o.append(text(xb + bw / 2, y + 13, size, 12, SOFT, "middle"))
            o.append(tbadge(xb + bw - 2, y - bh / 2 + 2))
        if k < 3:   # shortcut through two ConvNeXt blocks, added after the decoder's split
            o.append(f'<path d="M{xb_e + bw} {y} H{338}" stroke="{INK}" stroke-width="1.5"/>')
            o.append(box(338, y - 15, 84, 30, LINE, WASH))
            o.append(text(380, y + 5, "2 ConvNeXt", 12, INK, "middle"))
            o.append(tbadge(420, y - 13))
            o.append(arrow(f"M422 {y} H{xb_d - 19}", "uak"))
            o.append(f'<circle cx="{xb_d - 11}" cy="{y}" r="7" fill="#fff" stroke="{INK}" stroke-width="1.4"/>'
                     f'<path d="M{xb_d - 15} {y}h8M{xb_d - 11} {y - 4}v8" stroke="{INK}" stroke-width="1.4"/>')
            o.append(f'<path d="M{xb_d - 4} {y} H{xb_d}" stroke="{INK}" stroke-width="1.5"/>')
            yn = levels[k + 1][0]
            o.append(arrow(f"M{xb_e + bw / 2} {y + bh / 2} V{yn - bh / 2 - 2}", "uak"))
            o.append(text(xb_e + bw / 2 + 9, (y + yn) / 2 + 4, "merge 2 × 2", 12, SOFT))
            o.append(arrow(f"M{xb_d + bw / 2} {yn - bh / 2} V{y + bh / 2 + 2}", "uak"))
            o.append(text(xb_d + bw / 2 - 9, (y + yn) / 2 + 4, "split each in 4", 12, SOFT, "end"))
        else:
            o.append(arrow(f"M{xb_e + bw} {y} H{xb_d - 2}", "uak"))
            o.append(text(380, y + 18, "whole flow, one window", 12, SOFT, "middle"))
    o.append(text(380, 128, "shortcuts keep the fine detail", 12, SOFT, "middle"))
    o.append(text(20, H - 8, "down: fewer, richer patches", 12, SOFT))
    o.append(text(W - 20, H - 8, "up: back to full detail", 12, SOFT, "end"))
    return svg("unet", W, H, "Diagram of Poseidon-T. The state is cut into 32 by 32 patches of 48 numbers. Four levels of four Swin blocks merge patches 2 by 2 on the way down, to 4 by 4 patches of 384 numbers, and split them on the way up. Shortcuts with two ConvNeXt blocks join the two sides at the top three levels. The lead time enters every block. Patches are turned back into pixels at the end.", "".join(o))


# ---------------------------------------------------------------- 2. one block
def block():
    W, H, y = 760, 250, 118
    o = [defs("ba", {"k": INK, "t": TEAL})]
    o.append(text(14, y + 5, "patches", 13, INK, weight=600))
    o.append(arrow(f"M74 {y} H104", "bak"))
    o.append(box(106, y - 27, 150, 54)); o.append(text(181, y - 4, "attention", 13, INK, "middle", 600))
    o.append(text(181, y + 14, "inside each window", 12, SOFT, "middle"))
    o.append(arrow(f"M256 {y} H282", "bak"))
    o.append(box(284, y - 20, 92, 40, TEAL, "#e6f4f1")); o.append(text(330, y + 5, "norm", 13, TEAL, "middle", 600))
    o.append(arrow(f"M376 {y} H394", "bak"))
    plus = lambda x: (f'<circle cx="{x}" cy="{y}" r="9" fill="#fff" stroke="{INK}" stroke-width="1.4"/>'
                      f'<path d="M{x - 5} {y}h10M{x} {y - 5}v10" stroke="{INK}" stroke-width="1.4"/>')
    o.append(plus(404))
    o.append(arrow(f"M413 {y} H440", "bak"))
    o.append(box(442, y - 27, 130, 54)); o.append(text(507, y - 4, "small network", 13, INK, "middle", 600))
    o.append(text(507, y + 14, "each patch alone", 12, SOFT, "middle"))
    o.append(arrow(f"M572 {y} H596", "bak"))
    o.append(box(598, y - 20, 92, 40, TEAL, "#e6f4f1")); o.append(text(644, y + 5, "norm", 13, TEAL, "middle", 600))
    o.append(arrow(f"M690 {y} H{708}", "bak"))
    o.append(plus(718))
    o.append(arrow(f"M727 {y} H750", "bak"))
    # shortcuts over the top
    o.append(arrow(f"M88 {y} V40 H404 V{y - 11}", "bak"))
    o.append(arrow(f"M424 {y} V40 H718 V{y - 11}", "bak"))
    o.append(text(246, 32, "the patch keeps what it had", 12, SOFT, "middle"))
    o.append(text(571, 32, "and again", 12, SOFT, "middle"))
    # time
    o.append(box(380, 196, 124, 30, TEAL, "#e6f4f1", 15)); o.append(text(442, 216, "time step t", 13, TEAL, "middle", 600))
    o.append(arrow(f"M400 196 V{y + 34} H330 V{y + 22}", "bat"))
    o.append(arrow(f"M484 196 V{y + 34} H644 V{y + 22}", "bat"))
    o.append(text(180, 190, "norm: rescale each patch’s numbers,", 12, SOFT, "middle"))
    o.append(text(180, 206, "then stretch by a(t) and shift by b(t)", 12, SOFT, "middle"))
    o.append(text(650, 206, "a, b: learned straight lines in t", 12, SOFT, "middle"))
    return svg("block", W, H, "Diagram of one Swin block. Patches pass through attention inside their window, a normalization, and are added to what they had. Then a small network acts on each patch alone, followed by another normalization and another addition. The lead time sets the stretch and shift of both normalizations.", "".join(o))


# ---------------------------------------------------------------- 3. training with JVPs
def train():
    W, H = 760, 330
    o = [defs("ta", {"k": INK, "v": VAL, "j": JVP, "s": SOFT})]
    # inputs on buses
    o.append(text(20, 22, "a training start x", 13, INK, weight=600))
    o.append(text(20, 318, "a nudge v", 13, INK, weight=600))
    o.append(f'<path d="M62 30 V222" stroke="{INK}" stroke-width="1.5" fill="none"/>')
    o.append(f'<path d="M84 304 V92" stroke="{INK}" stroke-width="1.5" fill="none"/>')
    o.append(arrow("M62 62 H128", "tak"))
    o.append(arrow("M84 92 H128", "tak"))
    o.append(f'<path d="M64 222 H80 M88 222 H128" stroke="{INK}" stroke-width="1.5"/>')
    o.append(arrow("M127 222 H128", "tak"))
    o.append(arrow("M84 252 H128", "tak"))
    # the simulator, once
    o.append(box(130, 36, 180, 80, LINE, WASH))
    o.append(text(220, 62, "simulator", 14, INK, "middle", 600))
    o.append(text(220, 80, "once, before training", 12, SOFT, "middle"))
    o.append(text(220, 97, "carries the nudge along", 12, SOFT, "middle"))
    # the network, every step
    o.append(box(130, 196, 180, 80, LINE, "#fff"))
    o.append(text(220, 222, "Poseidon", 14, INK, "middle", 600))
    o.append(text(220, 240, "every training step", 12, SOFT, "middle"))
    o.append(text(220, 257, "carries the nudge along", 12, SOFT, "middle"))
    # outputs
    o.append(arrow("M310 92 H440 V131", "tav", VAL)); o.append(text(318, 86, "S(x)", 13, VAL, weight=600, italic=False))
    o.append(arrow("M310 56 H630 V131", "taj", JVP)); o.append(text(318, 50, "J<tspan font-size='10' dy='3'>S</tspan><tspan dy='-3'> v</tspan>", 13, JVP, weight=600))
    o.append(arrow("M310 222 H440 V185", "tav", VAL)); o.append(text(318, 216, "f(x)", 13, VAL, weight=600))
    o.append(arrow("M310 252 H630 V185", "taj", JVP)); o.append(text(318, 246, "J<tspan font-size='10' dy='3'>f</tspan><tspan dy='-3'> v</tspan>", 13, JVP, weight=600))
    # losses
    o.append(box(365, 133, 150, 50, VAL, VAL_T)); o.append(text(440, 154, "values", 13, VAL, "middle", 600))
    o.append(text(440, 172, "always", 12, SOFT, "middle"))
    o.append(box(555, 133, 150, 50, JVP, JVP_T)); o.append(text(630, 154, "JVPs × λ", 13, JVP, "middle", 600))
    o.append(text(630, 172, "second stage, λ = 0.03", 12, SOFT, "middle"))
    o.append(text(535, 164, "+", 16, INK, "middle", 600))
    # backward pass
    o.append(arrow("M705 158 H738 V300 H220 V278", "tas", SOFT, dash=True))
    o.append(text(480, 294, "gradients update the weights", 12, SOFT, "middle"))
    o.append(text(220, 140, "1 run with 1 nudge", 12, SOFT, "middle"))
    o.append(text(220, 156, "= 3.3 plain runs of time", 12, SOFT, "middle"))
    return svg("train", W, H, "Diagram of training with JVPs. A training start x and a nudge v go to the simulator once, before training, which returns the end S(x) and its response J_S v. Every training step, Poseidon returns f(x) and J_f v from the same inputs. The values are compared always; the responses are compared, with weight lambda, in the second stage. Gradients of the sum update the network's weights.", "".join(o))


# ---------------------------------------------------------------- 4. the inverse solve
def solve():
    W, H = 760, 385
    o = [defs("sa", {"k": INK, "v": VAL, "j": JVP})]
    halo = lambda x, y, t, c, a="middle", w=600: (f'<text x="{x}" y="{y}" font-size="12" fill="{c}" text-anchor="{a}" font-weight="{w}" '
                                                  f'stroke="#fbfbfd" stroke-width="5" paint-order="stroke">{t}</text>')
    two = lambda x, y, w, h, a, b, st=LINE, fi="#fff", ca=INK: (box(x, y, w, h, st, fi) + text(x + w / 2, y + h / 2 - 3, a, 13, ca, "middle", 600)
                                                               + text(x + w / 2, y + h / 2 + 14, b, 12, SOFT, "middle"))
    # three passes, coarse to fine
    o.append(text(170, 36, "the loop runs 3 times", 12, SOFT, "end"))
    for k, (a, x) in enumerate((("broad: up to 12", 180), ("finer: up to 12", 330), ("all: up to 40", 480))):
        o.append(box(x, 18, 120, 28, LINE, WASH, 14)); o.append(text(x + 60, 37, a, 12, INK, "middle"))
        if k < 2: o.append(arrow(f"M{x + 122} 32 H{x + 148}", "sak"))
    # the loop
    o.append(two(10, 70, 130, 50, "rough start", "no network"))
    o.append(arrow("M140 95 H178", "sak"))
    o.append(two(180, 70, 140, 50, "guess", "74 unknowns"))
    o.append(two(420, 70, 140, 50, "Poseidon", "two jumps"))
    o.append(two(420, 220, 140, 50, "compare", "noise + network error"))
    o.append(two(180, 220, 140, 50, "correct the guess", "Gauss–Newton step"))
    o.append(two(610, 220, 140, 50, "the noisy picture", "of the end, d"))
    o.append(arrow("M320 95 H418", "sak")); o.append(text(369, 88, "its start", 12, SOFT, "middle"))
    o.append(arrow("M490 120 V218", "sav", VAL)); o.append(text(498, 174, "f(x)", 13, VAL, weight=600))
    o.append(arrow("M420 245 H322", "sak")); o.append(text(371, 238, "misfit", 12, SOFT, "middle"))
    o.append(arrow("M250 220 V122", "sak")); o.append(text(242, 174, "new guess", 12, SOFT, "end"))
    o.append(arrow("M610 245 H562", "sak"))
    o.append(arrow("M436 120 L304 218", "saj", JVP))
    o.append(halo(372, 174, "J: 74 responses", JVP))
    o.append(text(20, 160, "about 40 s", 12, SOFT)); o.append(text(20, 176, "on one GPU", 12, SOFT))
    # hand-over to the simulator
    o.append(arrow("M250 270 V308", "sak")); o.append(text(258, 294, "its answer, and JᵀJ: the shape of the valley", 12, SOFT))
    o.append(two(180, 310, 380, 50, "simulator: a few last steps", "about 5 to 8 gradients through all 2,200 steps", LINE, WASH))
    o.append(arrow("M560 335 H608", "sak"))
    o.append(two(610, 310, 140, 50, "the start", "misfit at the noise"))
    o.append(text(20, 330, "about 40 s more", 12, SOFT))
    return svg("solve", W, H, "Diagram of the inverse solve. A rough start, made without a network, becomes the first guess of 74 unknowns. Poseidon predicts the end from it in two jumps; the prediction is compared with the noisy picture, and the misfit and the network's 74 responses J give a Gauss-Newton correction and a new guess. The loop runs three times, from broad features to all of them. Its answer and J transpose J, the shape of the valley, go to the simulator, which takes a few last steps until the misfit is at the noise level.", "".join(o))


FIGS = dict(unet=unet, block=block, train=train, solve=solve)

if __name__ == "__main__":
    html = PAGE.read_text()
    for name, fn in FIGS.items():
        pat = re.compile(rf"(<!-- diagram:{name} -->)(.*?)(<!-- /diagram:{name} -->)", re.S)
        assert pat.search(html), f"marker for {name} missing"
        html = pat.sub(lambda m: m.group(1) + fn() + m.group(3), html)
    PAGE.write_text(html)
    print("wrote", ", ".join(FIGS))
