import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

/**
 * Boc noi dung DOM: cuon chuot = zoom, giu chuot keo = pan.
 * fitOnLoad: tu thu vua be ngang khi load (va khi fitKey doi).
 * ref.focusRect({x,y,w,h}): pan muot (ease-in-out) de dua vung do vao giua khung.
 * ref.stop(): dung animation pan ngay lap tuc.
 */
const ZoomPanView = forwardRef(function ZoomPanView({ children, className = '', fitOnLoad = false, fitKey }, ref) {
  const wrapRef = useRef(null);
  const contentRef = useRef(null);
  const pan = useRef({ active: false, sx: 0, sy: 0, ox: 0, oy: 0 });
  const interacted = useRef(false);
  const [t, setT] = useState({ scale: 1, x: 0, y: 0 });
  const tRef = useRef(t); tRef.current = t;          // transform hien tai (doc trong animation)
  const anim = useRef(0);                              // id requestAnimationFrame cua pan
  const [grabbing, setGrabbing] = useState(false);

  const clamp = (s) => Math.min(8, Math.max(0.1, s));
  const stopAnim = useCallback(() => { if (anim.current) { cancelAnimationFrame(anim.current); anim.current = 0; } }, []);

  // Pan muot den 1 vung (toa do trong content, chua nhan scale). Giu nguyen scale hien tai.
  const focusRect = useCallback((rect, opts = {}) => {
    const wrap = wrapRef.current;
    if (!wrap || !rect) return;
    stopAnim();
    interacted.current = true; // khong cho ResizeObserver fit lai de len pan
    const dur = opts.duration ?? 700;
    const from = { ...tRef.current };
    const s = from.scale;
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
    const to = { scale: s, x: wrap.clientWidth / 2 - cx * s, y: wrap.clientHeight / 2 - cy * s };
    const t0 = performance.now();
    const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2); // chậm→nhanh→chậm
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = ease(p);
      setT({ scale: from.scale + (to.scale - from.scale) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
      anim.current = p < 1 ? requestAnimationFrame(step) : 0;
    };
    anim.current = requestAnimationFrame(step);
  }, [stopAnim]);

  useImperativeHandle(ref, () => ({ focusRect, stop: stopAnim }), [focusRect, stopAnim]);

  const doFit = useCallback(() => {
    const wrap = wrapRef.current, content = contentRef.current;
    if (!wrap || !content) return;
    const cw = content.offsetWidth, ch = content.offsetHeight;
    if (!cw || !ch) return;
    const scale = Math.min(1, (wrap.clientWidth - 8) / cw);
    setT({ scale: scale > 0 ? scale : 1, x: 0, y: 0 });
  }, []);

  // Fit lai khi doi file/xoay (fitKey)
  useEffect(() => {
    if (!fitOnLoad) return;
    interacted.current = false;
    const id = requestAnimationFrame(() => doFit());
    return () => cancelAnimationFrame(id);
  }, [fitKey, fitOnLoad, doFit]);

  // Noi dung doi kich thuoc (canvas duoc them vao dan) -> fit lai neu chua tuong tac
  useEffect(() => {
    if (!fitOnLoad) return;
    const content = contentRef.current;
    if (!content) return;
    const ro = new ResizeObserver(() => { if (!interacted.current) doFit(); });
    ro.observe(content);
    return () => ro.disconnect();
  }, [fitOnLoad, doFit, fitKey]);

  const onWheel = useCallback((e) => {
    e.preventDefault();
    stopAnim();
    interacted.current = true;
    const rect = wrapRef.current.getBoundingClientRect();
    const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
    setT((p) => {
      const ns = clamp(p.scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12));
      const k = ns / p.scale;
      return { scale: ns, x: cx - (cx - p.x) * k, y: cy - (cy - p.y) * k };
    });
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onWheel]);

  // Pan: lang nghe pointermove/up tren WINDOW (khong dung onPointerLeave/pointer-capture)
  // -> keo ra ngoai khung / qua overlay highlight van khong bi "tu tha" sau giay dau tien.
  const onPointerDown = (e) => {
    if (e.button != null && e.button !== 0) return; // chi chuot trai / cham
    stopAnim();
    interacted.current = true;
    pan.current = { active: true, sx: e.clientX, sy: e.clientY, ox: t.x, oy: t.y };
    setGrabbing(true);
    const move = (ev) => {
      if (!pan.current.active) return;
      if (ev.cancelable) ev.preventDefault();
      setT((p) => ({ ...p, x: pan.current.ox + (ev.clientX - pan.current.sx), y: pan.current.oy + (ev.clientY - pan.current.sy) }));
    };
    const up = () => {
      pan.current.active = false;
      setGrabbing(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const zoom = (f) => { interacted.current = true; setT((p) => ({ ...p, scale: clamp(p.scale * f) })); };
  const reset = () => { if (fitOnLoad) { interacted.current = false; doFit(); } else setT({ scale: 1, x: 0, y: 0 }); };

  return (
    <div
      ref={wrapRef}
      className={`relative overflow-hidden select-none ${grabbing ? 'cursor-grabbing' : 'cursor-grab'} ${className}`}
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
    >
      <div ref={contentRef}
        style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.scale})`, transformOrigin: '0 0', display: 'inline-block', willChange: 'transform' }}>
        {children}
      </div>

      <div onPointerDown={(e) => e.stopPropagation()}
        className="absolute bottom-3 right-3 flex flex-col gap-1 p-1 rounded-xl bg-surface/90 backdrop-blur border border-border shadow">
        <button onClick={() => zoom(1.2)} className="p-1.5 rounded-lg hover:bg-surface-2 text-text-2" title="Phóng to"><ZoomIn size={16} /></button>
        <button onClick={() => zoom(1 / 1.2)} className="p-1.5 rounded-lg hover:bg-surface-2 text-text-2" title="Thu nhỏ"><ZoomOut size={16} /></button>
        <button onClick={reset} className="p-1.5 rounded-lg hover:bg-surface-2 text-text-2" title="Vừa khung"><Maximize2 size={16} /></button>
      </div>
      <div className="absolute bottom-3 left-3 text-xs px-2 py-1 rounded-lg bg-surface/90 border border-border text-text-2 pointer-events-none">
        {Math.round(t.scale * 100)}%
      </div>
    </div>
  );
});

export default ZoomPanView;
