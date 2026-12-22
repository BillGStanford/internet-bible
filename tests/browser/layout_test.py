#!/usr/bin/env python3
"""Real-browser layout test for the open book. Uses the project's ACTUAL stylesheet, the same measuring code
(extracted from components/BookReader.tsx) and the same pagination (lib/paginate.ts), then checks every page at
several screen sizes for: overflow, the write box staying inside its page, the pager/folio never overlapping,
and every verse being an exact whole number of text lines (no stray inflated lines).

    pip install playwright && playwright install chromium
    npm run test:layout          (needs Node 22.13+ for module.stripTypeScriptTypes)
"""
import functools, http.server, json, os, random, re, socketserver, subprocess, sys, tempfile, threading

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
VIEWS = {"desktop": (1520, 867), "laptop": (1280, 720), "tablet": (1000, 800), "phone": (390, 844), "small phone": (360, 640)}

def strip_ts(path):
    js = "const {stripTypeScriptTypes:s}=require('node:module');process.stdout.write(s(require('fs').readFileSync(process.argv[1],'utf8')))"
    return subprocess.run(["node", "-e", js, path], capture_output=True, text=True, check=True).stdout

def scenarios():
    random.seed(4)
    words = "and the people said it was good but also nobody knew why the notifications kept coming while someone refilled the coffee and declared a tradition of meetings that could have been messages".split()
    def body(n):
        out = []
        while len(" ".join(out)) < n: out.append(random.choice(words))
        return " ".join(out)[:n].rstrip() + "."
    def mk(bodies, title="Genesis"):
        return [{"id": f"id{i}", "seq": i + 1, "chapter_no": i // 20 + 1, "verse_no": i % 20 + 1, "body": t,
                 "book": {"slug": "genesis", "title": title, "subtitle": "The Beginning of Everything"}} for i, t in enumerate(bodies)]
    demo = ["In the beginning, there was nothing, and then someone asked if the Wi-Fi password was available.",
            "And the people saw that the Wi-Fi was free, and they did not question who paid the bill.",
            "Then came the advertisements, and lo, they were everywhere.", "And it was good.",
            "And the people said, “This must be a sign,” and they scrolled for hours.", "Genuinely, like lowkey tho"] * 3
    return {"demo": mk(demo), "mixed60": mk([body(random.choice([20, 60, 140, 260, 380, 500])) for _ in range(60)]),
            "long40": mk([body(500) for _ in range(40)]), "short100": mk([body(random.choice([12, 30, 70])) for _ in range(100)]), "longname": mk([body(80) for _ in range(30)], title="The Book of Technology and Other Long Names"), "empty": []}

