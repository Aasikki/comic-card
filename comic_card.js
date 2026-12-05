import { LitElement, html, css } from "https://unpkg.com/lit-element/lit-element.js?module";

const TRANSLATIONS = {
  en: {
    entity: "Image entity",
    mode: "Scaling",
    limit_height: "Limit height",
    fit: "Fit",
    noscale: "No scale",
    height: "Height (px)",
    alignment: "Alignment",
    left: "Left",
    center: "Center",
    lightbox: "Enable lightbox",
    download: "Download"
  },
  fi: {
    entity: "Kuvaentiteetti",
    mode: "Skaalaus",
    limit_height: "Rajoita korkeus",
    fit: "Sovita",
    noscale: "Ei skaalausta",
    height: "Korkeus (px)",
    alignment: "Tasaus",
    left: "Vasen",
    center: "Keskitetty",
    lightbox: "Käytä lightboxia",
    download: "Lataa"
  }
};

const LIGHTBOX_STYLE_ID = "comic-card-lightbox-style";
const LIGHTBOX_MAX_SCALE = 6;
const LIGHTBOX_DOUBLE_TAP_SCALE = 2.5;
const LIGHTBOX_ANIM_MS = 250;
const LIGHTBOX_INERTIA_TAU_MS = 700;
const LIGHTBOX_INERTIA_GAIN = 1.2;
const LIGHTBOX_INERTIA_MIN_SPEED = 0.1;
const LIGHTBOX_INERTIA_STOP_SPEED = 0.02;
const LIGHTBOX_INERTIA_MAX_SPEED = 12;
const LIGHTBOX_CLOSE_PATH = "M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z";
const LIGHTBOX_DOWNLOAD_PATH = "M13,5V11H14.17L12,13.17L9.83,11H11V5H13M15,3H9V9H5L12,16L19,9H15V3M19,18H5V20H19V18Z";
const IMAGE_EXT_BY_MIME = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "image/bmp": "bmp"
};

