#!/usr/bin/env python3
"""Real-browser test of the social cards. The SAME layout tree that the server turns into an image is turned into DOM
in Chromium here, for every style x size x verse length, and checked: nothing overflows the card, the verse stays
inside its box and (for 9:16) inside the TikTok/Reels/Stories safe zone, text never collides with the header or footer,
and the font stays readable. Screenshots go to tests/browser/out/ for a look.

    pip install playwright && playwright install chromium ;  npm run test:cards
Note: the production image is rendered by satori, whose line breaking can differ slightly from Chromium's. The font-fit
keeps a safety margin for that; this test proves the layout logic, not satori's pixels.
"""
import functools, http.server, os, random, re, socketserver, subprocess, sys, tempfile, threading

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "tests", "browser", "out")

def strip_ts(path):
    js = "const {stripTypeScriptTypes:s}=require('node:module');process.stdout.write(s(require('fs').readFileSync(process.argv[1],'utf8')))"
    return subprocess.run(["node", "-e", js, path], capture_output=True, text=True, check=True).stdout

def texts():
    random.seed(11)
    words = "and the people said it was good but also nobody knew why the notifications kept arriving while someone refilled the coffee and declared a tradition of meetings that could have been messages notification-heavy extraordinarily".split()
    def mk(n):
        out = []
        while len(" ".join(out)) < n: out.append(random.choice(words))
        return " ".join(out)[:n].rstrip(" ,") + "."
    return {"tiny": "And it was good.", "short": mk(60), "medium": mk(140), "long": mk(260), "xlong": mk(380), "max": mk(500)}

PAGE = r"""<!doctype html><html><head><meta charset=utf-8><style>html,body{margin:0;background:#555}
*{box-sizing:border-box} #card *{margin:0} #card{font-family:'Liberation Serif',serif}</style></head><body><div id=card></div>
<script type=module>
import {cardTree} from './card-layout.js';
const UNITLESS=new Set(['lineHeight','opacity','fontWeight','flex','flexGrow','flexShrink','zIndex']);
function toDom(n){ if(typeof n==='string') return document.createTextNode(n);
  const el=document.createElement('div'); if(n.role) el.dataset.role=n.role;
  for(const [k,v] of Object.entries(n.style)){ el.style[k]=(typeof v==='number'&&!UNITLESS.has(k))?v+'px':String(v); }
  n.children.forEach(c=>el.appendChild(toDom(c))); return el; }
window.render=function(opts){ const {root,fontSize}=cardTree(opts); const c=document.getElementById('card'); c.innerHTML=''; c.appendChild(toDom(root)); return fontSize; };
window.check=function(safeTop,safeBottom){
  const root=document.querySelector('[data-role=root]'), rr=root.getBoundingClientRect(), problems=[];
  const q=(r)=>document.querySelector('[data-role='+r+']').getBoundingClientRect();
  const text=q('text'), top=q('top'), bottom=q('bottom'), mid=q('middle');
  root.querySelectorAll('*').forEach(e=>{ const r=e.getBoundingClientRect(); if(r.width&&(r.left<rr.left-1||r.right>rr.right+1||r.top<rr.top-1||r.bottom>rr.bottom+1)) problems.push('element outside the card: '+(e.dataset.role||e.tagName)); });
  const block=q('textblock');
  if(block.top<mid.top-1||block.bottom>mid.bottom+1) problems.push('verse overflows its box ('+Math.round(block.height)+' > '+Math.round(mid.height)+')');
  if(text.top<top.bottom-1) problems.push('verse collides with the header');
  if(text.bottom>bottom.top+1) problems.push('verse collides with the footer');
  if(safeTop&&text.top<safeTop) problems.push('verse inside the top UI zone');
  if(safeBottom&&text.bottom>rr.height-safeBottom) problems.push('verse inside the bottom UI zone');
  const hair=q('hair'); if(top.top<hair.top+6) problems.push('header touches the inner rule'); if(bottom.bottom>hair.bottom-6) problems.push('footer touches the inner rule');
  const frame=q('frame'); if(text.left<frame.left+4||text.right>frame.right-4) problems.push('verse touches the frame');
  return {problems, textH:Math.round(text.height), boxH:Math.round(mid.height)};
};
</script></body></html>"""

def main():
    from playwright.sync_api import sync_playwright
    sys.path.insert(0, os.path.join(ROOT, "tests", "browser")); 
    tmp = tempfile.mkdtemp(); os.makedirs(OUT, exist_ok=True)
    open(os.path.join(tmp, "card.js"), "w").write(strip_ts(os.path.join(ROOT, "lib/card.ts")))
    open(os.path.join(tmp, "card-layout.js"), "w").write(strip_ts(os.path.join(ROOT, "lib/card-layout.ts")).replace("./card.ts", "./card.js"))
    open(os.path.join(tmp, "harness.html"), "w").write(PAGE)
    fmts = {"x": (1200, 675, 0, 0), "square": (1080, 1080, 0, 0), "portrait": (1080, 1350, 0, 0), "story": (1080, 1920, 250, 340)}
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Q, directory=tmp)); port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    bad = total = 0
    with sync_playwright() as p:
        b = p.chromium.launch()
        for fmt, (w, h, st, sb) in fmts.items():
            pg = b.new_page(viewport={"width": w, "height": h}); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(f"http://127.0.0.1:{port}/harness.html"); pg.wait_for_function("typeof window.render === 'function'")
            for style in ("parchment", "dark"):
                line = []
                for name, text in texts().items():
                    ref = "The Book of Technology 12:20" if name == "max" else "Genesis 1:16"
                    fs = pg.evaluate("(o)=>render(o)", {"text": text, "reference": ref, "style": style, "format": fmt, "domain": "theinternetbible.example"})
                    pg.evaluate("document.fonts.ready.then(()=>0)")
                    r = pg.evaluate(f"check({st},{sb})"); total += 1
                    problems = list(r["problems"]) + ([f"font too small ({fs}px)"] if fs < 26 else []) + [f"JS error: {e}" for e in errs[:1]]
                    line.append(f"{name}:{fs}px")
                    if problems: bad += 1; print(f"BAD {fmt:8s} {style:9s} {name:7s} {problems}")
                    if name in ("tiny", "max"): pg.screenshot(path=os.path.join(OUT, f"{style}-{fmt}-{name}.png"))
                print(f"ok  {fmt:8s} {style:9s} fonts " + "  ".join(line))
            pg.close()
        b.close()
    print(f"\n{bad} problem(s) in {total} cards"); sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