def build(tmp):
    css = re.sub(r"@tailwind [a-z]+;", "", open(os.path.join(ROOT, "app/globals.css")).read())
    css = css.replace('var(--font-serif), "EB Garamond", Georgia', '"Liberation Serif", "EB Garamond", Georgia, serif')
    css = "*,*::before,*::after{box-sizing:border-box}\n" + css
    tsx = open(os.path.join(ROOT, "components/BookReader.tsx")).read()
    helpers = tsx[tsx.index("const ORN"):tsx.index("export function BookReader")]
    helpers = (helpers.replace("(v: BookVerse): HTMLElement", "(v)").replace("(minutes: number): HTMLElement", "(minutes)")
               .replace("(el: HTMLElement)", "(el)"))
    open(os.path.join(tmp, "paginate.js"), "w").write(strip_ts(os.path.join(ROOT, "lib/paginate.ts")))
    page = r"""<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>__CSS__</style></head><body><div id=root></div>
<script type=module>
import {paginate} from './paginate.js';
const SCEN=__SCEN__;
__HELPERS__
const spreadLeft=(p)=>p%2===1?p:p-1;
const verses=SCEN[new URLSearchParams(location.search).get('s')||'demo'];
const isMobile=matchMedia('(max-width: 899px)').matches;
const esc=(s)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
function pageHtml(side,pageNo,vs,isTail,active){
  const first=vs[0]; const head=first?first.book.title+' '+first.chapter_no:'';
  const body=vs.map((v,i)=>{const w=buildWrap(v); if(i%3===0) w.querySelector('.vcol').insertAdjacentHTML('afterbegin','<span class="cite">▲1.2k</span>'); return w.outerHTML;}).join('')+(isTail?buildCta(10).outerHTML:'');
  const pager=side==='right'?'<nav class="pager pager-in"><button>← Previous</button><span class="mid">Verse 17 of an Unfinished World</span><button>Next →</button></nav>':'';
  return `<section class="leaf ${side}${active?' is-active':''}"><article class="page"><header class="run">${side==='left'?`<span class="run-brand">The Internet Bible</span><span class="run-chap">${esc(head)}</span>`:`<span class="run-chap">${esc(head)}</span><span class="run-brand">The Internet Bible</span>`}</header><div class="page-body">${body}</div>${pager}<footer class="folio">${pageNo}</footer></article></section>`;
}
function mount(l,pages,activePage){
  const lv=pages[l-1]||[], rv=pages[l]||[], total=pages.length;
  document.getElementById('root').innerHTML=`<main class="book-wrap"><div class="book"><div class="block">${pageHtml('left',l,lv,total===l,activePage===l)}${pageHtml('right',l+1,rv,total===l+1,activePage===l+1)}</div><nav class="pager pager-out"><button>← Previous</button><span class="mid"></span><button>Next →</button></nav><aside class="rail"><form><input type="search"></form><nav><h2>Table of contents</h2><ul><li>Genesis</li></ul></nav></aside></div></main>`;
}
window.run=async function(){
  await document.fonts.ready; mount(1,[[]],1);
  const block=document.querySelector('.block');
  const lb=block.querySelector('.leaf.left .page-body'), rb=block.querySelector('.leaf.right .page-body');
  const L=contentBox(lb), R=contentBox(rb);
  const mk=(w)=>{const h=document.createElement('div');h.className='page-body measure';h.style.width=w+'px';block.appendChild(h);return h;};
  const hl=mk(L.outerW), hr=mk(R.outerW);
  const left=verses.map(buildWrap), right=verses.map(buildWrap);
  left.forEach(n=>hl.appendChild(n)); right.forEach(n=>hr.appendChild(n));
  const cl=buildCta(10), cr=buildCta(10); hl.appendChild(cl); hr.appendChild(cr);
  const items=verses.map((v,i)=>({id:v.id,hL:Math.ceil(left[i].getBoundingClientRect().height),hR:Math.ceil(right[i].getBoundingClientRect().height)}));
  const ctaH=Math.ceil(Math.max(cl.getBoundingClientRect().height,cr.getBoundingClientRect().height)); hl.remove(); hr.remove();
  const caps={capL:Math.floor(L.h)-3,capR:Math.floor(R.h)-3,ctaH};
  const ids=paginate(items,caps), byId=new Map(verses.map(v=>[v.id,v]));
  window.__pages=ids.map(p=>p.map(id=>byId.get(id))); window.__mobile=isMobile;
  return {pages:window.__pages.length,caps,perPage:window.__pages.map(p=>p.length),ids:ids.flat().length,total:verses.length};
};
window.show=(page)=>mount(spreadLeft(page),window.__pages,page);
window.inspect=function(page){
  const pages=window.__pages, l=spreadLeft(page), out=[];
  for(const pn of (window.__mobile?[page]:[l,l+1])){
    const leaf=document.querySelector('.leaf.'+(pn===l?'left':'right')), body=leaf.querySelector('.page-body'), br=body.getBoundingClientRect();
    const blk=document.querySelector('.block').getBoundingClientRect(), lr=leaf.getBoundingClientRect();
    const rec={page:pn,verses:(pages[pn-1]||[]).length,overflow:Math.max(body.scrollHeight-body.clientHeight, Math.round(lr.bottom-blk.bottom), Math.round(leaf.querySelector('.page').scrollHeight-leaf.querySelector('.page').clientHeight))};
    const btn=body.querySelector('.write-btn'); if(btn){const r=btn.getBoundingClientRect(); rec.ctaInside=r.bottom<=br.bottom+0.5&&r.top>=br.top-0.5;}
    const pager=leaf.querySelector('.pager-in');
    if(pager&&getComputedStyle(pager).display!=='none'){const pr=pager.getBoundingClientRect(); rec.pagerBelowBody=pr.top>=br.bottom-0.5; if(btn){const r=btn.getBoundingClientRect(); rec.pagerOverlapsCta=!(pr.top>=r.bottom||pr.bottom<=r.top);} rec.pagerOneLine=pager.querySelector('button').getBoundingClientRect().height<40;}
    const vt=body.querySelector('.vt'); const lh=vt?parseFloat(getComputedStyle(vt).lineHeight):30; let uneven=0;
    body.querySelectorAll('.verse').forEach(p=>{const r=p.getBoundingClientRect().height/lh; if(Math.abs(r-Math.round(r))>0.06) uneven++;}); rec.uneven=uneven;
    // gutter checks. Hover state: icons visible, citation hidden. Resting state: citation visible, icons hidden.
    let toolsHit=0, citeHit=0; const verseEls=[...body.querySelectorAll('.verse')];
    const hit=(a,b)=>a.left<b.right-0.5&&a.right>b.left+0.5&&a.top<b.bottom-1&&a.bottom>b.top+1;
    verseEls.forEach((v,i)=>{ const tools=v.querySelector('.vtools'), cite=v.querySelector('.cite');
      const rg=document.createRange(); rg.selectNodeContents(v.querySelector('.vn')); const vn=rg.getBoundingClientRect(), vt=v.querySelector('.vt').getBoundingClientRect(), vr=v.getBoundingClientRect();
      tools.style.opacity=1; const tr=tools.getBoundingClientRect();
      if(hit(tr,vn)) toolsHit++;                               // icons vs own number
      if(tr.right>vt.left+0.5) toolsHit++;                     // icons must stay inside the gutter
      if(tr.bottom>vr.bottom+0.5||tr.top<vr.top-0.5) toolsHit++; // and inside their own verse (never reach a neighbour)
      if(cite){ const cr=cite.getBoundingClientRect(); if(hit(cr,vn)) citeHit++; if(cr.right>vt.left+0.5) citeHit++; if(cr.bottom>vr.bottom+0.5) citeHit++; }
    });
    rec.toolsOverlap=toolsHit; rec.citeOverlap=citeHit;
    rec.folioBelow=leaf.querySelector('.folio').getBoundingClientRect().top>=br.bottom-0.5;
    out.push(rec);
  } return out;
};
</script></body></html>"""
    page = page.replace("__CSS__", css).replace("__SCEN__", json.dumps(scenarios())).replace("__HELPERS__", helpers)
    open(os.path.join(tmp, "harness.html"), "w").write(page)