const ensureLightboxStyles = () => {
  if (document.getElementById(LIGHTBOX_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = LIGHTBOX_STYLE_ID;
  style.textContent = `
    dialog.comic-lightbox {
      position: fixed;
      inset: 0;
      margin: 0;
      padding: 0;
      border: 0;
      outline: none;
      width: 100%;
      height: 100%;
      max-width: none;
      max-height: none;
      background: rgba(0, 0, 0, 0.9);
      overflow: hidden;
    }
    dialog.comic-lightbox:focus,
    dialog.comic-lightbox:focus-visible {
      outline: none;
    }
    dialog.comic-lightbox::backdrop {
      background: transparent;
    }
    dialog.comic-lightbox .stage {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
    }
    dialog.comic-lightbox .stage.animating img {
      transition: transform ${LIGHTBOX_ANIM_MS}ms ease-out;
    }
    dialog.comic-lightbox img {
      max-width: min(100%, 900px);
      max-height: min(100%, 900px);
      object-fit: contain;
      display: block;
      transform-origin: center center;
      will-change: transform;
      cursor: zoom-in;
      -webkit-user-drag: none;
    }
    dialog.comic-lightbox .stage.zoomed img {
      cursor: grab;
    }
    dialog.comic-lightbox .actions {
      position: absolute;
      top: max(8px, env(safe-area-inset-top));
      right: 8px;
      display: flex;
      align-items: center;
    }
    dialog.comic-lightbox .actions ha-icon-button {
      --icon-primary-color: var(--md-sys-color-secondary, var(--secondary-text-color));
      color: var(--secondary-text-color, var(--primary-text-color));
    }
  `;
  document.head.appendChild(style);
};

class ComicCard extends LitElement {
  static get properties() {
    return { hass: {}, config: {} };
  }
  static get styles() {
    return css`
      /* === Card Container === */
      .container {
        padding: 2px 4px;
        margin-bottom: var(--row-gap);
        display: flex;
        flex-direction: row;
        justify-content: space-between;
        align-items: center;
        overflow: hidden;
        gap: 8px;
        width: 100%;
      }

      /* === Host & Variables === */
      :host {
        display: block;
        position: relative;
        --mdc-icon-size: 18px;
      }
      /* === Layout Containers (only those still used) === */
      .center-align {
        display: flex;
        flex-direction: column;
        align-items: center;
        width: 100%;
      }
      .container.center { text-align: center; }
      .container.left { text-align: left; }
      .container.noscale {
        overflow-x: auto;
        scrollbar-width: none;
        width: 100%;
        border-radius: 0 !important;
        margin: 0 calc(var(--ha-view-sections-row-gap, 16px) * -1);
        padding: 0 var(--ha-view-sections-row-gap, 16px);
        position: relative;
        background: transparent;
      }
      .comic-block {
        /* base styles */
      }
      .comic-block.fit.center {
        width: 100%;
        margin: 0 auto;
      }
      .comic-block.noscale.center {
        width: max-content;
        margin: 0 auto;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
      }
      .comic-block.fit.left {
        width: 100%;
        margin: 0;
        display: block;
      }
      .comic-block.noscale.left {
        width: max-content;
        margin: 0 auto;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
      }
      .comic-outer.center {
        display: flex;
        flex-direction: column;
        align-items: center;
        width: 100%;
      }
      .comic-outer.left {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        width: 100%;
      }
      .comic-center-wrapper.center {
        width: 100%;
        margin: 0 auto;
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .comic-center-wrapper.left {
        width: 100%;
        margin: 0;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
      }
      .image-wrapper {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        width: max-content;
        max-width: 100%;
      }
      .image-wrapper.fit {
        width: 100%;
        max-width: 100%;
        align-items: stretch;
      }
      .image-wrapper.fit.left {
        width: 100%;
        max-width: 100%;
        align-items: flex-start;
      }

      /* === Height limited option (behaves like noscale but locks height to var(--limit-height,250px)) === */
      .image-wrapper.limit {
        height: var(--limit-height, 250px);
        max-height: var(--limit-height, 250px);
      }
      .comic-block.limit {
        height: var(--limit-height, 250px);
        max-height: var(--limit-height, 250px);
      }
      a.limit {
        display: inline-block;
        height: var(--limit-height, 250px);
        max-height: var(--limit-height, 250px);
      }
      img.limit {
        height: var(--limit-height, 250px);
        max-height: var(--limit-height, 250px);
        width: auto;
        display: block;
        object-fit: contain;
      }

      /* === Utility & Effects (still used) === */
      .overflow-wrapper {
        position: static;
      }
      .shadow-host {
        position: absolute;
        top: 0;
        left: calc(var(--ha-view-sections-row-gap, 16px) * -1);
        right: calc(var(--ha-view-sections-row-gap, 16px) * -1);
        height: 100%;
        pointer-events: none;
        z-index: 10;
      }
      .shadow-left, .shadow-right {
        position: absolute;
        top: 0;
        width: var(--ha-view-sections-row-gap, 16px);
        height: 100%;
        pointer-events: none;
        opacity: 1;
      }
      .shadow-left {
        left: 0;
        background: linear-gradient(
          to right,
          rgba(0,0,0,0.18) 0%,
          rgba(0,0,0,0.12) 30%,
          rgba(0,0,0,0.06) 60%,
          transparent 100%
        );
      }
      .shadow-right {
        right: 0;
        background: linear-gradient(
          to left,
          rgba(0,0,0,0.18) 0%,
          rgba(0,0,0,0.12) 30%,
          rgba(0,0,0,0.06) 60%,
          transparent 100%
        );
      }
      .hide-shadow {
        opacity: 0 !important;
      }
      /* === Elements (still used) === */
      a {
        text-decoration: none;
        margin: 0;
        padding: 0;
        border: 0;
      }
      a.fit {
        display: block;
        width: 100%;
      }
      a.noscale {
        display: inline-block;
        width: auto;
        vertical-align: top;
      }
      img {
        margin: 0;
        padding: 0;
        border: 0;
        display: block;
      }
      img.fit {
        width: 100%;
        height: auto;
        display: block;
      }
      img.noscale {
        width: auto;
        height: auto;
        display: block;
      }
      img.lightbox-trigger {
        cursor: pointer;
      }

      /* === Utility: Comments for clarity, no functional changes === */
    `;
  }
  setConfig(config) {
    // Accept dotted keys returned by the form editor (e.g. "scaling.mode")
    const expanded = this._expandConfigDots(config || {});

    if (!expanded.entity) throw new Error("Entity required");
    // Expect scaling as nested object: { mode: "limit_height" | "fit" | "noscale", height?: number }
    const scalingCfg = (expanded.scaling && typeof expanded.scaling === "object")
      ? {
          mode: expanded.scaling.mode || "limit_height",
          height: expanded.scaling.height !== undefined ? Number(expanded.scaling.height) : 250
        }
      : { mode: "limit_height", height: 250 };

    // Normalize legacy `align` to `alignment`
    const normalized = { ...expanded, scaling: scalingCfg, lightbox: expanded.lightbox !== false };
    if (expanded.align !== undefined && normalized.alignment === undefined) {
      normalized.alignment = expanded.align;
      delete normalized.align;
    }

    this.config = normalized;
  }

  // Helper to expand dotted keys into nested objects so the editor's output is accepted.
  _expandConfigDots(obj) {
    const out = {};
    for (const [key, value] of Object.entries(obj || {})) {
      if (!key.includes(".")) {
        out[key] = value;
        continue;
      }
      const parts = key.split(".");
      let cur = out;
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (i === parts.length - 1) {
          cur[part] = value;
        } else {
          if (cur[part] === undefined || typeof cur[part] !== "object") cur[part] = {};
          cur = cur[part];
        }
      }
    }
    return out;
  }
  firstUpdated() {
    this._updateShadows();
    const container = this.renderRoot.querySelector('.container.noscale');
    if (container) {
      container.addEventListener('scroll', () => this._updateShadows());
      window.addEventListener('resize', () => this._updateShadows());
    }
  }
  updated() {
    this._updateShadows();
  }
  _updateShadows() {
    const container = this.renderRoot.querySelector('.container.noscale');
    const leftShadow = this.renderRoot.querySelector('.shadow-left');
    const rightShadow = this.renderRoot.querySelector('.shadow-right');
    if (!container || !leftShadow || !rightShadow) return;
    const hasOverflow = container.scrollWidth > container.clientWidth + 1;
    leftShadow.classList.toggle('hide-shadow', !hasOverflow || container.scrollLeft <= 2);
    rightShadow.classList.toggle('hide-shadow', !hasOverflow || (container.scrollLeft + container.clientWidth >= container.scrollWidth - 2));
  }
  render() {
    if (!this.hass || !this.config) return html``;
    const stateObj = this.hass.states[this.config.entity];
    const src = stateObj?.attributes?.entity_picture || "";
    const alt = stateObj?.attributes?.friendly_name || this.config.entity;

    // scaling is a nested object { mode, height }
    const scalingCfg = (this.config.scaling && typeof this.config.scaling === "object")
      ? this.config.scaling
      : { mode: "noscale" };
    const scalingMode = scalingCfg.mode || "noscale";

    const alignment = this.config.alignment === "center" ? "center" : "left";
    // map scaling to CSS class: use 'limit' class for 'limit_height' to keep existing styles
    const classMode = (scalingMode === "limit_height") ? "limit" : scalingMode;
    // treat both noscale and limit_height as "noscale" for container behavior (scrolling + shadows)
    const containerClass = `container ${alignment}${(scalingMode === "noscale" || scalingMode === "limit_height") ? " noscale" : ""}`;

    // compute height (default 250) when using limit_height
    const heightVal = (scalingMode === "limit_height") ? (Number(scalingCfg.height || 250) || 250) : null;
    const limitStyle = scalingMode === "limit_height" ? `--limit-height: ${heightVal}px;` : "";

    if (scalingMode === "noscale" || scalingMode === "limit_height") {
      if (alignment === "center") {
        return html`
          <div class="center-align">
            <div class="image-wrapper ${classMode}" style="${limitStyle}">
              <div class="shadow-host">
                <div class="shadow-left"></div>
                <div class="shadow-right"></div>
              </div>
              <div class="${containerClass}">
                <div class="comic-block ${classMode} ${alignment}">
                  ${this._renderComic(classMode, src, alt)}
                </div>
               </div>
             </div>
           </div>
         `;
      } else {
        return html`
          <div class="image-wrapper ${classMode}" style="${limitStyle}">
             <div class="shadow-host">
               <div class="shadow-left"></div>
               <div class="shadow-right"></div>
             </div>
             <div class="${containerClass}">
               <div class="comic-block ${classMode} ${alignment}">
                  ${this._renderComic(classMode, src, alt)}
               </div>
             </div>
           </div>
         `;
       }
    } else {
      // FIT MODE
      if (alignment === "center") {
        return html`
          <div class="center-align">
            <div class="image-wrapper fit">
              <div class="comic-block fit center">
                <div class="container center">
                  ${this._renderComic("fit", src, alt)}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        // LEFT ALIGN FIT MODE: image should fill width and be left-aligned
        return html`
          <div class="image-wrapper fit left">
            <div class="comic-block fit left">
              <div class="container left">
                ${this._renderComic("fit", src, alt)}
              </div>
            </div>
          </div>
        `;
      }
    }
  }
  connectedCallback() {
    super.connectedCallback();
    clearTimeout(this._disconnectTimer);
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    if (!this._closeLightbox) return;
    clearTimeout(this._disconnectTimer);
    this._disconnectTimer = setTimeout(() => {
      if (this.isConnected) return;
      if (performance.now() - (this._lastLightboxResizeAt || 0) < 1000) return;
      this._closeLightbox?.();
    }, 150);
  }

  _renderComic(cls, src, alt) {
    if (this.config.lightbox === false) {
      return html`<img class="${cls}" src="${src}" alt="${alt}" />`;
    }
    return html`<img class="${cls} lightbox-trigger" src="${src}" alt="${alt}" @click=${(e) => this._openLightbox(src, alt, e.currentTarget)} />`;
  }

  _openLightbox(src, alt, trigger) {
    // Ignore clicks that arrive right after closing, so a tap that closes the lightbox cannot reopen it
    if (this._closeLightbox || document.querySelector("dialog.comic-lightbox[open]") || Date.now() - (this._lightboxClosedAt || 0) < 400) return;
    ensureLightboxStyles();

    const dialog = document.createElement("dialog");
    dialog.className = "comic-lightbox";
    dialog.innerHTML = `
      <div class="stage"><img draggable="false" /></div>
    `;

    const stage = dialog.querySelector(".stage");
    const img = dialog.querySelector("img");
    const actions = document.createElement("div");
    actions.className = "actions";
    const lang = (this.hass?.language || document.documentElement?.lang || "en").split("-")[0];
    let downloadBtn = null;
    if (src) {
      downloadBtn = document.createElement("ha-icon-button");
      downloadBtn.className = "download";
      downloadBtn.path = LIGHTBOX_DOWNLOAD_PATH;
      const downloadLabel = this.hass?.localize?.("ui.common.download") || TRANSLATIONS[lang]?.download || "Download";
      downloadBtn.label = downloadLabel;
      downloadBtn.title = downloadLabel;
      actions.appendChild(downloadBtn);
    }
    const closeBtn = document.createElement("ha-icon-button");
    closeBtn.className = "close";
    closeBtn.path = LIGHTBOX_CLOSE_PATH;
    const closeLabel = this.hass?.localize?.("ui.common.close") || "Close";
    closeBtn.label = closeLabel;
    closeBtn.title = closeLabel;
    actions.appendChild(closeBtn);
    dialog.appendChild(actions);
    img.src = src;
    img.alt = alt;

    const baseName = (alt || "comic").replace(/[\\/:*?"<>|]+/g, "_").replace(/\.+$/, "").trim() || "comic";
    let ext = "";
    let resolvedUrl = null;
    try {
      resolvedUrl = new URL(src, location.href);
      const extMatch = resolvedUrl.pathname.match(/\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i);
      if (extMatch) ext = extMatch[1].toLowerCase().replace("jpeg", "jpg");
    } catch {}
    if (!ext && src.startsWith("data:")) {
      const mimeMatch = src.match(/^data:(image\/[a-z0-9+.-]+)[;,]/i);
      if (mimeMatch) ext = IMAGE_EXT_BY_MIME[mimeMatch[1].toLowerCase()] || "";
    }

    const view = { scale: 1, x: 0, y: 0 };
    const pointers = new Map();
    let gesture = null;
    let lastPinch = null;
    let lastTap = null;
    let popped = false;
    let closing = false;
    let animTimer = null;
    let closeTimer = null;
    let inertiaAnim = null;

    const panBounds = () => ({
      maxX: Math.max(0, (img.offsetWidth * view.scale - stage.clientWidth) / 2),
      maxY: Math.max(0, (img.offsetHeight * view.scale - stage.clientHeight) / 2)
    });

    const clampPan = () => {
      if (view.scale <= 1) {
        view.x = 0;
        view.y = 0;
        return;
      }
      const { maxX, maxY } = panBounds();
      view.x = Math.min(maxX, Math.max(-maxX, view.x));
      view.y = Math.min(maxY, Math.max(-maxY, view.y));
    };
    const apply = (animate) => {
      if (animate) {
        stage.classList.add("animating");
        clearTimeout(animTimer);
        animTimer = setTimeout(() => stage.classList.remove("animating"), LIGHTBOX_ANIM_MS);
      }
      img.style.transform = `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`;
      const zoomed = view.scale > 1;
      if (stage.classList.contains("zoomed") !== zoomed) {
        stage.classList.toggle("zoomed", zoomed);
      }
    };
    const stopInertia = () => {
      if (!inertiaAnim) return;
      const anim = inertiaAnim;
      inertiaAnim = null;
      const t = getComputedStyle(img).transform;
      if (t && t !== "none") {
        const m = new DOMMatrixReadOnly(t);
        view.x = m.m41;
        view.y = m.m42;
      }
      clampPan();
      apply(false);
      anim.cancel();
    };
    const toStage = (x, y) => {
      const r = stage.getBoundingClientRect();
      return { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 };
    };
    const zoomAt = (p, factor, animate = false) => {
      const next = Math.min(LIGHTBOX_MAX_SCALE, Math.max(1, view.scale * factor));
      const f = next / view.scale;
      view.x = p.x - (p.x - view.x) * f;
      view.y = p.y - (p.y - view.y) * f;
      view.scale = next;
      clampPan();
      apply(animate);
    };
    const pinchInfo = () => {
      const [a, b] = [...pointers.values()];
      return {
        dist: Math.hypot(b.x - a.x, b.y - a.y),
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      };
    };
    const startInertia = (vx, vy) => {
      stopInertia();
      if (closing || view.scale <= 1) return;
      const { maxX, maxY } = panBounds();
      let x = view.x;
      let y = view.y;
      if ((vx > 0 && x >= maxX) || (vx < 0 && x <= -maxX)) vx = 0;
      if ((vy > 0 && y >= maxY) || (vy < 0 && y <= -maxY)) vy = 0;
      if (Math.hypot(vx, vy) < LIGHTBOX_INERTIA_MIN_SPEED) return;

      const stepMs = 20;
      const decay = Math.exp(-stepMs / LIGHTBOX_INERTIA_TAU_MS);
      const factor = LIGHTBOX_INERTIA_TAU_MS * (1 - decay);
      const points = [{ t: 0, x, y }];
      let t = 0;
      while (t < 2500 && Math.hypot(vx, vy) >= LIGHTBOX_INERTIA_STOP_SPEED) {
        t += stepMs;
        const prevX = x;
        const prevY = y;
        x = Math.min(maxX, Math.max(-maxX, x + vx * factor));
        y = Math.min(maxY, Math.max(-maxY, y + vy * factor));
        vx = x === prevX ? 0 : vx * decay;
        vy = y === prevY ? 0 : vy * decay;
        points.push({ t, x, y });
        if (vx === 0 && vy === 0) break;
      }
      if (points.length < 2 || t <= 0) return;

      const totalT = t;
      const frames = points.map((p) => ({
        offset: p.t / totalT,
        transform: `translate3d(${p.x}px, ${p.y}px, 0) scale(${view.scale})`
      }));
      const anim = img.animate(frames, { duration: totalT, easing: "linear", fill: "forwards" });
      inertiaAnim = anim;
      anim.onfinish = () => {
        if (inertiaAnim !== anim) return;
        inertiaAnim = null;
        view.x = x;
        view.y = y;
        apply(false);
        anim.cancel();
      };
    };

    const close = () => {
      clearTimeout(closeTimer);
      stopInertia();
      if (closing) return;
      closing = true;
      gesture = null;
      pointers.clear();
      const stageRect = stage.getBoundingClientRect();
      const thumb = trigger?.isConnected ? trigger.getBoundingClientRect() : null;
      const anims = [dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LIGHTBOX_ANIM_MS, easing: "ease-in", fill: "forwards" })];
      if (thumb && thumb.width > 0 && img.offsetWidth > 0) {
        const dx = thumb.left + thumb.width / 2 - (stageRect.left + stageRect.width / 2);
        const dy = thumb.top + thumb.height / 2 - (stageRect.top + stageRect.height / 2);
        const sx = thumb.width / img.offsetWidth;
        anims.push(img.animate(
          [
            { transform: getComputedStyle(img).transform, opacity: 1 },
            { transform: `translate(${dx}px, ${dy}px) scale(${sx})`, opacity: 0 }
          ],
          { duration: LIGHTBOX_ANIM_MS, easing: "ease-in", fill: "forwards" }
        ));
      } else {
        anims.push(img.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LIGHTBOX_ANIM_MS, easing: "ease-in", fill: "forwards" }));
      }
      Promise.allSettled(anims.map((a) => a.finished)).then(() => dialog.close());
    };

    stage.addEventListener("pointerdown", (e) => {
      if (closing) return;
      stopInertia();
      clearTimeout(animTimer);
      stage.classList.remove("animating");
      stage.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        gesture = {
          onImg: e.target === img,
          x: e.clientX,
          y: e.clientY,
          moved: false,
          multi: false,
          samples: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }]
        };
      } else if (pointers.size === 2 && gesture) {
        gesture.multi = true;
        lastPinch = pinchInfo();
      }
    });

    stage.addEventListener("pointermove", (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev || closing) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1 && gesture) {
        if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > 10) gesture.moved = true;
        if (view.scale > 1) {
          view.x += e.clientX - prev.x;
          view.y += e.clientY - prev.y;
          clampPan();
          apply(false);
          const coalesced = e.getCoalescedEvents?.();
          const events = coalesced?.length ? coalesced : [e];
          const samples = gesture.samples;
          for (const ce of events) {
            const prevS = samples[samples.length - 1];
            if (ce.timeStamp <= prevS.t) {
              prevS.x = ce.clientX;
              prevS.y = ce.clientY;
            } else {
              samples.push({ x: ce.clientX, y: ce.clientY, t: ce.timeStamp });
            }
          }
          const cutoff = e.timeStamp - 120;
          while (samples.length > 2 && samples[1].t < cutoff) {
            samples.shift();
          }
        }
      } else if (pointers.size === 2 && lastPinch) {
        const now = pinchInfo();
        if (lastPinch.dist > 0) zoomAt(toStage(now.mid.x, now.mid.y), now.dist / lastPinch.dist);
        view.x += now.mid.x - lastPinch.mid.x;
        view.y += now.mid.y - lastPinch.mid.y;
        clampPan();
        apply(false);
        lastPinch = now;
      }
    });

    const toggleZoom = (e) => {
      stopInertia();
      if (view.scale > 1) {
        view.scale = 1;
        view.x = 0;
        view.y = 0;
        apply(true);
      } else {
        zoomAt(toStage(e.clientX, e.clientY), LIGHTBOX_DOUBLE_TAP_SCALE, true);
      }
    };

    const onPointerEnd = (e) => {
      if (!pointers.delete(e.pointerId) || pointers.size > 0) return;
      const g = gesture;
      gesture = null;
      lastPinch = null;
      if (closing || e.type !== "pointerup" || !g || g.multi) return;
      if (g.moved) {
        if (e.pointerType !== "mouse" && view.scale > 1) {
          const upT = e.timeStamp;
          const recent = g.samples.filter((s) => upT - s.t <= 100);
          if (recent.length >= 2 && upT - recent[recent.length - 1].t < 70) {
            const last = recent[recent.length - 1];
            let ref = recent[0];
            for (let i = recent.length - 2; i >= 0; i--) {
              ref = recent[i];
              if (last.t - ref.t >= 45) break;
            }
            const refDx = last.x - ref.x;
            const refDy = last.y - ref.y;

            let bestSpeed = 0;
            let bestVx = 0;
            let bestVy = 0;
            for (let j = recent.length - 1; j >= 1; j--) {
              const b = recent[j];
              for (let i = j - 1; i >= 0; i--) {
                const a = recent[i];
                const dt = b.t - a.t;
                if (dt < 20) continue;
                const vx = (b.x - a.x) / dt;
                const vy = (b.y - a.y) / dt;
                if (vx * refDx + vy * refDy < 0) break;
                const speed = Math.hypot(vx, vy);
                if (speed > bestSpeed) {
                  bestSpeed = speed;
                  bestVx = vx;
                  bestVy = vy;
                }
                if (dt >= 35) break;
              }
            }
            if (bestSpeed === 0) {
              const dt = last.t - recent[0].t;
              if (dt >= 6) {
                bestVx = (last.x - recent[0].x) / dt;
                bestVy = (last.y - recent[0].y) / dt;
                bestSpeed = Math.hypot(bestVx, bestVy);
              }
            }
            if (bestSpeed >= LIGHTBOX_INERTIA_MIN_SPEED) {
              bestVx *= LIGHTBOX_INERTIA_GAIN;
              bestVy *= LIGHTBOX_INERTIA_GAIN;
              bestSpeed *= LIGHTBOX_INERTIA_GAIN;
              if (bestSpeed > LIGHTBOX_INERTIA_MAX_SPEED) {
                const s = LIGHTBOX_INERTIA_MAX_SPEED / bestSpeed;
                bestVx *= s;
                bestVy *= s;
              }
              startInertia(bestVx, bestVy);
            }
          }
        }
        return;
      }
      if (e.pointerType === "mouse" && g.onImg) {
        toggleZoom(e);
        return;
      }
      const now = Date.now();
      if (lastTap && now - lastTap.time < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
        lastTap = null;
        clearTimeout(closeTimer);
        toggleZoom(e);
        return;
      }
      lastTap = { time: now, x: e.clientX, y: e.clientY };
      if (!g.onImg) closeTimer = setTimeout(close, 300);
    };
    stage.addEventListener("pointerup", onPointerEnd);
    stage.addEventListener("pointercancel", onPointerEnd);

    stage.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (closing) return;
      stopInertia();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(toStage(e.clientX, e.clientY), Math.exp(-dy * 0.0015));
    }, { passive: false });

    if (downloadBtn) {
      let downloading = false;
      downloadBtn.addEventListener("click", async () => {
        if (downloading) return;
        const triggerAnchor = (href, detectedExt = ext) => {
          const a = document.createElement("a");
          a.href = href;
          a.download = detectedExt ? `${baseName}.${detectedExt}` : baseName;
          a.rel = "noopener";
          a.style.display = "none";
          document.body.appendChild(a);
          a.click();
          a.remove();
        };
        if (!resolvedUrl || resolvedUrl.protocol === "data:" || resolvedUrl.protocol === "blob:") {
          triggerAnchor(resolvedUrl ? resolvedUrl.href : src);
          return;
        }
        downloading = true;
        try {
          const res = await fetch(resolvedUrl.href, {
            credentials: resolvedUrl.origin === location.origin ? "same-origin" : "omit",
            cache: "force-cache"
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const blob = await res.blob();
          const mime = (blob.type || "").split(";")[0].trim().toLowerCase();
          const blobUrl = URL.createObjectURL(blob);
          triggerAnchor(blobUrl, ext || IMAGE_EXT_BY_MIME[mime] || "");
          setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        } catch {
          if (resolvedUrl.origin === location.origin) {
            triggerAnchor(resolvedUrl.href);
          } else {
            window.open(resolvedUrl.href, "_blank", "noopener");
          }
        } finally {
          downloading = false;
        }
      });
    }

    closeBtn.addEventListener("click", close);

    const onPop = () => {
      popped = true;
      close();
    };
    const onNavigate = () => close();
    const onResize = () => {
      this._lastLightboxResizeAt = performance.now();
      if (closing) return;
      stopInertia();
      clampPan();
      apply(false);
      requestAnimationFrame(() => {
        if (closing) return;
        clampPan();
        apply(false);
      });
    };
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      close();
    });
    dialog.addEventListener("close", () => {
      clearTimeout(this._disconnectTimer);
      stopInertia();
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("location-changed", onNavigate);
      window.removeEventListener("hashchange", onNavigate);
      window.removeEventListener("resize", onResize);
      if (!popped && history.state?.comicLightbox) history.back();
      dialog.remove();
      this._closeLightbox = null;
      this._lightboxClosedAt = Date.now();
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    history.pushState({ comicLightbox: true }, "");
    window.addEventListener("popstate", onPop);
    window.addEventListener("location-changed", onNavigate);
    window.addEventListener("hashchange", onNavigate);
    window.addEventListener("resize", onResize);
    this._closeLightbox = close;

    const thumb = trigger?.isConnected ? trigger.getBoundingClientRect() : null;
    const target = img.getBoundingClientRect();
    if (thumb && thumb.width > 0 && target.width > 0) {
      const dx = thumb.left + thumb.width / 2 - (target.left + target.width / 2);
      const dy = thumb.top + thumb.height / 2 - (target.top + target.height / 2);
      const sx = thumb.width / target.width;
      img.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${sx})`, opacity: 0.6 },
          { transform: "translate(0px, 0px) scale(1)", opacity: 1 }
        ],
        { duration: LIGHTBOX_ANIM_MS, easing: "ease-out" }
      );
    } else {
      img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: LIGHTBOX_ANIM_MS, easing: "ease-out" });
    }

    actions.animate([{ opacity: 0 }, { opacity: 1 }], { duration: LIGHTBOX_ANIM_MS, easing: "ease-out" });
  }

  getCardSize() { return 1; }

  // Removed static getConfigElement so Home Assistant uses static getConfigForm()
  // (previously returned a custom editor which prevented the built-in form editor
  // from being shown)

  // Helper method to find comic-related image entities
  static findComicEntities(hass) {
    return Object.keys(hass.states).filter(eid => 
      eid.startsWith("image.") && (
        // Known comic integrations
        eid === "image.daily_fingerpori" ||
        // Generic comic-related names
        eid.includes("comic") || 
        eid.includes("strip") || 
        eid.includes("webcomic") ||
        eid.includes("daily_comic") ||
        eid.includes("garfield") ||
        eid.includes("xkcd") ||
        eid.includes("dilbert") ||
        eid.includes("calvin_and_hobbes") ||
        eid.includes("peanuts") ||
        eid.includes("web_comic")
      )
    );
  }

  static getStubConfig(hass) {
    const comicEntities = ComicCard.findComicEntities(hass);
    // Prefer daily_fingerpori if it exists, otherwise use the first comic entity found
    const preferredEntity = hass.states["image.daily_fingerpori"] ? "image.daily_fingerpori" : comicEntities[0];
    
    // If no comic entities are found, fall back to any image entity
    const fallbackEntity = preferredEntity || Object.keys(hass.states).find(eid => eid.startsWith("image."));
    
    return {
      entity: fallbackEntity || "",
      scaling: { mode: "limit_height", height: 250 },
      alignment: "left",
      lightbox: true
    };
  }

  // Add Home Assistant built-in form editor support (nested `scaling` object instead of dotted keys)
  static getConfigForm() {
    // Determine language: use only the page / Home Assistant language (<html lang="">).
    // Fall back to English if not present.
    const lang = (typeof document !== "undefined" && document.documentElement?.lang)
      ? document.documentElement.lang.split("-")[0]
      : "en";
    const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;

    // small helper to get translation for option labels or fall back to English
    const t = (keyOrDefault) => {
      // if key exists in dict return it, otherwise if passed a string not a key return it
      if (typeof keyOrDefault === "string" && dict[keyOrDefault]) return dict[keyOrDefault];
      return keyOrDefault;
    };

    return {
      schema: [
        // Restrict entity picker to image entities only
        { name: "entity", required: true, selector: { entity: { domain: "image" } } },
        { name: "lightbox", default: true, selector: { boolean: {} } },
        {
          name: "scaling",
          type: "grid",
          schema: [
            {
              name: "mode",
              selector: {
                select: {
                  options: [
                    { value: "limit_height", label: t("limit_height") },
                    { value: "fit", label: t("fit") },
                    { value: "noscale", label: t("noscale") }
                  ]
                }
              }
            },
            {
              name: "height",
              selector: { number: {} }
            }
          ]
        },
        {
          type: "grid",
          name: "",
          schema: [
            {
              name: "alignment",
              selector: {
                select: {
                  options: [
                    { value: "left", label: t("left") },
                    { value: "center", label: t("center") }
                  ]
                }
              }
            }
          ]
        }
      ],
      computeLabel: (schema) => {
        switch (schema.name) {
          case "entity":
            return dict.entity;
          case "mode":
            return dict.mode;
          case "height":
            return dict.height;
          case "alignment":
            return dict.alignment;
          case "lightbox":
            return dict.lightbox;
        }
        return undefined;
      },
      assertConfig: (config) => {
        if (!config || !config.entity) {
          throw new Error("Entity is required");
        }
        if (config.scaling && typeof config.scaling !== "object") {
          throw new Error("scaling must be an object");
        }
        if (
          config.scaling &&
          config.scaling.mode === "limit_height" &&
          (config.scaling.height === undefined || Number(config.scaling.height) <= 0)
        ) {
          throw new Error("scaling.height must be a positive number when using limit_height");
        }
      }
    };
  }
}
customElements.define("comic-card", ComicCard);

