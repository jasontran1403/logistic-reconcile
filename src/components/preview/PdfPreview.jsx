import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import ZoomPanView from './ZoomPanView';
import { ContentSkeleton } from '../ui/Skeleton';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const STATUS_STYLE = {
  MATCH: { bg: 'rgba(34,197,94,.25)', bd: '#22c55e' },
  MISMATCH: { bg: 'rgba(255,153,50,.32)', bd: '#ff9932' },
  MISSING: { bg: 'rgba(239,68,68,.22)', bd: '#ef4444' },
};

const norm = (s) => (s || '').toString().toLowerCase().replace(/\s+/g, ' ').trim();
const noSpace = (s) => norm(s).replace(/\s+/g, '');

// keyframes cho highlight nhap nhay (hover nguoc)
if (typeof document !== 'undefined' && !document.getElementById('ddc-hl-style')) {
  const st = document.createElement('style');
  st.id = 'ddc-hl-style';
  st.textContent =
    '@keyframes ddcPulse{0%,100%{box-shadow:0 0 0 0 rgba(34,197,94,.55)}50%{box-shadow:0 0 0 5px rgba(34,197,94,0)}}';
  document.head.appendChild(st);
}

/**
 * Preview PDF (canvas). highlights = [{value, status, tooltip}] -> do chu trong text-layer,
 * ve khung mau + tooltip khi re chuot.
 */
export default function PdfPreview({ src, rotation = 0, highlights = [], onHover }) {
  const hostRef = useRef(null);
  const pagesRef = useRef([]); // [{overlay, items:[{str,left,top,w,h}]}]
  const onHoverRef = useRef(onHover);
  onHoverRef.current = onHover;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError('');
    pagesRef.current = [];
    (async () => {
      try {
        const res = await fetch(src);
        if (!res.ok) {
          let msg = 'Lỗi ' + res.status;
          try { const j = await res.json(); if (j && j.message) msg = j.message; } catch { /* */ }
          throw new Error(msg);
        }
        const buf = await res.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        if (cancelled) return;
        const host = hostRef.current;
        if (!host) return;
        host.innerHTML = '';
        const pages = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale: 2, rotation });

          const wrap = document.createElement('div');
          wrap.style.cssText = `position:relative;width:${viewport.width}px;height:${viewport.height}px;margin:0 auto 10px;`;
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width; canvas.height = viewport.height;
          canvas.style.cssText = 'display:block;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.15)';
          wrap.appendChild(canvas);

          const overlay = document.createElement('div');
          overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none';
          wrap.appendChild(overlay);
          host.appendChild(wrap);

          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          if (cancelled) return;

          // vi tri cac doan chu
          const tc = await page.getTextContent();
          const items = [];
          for (const it of tc.items) {
            if (!it.str || !it.str.trim()) continue;
            const t = pdfjsLib.Util.transform(viewport.transform, it.transform);
            const h = Math.hypot(t[2], t[3]);
            const w = it.width * viewport.scale;
            items.push({ str: it.str, left: t[4], top: t[5] - h, w, h });
          }
          pages.push({ overlay, items, width: viewport.width, height: viewport.height });
        }
        pagesRef.current = pages;
        setNonce((n) => n + 1);
      } catch (e) {
        if (!cancelled) setError(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [src, rotation]);

  // ve highlight khi co ket qua / sau render
  useEffect(() => {
    const pages = pagesRef.current;
    if (!pages.length) return;
    const drawBox = (pg, left, top, w, h, hl) => {
      const st = STATUS_STYLE[hl.status] || STATUS_STYLE.MISSING;
      const box = document.createElement('div');
      box.title = hl.tooltip || '';
      box.style.cssText = `position:absolute;left:${left - 1}px;top:${top - 1}px;` +
        `width:${w + 2}px;height:${h + 2}px;background:${st.bg};` +
        `border:1.5px solid ${st.bd};border-radius:2px;pointer-events:auto;cursor:help;` +
        (hl.animate ? 'animation:ddcPulse 1.1s ease-in-out infinite;' : '');
      if (onHoverRef.current) {
        box.addEventListener('mouseenter', () => onHoverRef.current && onHoverRef.current(hl));
        box.addEventListener('mouseleave', () => onHoverRef.current && onHoverRef.current(null));
      }
      pg.overlay.appendChild(box);
    };
    for (let pi = 0; pi < pages.length; pi++) {
      const pg = pages[pi];
      pg.overlay.innerHTML = '';
      if (!highlights.length) continue;
      for (const hl of highlights) {
        // 1) Uu tien khop chu trong text-layer (chinh xac tren PDF co chu nhu invoice)
        const vN = norm(hl.value);
        let item = null;
        if (vN.length >= 2 || (hl.candidates && hl.candidates.length)) {
          const extra = (hl.candidates || []).flatMap((c) => [noSpace(c), ...norm(c).split(/\s+/).map(noSpace)]);
          const cands = [noSpace(hl.value), ...vN.split(/\s+/).map(noSpace).filter((c) => c.length >= 4), ...extra];
          const uniq = [...new Set(cands.filter((c) => c && c.length >= 2))].sort((a, b) => b.length - a.length);
          item = pg.items.find((it) => {
            const iN = norm(it.str);
            if (vN.length >= 2 && iN.includes(vN)) return true;
            const iNS = noSpace(it.str);
            return uniq.some((c) => iNS.includes(c));
          });
        }
        if (item) { drawBox(pg, item.left, item.top, item.w, item.h, hl); continue; }
        // 2) Khong tim thay chu (vd AWB scan) -> dung toa do bbox cua AI
        if (hl.bbox && hl.bbox.bx != null && (hl.bbox.page ?? 0) === pi) {
          drawBox(pg, hl.bbox.bx * pg.width, hl.bbox.by * pg.height,
            hl.bbox.bw * pg.width, hl.bbox.bh * pg.height, hl);
        }
      }
    }
  }, [highlights, nonce]);

  return (
    <div className="h-full relative">
      {loading && <div className="absolute inset-0 z-10 bg-surface"><ContentSkeleton /></div>}
      {error && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-surface p-6">
          <p className="text-red-500 text-sm text-center max-w-md">{error}</p>
        </div>
      )}
      <ZoomPanView className="h-full" fitOnLoad fitKey={`${src}|${rotation}`}>
        <div ref={hostRef} className="p-3" />
      </ZoomPanView>
    </div>
  );
}