def main():
    from playwright.sync_api import sync_playwright
    tmp = tempfile.mkdtemp(); build(tmp)
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Q, directory=tmp))
    port = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
    bad = 0
    with sync_playwright() as p:
        b = p.chromium.launch()
        for vn, (w, h) in VIEWS.items():
            for s in scenarios():
                pg = b.new_page(viewport={"width": w, "height": h}); errs = []
                pg.on("pageerror", lambda e: errs.append(str(e)))
                pg.goto(f"http://127.0.0.1:{port}/harness.html?s={s}"); info = pg.evaluate("run()")
                issues = []
                if info["ids"] != info["total"]: issues.append(("VERSES LOST OR DUPLICATED", info))
                mob = pg.evaluate("window.__mobile")
                for pn in (range(1, info["pages"] + 1) if mob else range(1, info["pages"] + 1, 2)):
                    pg.evaluate(f"show({pn})")
                    for r in pg.evaluate(f"inspect({pn})"):
                        if r["overflow"] > 1 and r["verses"] != 1: issues.append(("OVERFLOW", r))
                        if r.get("ctaInside") is False: issues.append(("WRITE BOX OUTSIDE PAGE", r))
                        if r.get("pagerBelowBody") is False or r.get("pagerOverlapsCta"): issues.append(("PAGER OVERLAP", r))
                        if r.get("pagerOneLine") is False: issues.append(("PAGER WRAPS", r))
                        if r["uneven"]: issues.append(("STRAY LINE IN VERSE", r))
                        if r["toolsOverlap"]: issues.append(("HOVER ICONS OVERLAP", r))
                        if r["citeOverlap"]: issues.append(("CITATION OVERLAPS NUMBER", r))
                        if r["folioBelow"] is False: issues.append(("FOLIO OVERLAP", r))
                ok = not issues and not errs; bad += 0 if ok else 1
                print(f"{'OK ' if ok else 'BAD'} {vn:11s} {s:9s} pages={info['pages']:3d}")
                for i in issues[:3]: print("     ", i)
                for e in errs[:2]: print("      JS error:", e)
                pg.close()
        b.close()
    print(f"\n{bad} failing configuration(s)"); sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
