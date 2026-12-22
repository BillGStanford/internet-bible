"use client";
import { useCallback, useEffect, useRef, useState, type TextareaHTMLAttributes } from "react";

const COPY = ["boxSizing", "width", "fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "lineHeight", "textTransform",
  "wordSpacing", "textIndent", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderStyle"] as const;

/** Where the caret sits inside the textarea, measured with an invisible twin that wraps text the same way. */
function caretPoint(ta: HTMLTextAreaElement) {
  const css = getComputedStyle(ta);
  const twin = document.createElement("div");
  for (const k of COPY) twin.style[k] = css[k];
  Object.assign(twin.style, { position: "absolute", visibility: "hidden", top: "0", left: "0", whiteSpace: "pre-wrap", overflowWrap: "break-word", overflow: "hidden" });
  // match the textarea's text width when it shows a scrollbar
  twin.style.width = `${ta.clientWidth + parseFloat(css.borderLeftWidth) + parseFloat(css.borderRightWidth)}px`;
  twin.textContent = ta.value.slice(0, ta.selectionEnd);
  const mark = document.createElement("span");
  // the rest of the text goes in the marker, so words wrap exactly as they do in the textarea
  mark.textContent = ta.value.slice(ta.selectionEnd) || "\u200b";
  twin.appendChild(mark);
  ta.parentElement!.appendChild(twin);
  const line = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.4;
  const x = mark.offsetLeft - ta.scrollLeft;
  const y = mark.offsetTop - ta.scrollTop + line * 0.75;
  twin.remove();
  return { x: Math.min(Math.max(x, 0), ta.clientWidth), y: Math.min(Math.max(y, 0), ta.clientHeight) };
}

export function PencilTextarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pos, setPos] = useState({ x: 0, y: 0, flip: false });
  const [focused, setFocused] = useState(false);
  const [writing, setWriting] = useState(false);

  const move = useCallback(() => {
    const el = ta.current;
    if (!el || !el.clientWidth) return;
    const p = caretPoint(el);
    setPos({ ...p, flip: p.x > el.clientWidth - 48 });
  }, []);

  useEffect(() => { move(); }, [move, props.value]);
  useEffect(() => {
    const onSelect = () => { if (document.activeElement === ta.current) move(); };
    document.addEventListener("selectionchange", onSelect);
    window.addEventListener("resize", move);
    return () => { document.removeEventListener("selectionchange", onSelect); window.removeEventListener("resize", move); clearTimeout(timer.current); };
  }, [move]);

  return (
    <div className="pencil-wrap">
      <textarea
        {...props} ref={ta}
        onChange={(e) => { props.onChange?.(e); setWriting(true); clearTimeout(timer.current); timer.current = setTimeout(() => setWriting(false), 450); }}
        onFocus={() => { setFocused(true); requestAnimationFrame(move); }}
        onBlur={() => setFocused(false)}
        onScroll={move}
      />
      <span className="pencil" aria-hidden="true" data-show={focused} data-writing={writing} data-flip={pos.flip}
        style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}>
        <svg viewBox="0 0 48 48" width="48" height="48">
          {/* tip at bottom-left (0,48) */}
          <g transform="translate(0 48) rotate(-45)">
            <path d="M0 0L12 -5V5Z" fill="#e0bd8a" />
            <path d="M0 0L4.5 -1.9V1.9Z" fill="#241a12" />
            <rect x="12" y="-5" width="34" height="10" fill="#c58a2b" />
            <rect x="12" y="-1.7" width="34" height="3.4" fill="#dca544" />
            <rect x="46" y="-5" width="5" height="10" fill="#9c9488" />
            <rect x="51" y="-5" width="7" height="10" rx="3" fill="#a9503f" />
          </g>
        </svg>
      </span>
    </div>
  );
}