window.customCards = window.customCards || [];

// Function to register the card with appropriate preview setting
const registerComicCard = () => {
  // Initially register without preview
  window.customCards.push({
    type: "comic-card",
    name: "Comic Card",
    preview: false,
    description: "Display comics from image entities.",
  });

  // Function to check for comic entities and update preview setting
  const updatePreviewSetting = () => {
    let hass = null;
    
    // Try different methods to access Home Assistant
    if (window.hass && window.hass.states) {
      hass = window.hass;
    } else if (window.hassConnection?.conn?._hass?.states) {
      hass = window.hassConnection.conn._hass;
    } else {
      const homeAssistant = document.querySelector('home-assistant');
      if (homeAssistant && homeAssistant.hass && homeAssistant.hass.states) {
        hass = homeAssistant.hass;
      }
    }

    if (hass && hass.states) {
      const comicEntities = ComicCard.findComicEntities(hass);
      const hasComicEntities = comicEntities.length > 0;
      
      // Update the card registration with appropriate preview setting
      const cardIndex = window.customCards.findIndex(card => card.type === "comic-card");
      if (cardIndex !== -1) {
        window.customCards[cardIndex].preview = hasComicEntities;
      }
      
      return true; // Successfully updated
    }
    return false; // Hass not available yet
  };

  // Try to update immediately
  if (!updatePreviewSetting()) {
    // If not successful, retry periodically
    let attempts = 0;
    const maxAttempts = 10;
    const checkInterval = setInterval(() => {
      attempts++;
      if (updatePreviewSetting() || attempts >= maxAttempts) {
        clearInterval(checkInterval);
      }
    }, 1000);
  }
};

registerComicCard();
