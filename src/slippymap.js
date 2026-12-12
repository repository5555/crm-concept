// A small dependency-free slippy map: Web Mercator raster tiles, smooth
// fractional zoom, mouse/trackpad/touch pan + pinch, and an overlay hook.

const TILE = 256;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function project(lat, lng, z) {
  const s = TILE * 2 ** z;
  const sin = Math.sin((clamp(lat, -85.05, 85.05) * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * s, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s };
}
export function unproject(x, y, z) {
  const s = TILE * 2 ** z;
  const lng = (x / s) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / s;
  return { lat: (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lng };
}
export function metersPerPixel(lat, z) { return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** z; }

export class SlippyMap {
  constructor(el, { center, zoom = 10, minZoom = 6, maxZoom = 17, tileUrl, onRender, onClick }) {
    this.el = el; this.center = { ...center }; this.zoom = zoom; this.minZoom = minZoom; this.maxZoom = maxZoom;
    this.tileUrl = tileUrl; this.onRender = onRender; this.onClick = onClick;
    this.tiles = document.createElement('div'); this.tiles.className = 'map-tiles';
    el.prepend(this.tiles);
    this.layers = new Map(); // tile zoom -> {el, imgs: Map}
    this.raf = 0;
    this.pointers = new Map();
    this._bind();
    this.ro = new ResizeObserver(() => this.request());
    this.ro.observe(el);
    this.request();
  }
  setTileUrl(url) { this.tileUrl = url; for (const l of this.layers.values()) l.el.remove(); this.layers.clear(); this.request(); }
  size() { return { w: this.el.clientWidth, h: this.el.clientHeight }; }
  toScreen(lat, lng) {
    const c = project(this.center.lat, this.center.lng, this.zoom);
    const p = project(lat, lng, this.zoom);
    const { w, h } = this.size();
    return { x: p.x - c.x + w / 2, y: p.y - c.y + h / 2 };
  }
  toLatLng(x, y) {
    const c = project(this.center.lat, this.center.lng, this.zoom);
    const { w, h } = this.size();
    return unproject(c.x + x - w / 2, c.y + y - h / 2, this.zoom);
  }
  request() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); }); }

  render() {
    const { w, h } = this.size();
    if (!w || !h) return;
    const tz = clamp(Math.round(this.zoom), this.minZoom, this.maxZoom);
    const scale = 2 ** (this.zoom - tz);
    const c = project(this.center.lat, this.center.lng, tz);
    const left = c.x - w / 2 / scale, top = c.y - h / 2 / scale;
    let layer = this.layers.get(tz);
    if (!layer) {
      layer = { el: document.createElement('div'), imgs: new Map(), z: tz };
      layer.el.style.cssText = 'position:absolute;inset:0';
      this.tiles.append(layer.el);
      this.layers.set(tz, layer);
    }
    // keep the current zoom on top; old layers stay underneath until it has loaded
    this.tiles.append(layer.el);
    const n = 2 ** tz;
    const x0 = Math.floor(left / TILE), x1 = Math.floor((left + w / scale) / TILE);
    const y0 = Math.max(0, Math.floor(top / TILE)), y1 = Math.min(n - 1, Math.floor((top + h / scale) / TILE));
    const want = new Set();
    let pending = 0;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const key = `${tx}/${ty}`;
      want.add(key);
      let img = layer.imgs.get(key);
      if (!img) {
        img = new Image();
        img.decoding = 'async';
        img.alt = '';
        img.onload = () => { img.classList.add('ok'); img.done = true; this._prune(); };
        img.onerror = () => { img.done = true; img.style.display = 'none'; this._prune(); };
        img.src = this.tileUrl.replace('{z}', tz).replace('{x}', ((tx % n) + n) % n).replace('{y}', ty).replace('{s}', 'abcd'[(tx + ty) & 3]);
        layer.imgs.set(key, img);
        layer.el.append(img);
      }
      if (!img.done) pending++;
      img.style.transform = `translate(${(tx * TILE - left) * scale}px, ${(ty * TILE - top) * scale}px) scale(${scale * 1.002})`;
    }
    for (const [key, img] of layer.imgs) if (!want.has(key)) { img.remove(); layer.imgs.delete(key); }
    // reposition other layers (fallback while loading)
    for (const [z, l] of this.layers) {
      if (z === tz) continue;
      const s = 2 ** (this.zoom - z);
      const cc = project(this.center.lat, this.center.lng, z);
      const lx = cc.x - w / 2 / s, ly = cc.y - h / 2 / s;
      for (const [key, img] of l.imgs) {
        const [tx, ty] = key.split('/').map(Number);
        img.style.transform = `translate(${(tx * TILE - lx) * s}px, ${(ty * TILE - ly) * s}px) scale(${s * 1.002})`;
      }
    }
    this.pending = pending;
    this.currentZ = tz;
    if (!pending) this._prune();
    this.onRender && this.onRender(this);
  }
  _prune() {
    const cur = this.layers.get(this.currentZ);
    if (!cur) return;
    if ([...cur.imgs.values()].some((i) => !i.done)) return;
    for (const [z, l] of this.layers) if (z !== this.currentZ) { l.el.remove(); this.layers.delete(z); }
  }

  setView(center, zoom) { this.center = { ...center }; this.zoom = clamp(zoom, this.minZoom, this.maxZoom); this.request(); }
  zoomAround(nz, sx, sy) {
    nz = clamp(nz, this.minZoom, this.maxZoom);
    const at = this.toLatLng(sx, sy);
    this.zoom = nz;
    const p = project(at.lat, at.lng, nz);
    const { w, h } = this.size();
    this.center = unproject(p.x - (sx - w / 2), p.y - (sy - h / 2), nz);
    this.request();
  }
  flyTo(center, zoom = this.zoom, ms = 550) {
    cancelAnimationFrame(this.anim);
    const from = { ...this.center }, fz = this.zoom, t0 = performance.now();
    const tz = clamp(zoom, this.minZoom, this.maxZoom);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms), e = 1 - (1 - t) ** 3;
      this.center = { lat: from.lat + (center.lat - from.lat) * e, lng: from.lng + (center.lng - from.lng) * e };
      this.zoom = fz + (tz - fz) * e;
      this.render();
      if (t < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }
  fitRadius(center, meters, pad = 40) {
    const { w, h } = this.size();
    const px = Math.max(80, Math.min(w, h) / 2 - pad);
    const z = Math.log2((156543.03392 * Math.cos((center.lat * Math.PI) / 180) * px) / meters);
    return clamp(z, this.minZoom, this.maxZoom);
  }

  _bind() {
    const el = this.el;
    let last = null, moved = 0, pinch = null;
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      this.zoomAround(this.zoom - delta * (e.ctrlKey ? 0.01 : 0.0022), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.mk, .store-mk, .map-panel, .map-card, .map-controls, button, a')) return;
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      cancelAnimationFrame(this.anim);
      if (this.pointers.size === 1) { last = { x: e.clientX, y: e.clientY }; moved = 0; el.classList.add('dragging'); }
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: this.zoom };
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const r = el.getBoundingClientRect();
      if (this.pointers.size >= 2 && pinch) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.zoomAround(pinch.z + Math.log2(d / pinch.d), (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        moved = 99;
        return;
      }
      if (!last) return;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      moved += Math.abs(dx) + Math.abs(dy);
      last = { x: e.clientX, y: e.clientY };
      const c = project(this.center.lat, this.center.lng, this.zoom);
      this.center = unproject(c.x - dx, c.y - dy, this.zoom);
      this.request();
    });
    const end = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) pinch = null;
      if (this.pointers.size === 1) { const p = [...this.pointers.values()][0]; last = { ...p }; return; }
      el.classList.remove('dragging');
      if (moved < 5 && this.onClick && e.type === 'pointerup') this.onClick(e);
      last = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('dblclick', (e) => {
      if (e.target.closest('.mk, .map-panel, .map-card, .map-controls')) return;
      const r = el.getBoundingClientRect();
      const sx = e.clientX - r.left, sy = e.clientY - r.top;
      const at = this.toLatLng(sx, sy);
      this.flyTo(this._centerFor(at, this.zoom + 1, sx, sy), this.zoom + 1, 300);
    });
  }
  _centerFor(at, nz, sx, sy) {
    const p = project(at.lat, at.lng, nz);
    const { w, h } = this.size();
    return unproject(p.x - (sx - w / 2), p.y - (sy - h / 2), nz);
  }
  destroy() { this.ro.disconnect(); cancelAnimationFrame(this.raf); cancelAnimationFrame(this.anim); }
}
