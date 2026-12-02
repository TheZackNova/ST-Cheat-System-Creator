/**
 * Floating button that opens the Bảng Hệ Thống panel.
 * Draggable (mouse and touch), position remembered per browser, kept inside the viewport.
 */

const MARGIN = 8;
const DRAG_THRESHOLD = 5;
const SIZE = 48;
const POS_KEY = 'nlsp_fab_pos';
const FAB_ID = 'nlsp-fab';

/** Keep the button fully visible; invalid input goes to the bottom-right corner. */
export function clampPosition(pos, size, vw, vh) {
    const maxX = Math.max(MARGIN, vw - size - MARGIN);
    const maxY = Math.max(MARGIN, vh - size - MARGIN);
    const x = pos && typeof pos.x === 'number' ? pos.x : NaN;
    const y = pos && typeof pos.y === 'number' ? pos.y : NaN;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: maxX, y: Math.max(MARGIN, maxY - 80) };
    return {
        x: Math.min(Math.max(MARGIN, Math.round(x)), maxX),
        y: Math.min(Math.max(MARGIN, Math.round(y)), maxY),
    };
}

export function isDrag(start, now) {
    return Math.hypot(now.x - start.x, now.y - start.y) > DRAG_THRESHOLD;
}

function readPos() {
    try { return JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch (e) { return null; }
}
function writePos(pos) {
    try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch (e) { /* private mode */ }
}

const CSS = `
#${FAB_ID}{position:fixed;z-index:999990;width:${SIZE}px;height:${SIZE}px;border-radius:50%;
display:flex;align-items:center;justify-content:center;font-size:22px;cursor:pointer;user-select:none;
touch-action:none;background:var(--t-ballBg,rgba(12,22,45,.78));color:var(--t-title,#e4eeff);
border:1px solid var(--t-btnBorder,rgba(55,145,240,.38));box-shadow:0 4px 16px rgba(0,0,0,.35),0 0 10px var(--t-neon2,transparent);
backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);transition:background .2s ease,box-shadow .2s ease,opacity .2s ease;opacity:.88}
#${FAB_ID}:hover,#${FAB_ID}:focus-visible{background:var(--t-ballBgH,rgba(28,55,125,.82));opacity:1;outline:none}
#${FAB_ID}.dragging{opacity:1;transition:none;cursor:grabbing}
#${FAB_ID}.linked::after{content:'';position:absolute;right:3px;top:3px;width:9px;height:9px;border-radius:50%;
background:var(--t-success,#38a068);box-shadow:0 0 6px var(--t-success,#38a068)}
@media (prefers-reduced-motion:reduce){#${FAB_ID}{transition:none}}`;

/**
 * @param {{ onClick: () => void, isLinked: () => boolean }} opts
 * @returns {{ show(on: boolean): void, paintLinked(): void, dispose(): void }}
 */
export function createFab({ onClick, isLinked }) {
    let el = null;
    let pos = null;

    const place = () => {
        if (!el) return;
        pos = clampPosition(pos, SIZE, window.innerWidth, window.innerHeight);
        el.style.left = pos.x + 'px';
        el.style.top = pos.y + 'px';
    };
    const onResize = () => place();

    function mount() {
        if (el) return;
        if (!document.getElementById(FAB_ID + '-style')) {
            const style = document.createElement('style');
            style.id = FAB_ID + '-style';
            style.textContent = CSS;
            document.head.appendChild(style);
        }
        el = document.createElement('div');
        el.id = FAB_ID;
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('aria-label', 'Mở Bảng Hệ Thống');
        el.title = 'Bảng Hệ Thống (kéo để di chuyển)';
        el.textContent = '🔮';
        document.body.appendChild(el);
        pos = readPos();
        place();
        paintLinked();

        let start = null;
        let origin = null;
        let dragging = false;
        el.addEventListener('pointerdown', (ev) => {
            if (ev.button !== undefined && ev.button !== 0) return;
            start = { x: ev.clientX, y: ev.clientY };
            origin = { ...pos };
            dragging = false;
            el.setPointerCapture(ev.pointerId);
        });
        el.addEventListener('pointermove', (ev) => {
            if (!start) return;
            const now = { x: ev.clientX, y: ev.clientY };
            if (!dragging && !isDrag(start, now)) return;
            dragging = true;
            el.classList.add('dragging');
            pos = { x: origin.x + now.x - start.x, y: origin.y + now.y - start.y };
            place();
        });
        const end = (ev) => {
            if (!start) return;
            try { el.releasePointerCapture(ev.pointerId); } catch (e) { /* already released */ }
            const wasDrag = dragging;
            start = null;
            dragging = false;
            el.classList.remove('dragging');
            if (wasDrag) writePos(pos);
            else if (ev.type === 'pointerup') onClick();
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
        el.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onClick(); }
        });
        window.addEventListener('resize', onResize);
    }

    function unmount() {
        if (!el) return;
        window.removeEventListener('resize', onResize);
        el.remove();
        el = null;
    }

    function paintLinked() {
        if (!el) return;
        const linked = !!isLinked();
        el.classList.toggle('linked', linked);
        el.title = 'Bảng Hệ Thống' + (linked ? ' · đã liên kết thẻ' : '') + ' (kéo để di chuyển)';
    }

    return {
        show(on) { if (on) mount(); else unmount(); },
        paintLinked,
        dispose: unmount,
    };
}
