import { 
    Player, 
    Alien, 
    Bullet, 
    Particle, 
    PowerUp, 
    PowerUpType,
    AlienType,
    BlastZone,
    Star,
    Nebula,
    GameState,
    ShipId
} from '../types';
import { 
    CANVAS_WIDTH, 
    CANVAS_HEIGHT, 
    COLORS, 
    PALETTES
} from '../constants';
import { HD_SHIPS, HD_ENEMIES, HD_POWERUPS, HD_BULLETS, getTransparentImageCanvas, getScaledSprite, getFlashSprite, colorToRgba, getGlowSprite } from '../utils/graphics';
import { getPlayerShieldRadius } from './collisions/utils';

const SHIP_THRUSTER_COLORS: Record<ShipId, string> = {
    MATTEWS: '#38bdf8',
    TOPHE: '#06b6d4',
    BOLTON: '#f97316',
    JEFF: '#a855f7',
    MICKA: '#22c55e',
    BALI: '#ef4444',
};

export const getShipThrusterColor = (shipId: ShipId): string => {
    return SHIP_THRUSTER_COLORS[shipId] || '#38bdf8';
};

let hitFlashCanvas: HTMLCanvasElement | null = null;
let hitFlashCtx: CanvasRenderingContext2D | null = null;

const getHitFlashCanvas = (width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null => {
    if (typeof document === 'undefined') return null;
    if (!hitFlashCanvas) {
        hitFlashCanvas = document.createElement('canvas');
        hitFlashCtx = hitFlashCanvas.getContext('2d');
    }
    if (!hitFlashCtx) return null;
    // Grow-only scratch canvas avoids GPU backing-store reallocation when enemies of different sizes are damaged in the same frame
    if (hitFlashCanvas.width < width || hitFlashCanvas.height < height) {
        hitFlashCanvas.width = Math.max(hitFlashCanvas.width, width);
        hitFlashCanvas.height = Math.max(hitFlashCanvas.height, height);
    } else {
        hitFlashCtx.clearRect(0, 0, width, height);
    }
    return { canvas: hitFlashCanvas, ctx: hitFlashCtx };
};

// --- OFFSCREEN CACHES & HD ASSET PRELOADING ---

const bgGradientCache: Record<number, HTMLCanvasElement> = {};
let overlayCanvas: HTMLCanvasElement | null = null;
let blastZoneCanvas: HTMLCanvasElement | null = null;
let flameSpriteCanvas: HTMLCanvasElement | null = null;
let smokeSpriteCanvas: HTMLCanvasElement | null = null;
const nebulaCache: Record<string, HTMLCanvasElement> = {};

const SECTOR_BG_URLS: readonly string[] = [
    '/assets/backgrounds/sector_1_orbital.jpg',
    '/assets/backgrounds/sector_2_abyss.jpg',
    '/assets/backgrounds/sector_3_fortress.jpg',
];
const EXPLOSION_SHEET_URL = '/assets/vfx/explosion_sheet.jpg';
const EXPLOSION_COLS = 4;
const EXPLOSION_ROWS = 2;
const EXPLOSION_FRAMES = EXPLOSION_COLS * EXPLOSION_ROWS;

// Deterministic offsets for cascading Boss Meltdown multi-detonations (zero per-frame allocation)
const MELTDOWN_OFFSETS: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.42, -0.34, 0.72, 0.14],
    [0.44, -0.26, 0.68, 0.28],
    [-0.30, 0.40, 0.78, 0.42],
    [0.36, 0.34, 0.82, 0.56],
];

const sectorBgImages: Array<HTMLImageElement | null> = [null, null, null];
let explosionSheetImage: HTMLImageElement | null = null;
let assetsPreloadStarted = false;

// Lightweight crossfade state between sectors
let activeSectorIdx = 0;
let previousSectorIdx = 0;
let sectorFadeProgress = 1;
let lastBgGameTime = -1;

const ensureHdAssetsLoaded = (): void => {
    if (assetsPreloadStarted || typeof Image === 'undefined') return;
    assetsPreloadStarted = true;
    for (let i = 0; i < SECTOR_BG_URLS.length; i++) {
        const img = new Image();
        img.decoding = 'async';
        img.src = SECTOR_BG_URLS[i];
        sectorBgImages[i] = img;
    }
    const expImg = new Image();
    expImg.decoding = 'async';
    expImg.src = EXPLOSION_SHEET_URL;
    explosionSheetImage = expImg;
};

const isImageReady = (img: HTMLImageElement | null): img is HTMLImageElement => {
    return img !== null && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0;
};

const drawExplosionFrame = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    drawSize: number,
    progress: number,
    alpha: number
): boolean => {
    if (!isImageReady(explosionSheetImage) || alpha <= 0.01) return false;
    const clamped = Math.max(0, Math.min(0.9999, progress));
    const frame = Math.floor(clamped * EXPLOSION_FRAMES);
    const col = frame % EXPLOSION_COLS;
    const row = Math.floor(frame / EXPLOSION_COLS);
    const cellW = explosionSheetImage.naturalWidth / EXPLOSION_COLS;
    const cellH = explosionSheetImage.naturalHeight / EXPLOSION_ROWS;
    const half = drawSize / 2;

    const prevOp = ctx.globalCompositeOperation;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.drawImage(
        explosionSheetImage,
        col * cellW,
        row * cellH,
        cellW,
        cellH,
        cx - half,
        cy - half,
        drawSize,
        drawSize
    );
    ctx.globalAlpha = prevAlpha;
    ctx.globalCompositeOperation = prevOp;
    return true;
};

const drawSectorParallax = (
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    scrollY: number,
    alpha: number
): void => {
    if (alpha <= 0.005) return;
    const aspect = img.naturalHeight / img.naturalWidth;
    const drawW = CANVAS_WIDTH;
    const drawH = Math.max(CANVAS_HEIGHT, Math.round(drawW * aspect));
    const offsetY = ((scrollY % drawH) + drawH) % drawH;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha;
    // Two seamless tiles covering the viewport vertically
    ctx.drawImage(img, 0, offsetY - drawH, drawW, drawH);
    ctx.drawImage(img, 0, offsetY, drawW, drawH);
    ctx.globalAlpha = prevAlpha;
};

const SECTOR_PALETTES: Array<[string, string, string]> = [
    ['#05020f', '#090418', '#110626'], // Sector 1: Deep Indigo-Violet
    ['#030812', '#061020', '#0a1930'], // Sector 2: Abyssal Cyber-Teal
    ['#0a020c', '#120418', '#1c0724'], // Sector 3: Crimson Nebula Void
];

const getBgGradientCanvas = (level: number): HTMLCanvasElement => {
    const sectorIdx = Math.max(0, (level - 1) % SECTOR_PALETTES.length);
    if (bgGradientCache[sectorIdx]) return bgGradientCache[sectorIdx];
    const [top, mid, bottom] = SECTOR_PALETTES[sectorIdx];
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
        gradient.addColorStop(0, top);
        gradient.addColorStop(0.55, mid);
        gradient.addColorStop(1, bottom);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
    bgGradientCache[sectorIdx] = canvas;
    return canvas;
};

const getSmokeSpriteCanvas = (): HTMLCanvasElement => {
    if (smokeSpriteCanvas) return smokeSpriteCanvas;
    const size = 48;
    const half = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
        grad.addColorStop(0, 'rgba(180, 185, 210, 0.45)');
        grad.addColorStop(0.5, 'rgba(110, 115, 145, 0.22)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
    }
    smokeSpriteCanvas = canvas;
    return canvas;
};

const getOverlayCanvas = (): HTMLCanvasElement => {
    if (overlayCanvas) return overlayCanvas;
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
        for (let i = 0; i < CANVAS_HEIGHT; i += 3) {
            ctx.fillRect(0, i, CANVAS_WIDTH, 1);
        }
        const rad = ctx.createRadialGradient(
            CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, CANVAS_HEIGHT / 3,
            CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, CANVAS_HEIGHT
        );
        rad.addColorStop(0, 'rgba(0,0,0,0)');
        rad.addColorStop(1, 'rgba(3,0,12,0.65)');
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
    overlayCanvas = canvas;
    return canvas;
};

const getNebulaCanvas = (color: string, size: number): HTMLCanvasElement => {
    const key = `${color}_${Math.round(size)}`;
    if (nebulaCache[key]) return nebulaCache[key];
    const dim = Math.max(2, Math.ceil(size * 2));
    const half = dim / 2;
    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createRadialGradient(half, half, 0, half, half, size);
        grad.addColorStop(0, color);
        grad.addColorStop(0.6, colorToRgba(color, 0.3));
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, dim, dim);
    }
    nebulaCache[key] = canvas;
    return canvas;
};

const getBlastZoneCanvas = (): HTMLCanvasElement => {
    if (blastZoneCanvas) return blastZoneCanvas;
    const size = 128;
    const half = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const radGrad = ctx.createRadialGradient(half, half, 0, half, half, half);
        radGrad.addColorStop(0, '#ffffff');
        radGrad.addColorStop(0.3, '#facc15');
        radGrad.addColorStop(0.6, '#f97316');
        radGrad.addColorStop(0.85, '#ef4444');
        radGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = radGrad;
        ctx.fillRect(0, 0, size, size);
    }
    blastZoneCanvas = canvas;
    return canvas;
};

const getFlameSpriteCanvas = (): HTMLCanvasElement => {
    if (flameSpriteCanvas) return flameSpriteCanvas;
    const size = 64;
    const half = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const flameGrad = ctx.createRadialGradient(half, half, 0, half, half, half);
        flameGrad.addColorStop(0, '#ffffff');
        flameGrad.addColorStop(0.3, '#facc15');
        flameGrad.addColorStop(0.7, '#ea580c');
        flameGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = flameGrad;
        ctx.fillRect(0, 0, size, size);
    }
    flameSpriteCanvas = canvas;
    return canvas;
};

const drawGlow = (
    ctx: CanvasRenderingContext2D,
    color: string,
    cx: number,
    cy: number,
    radius: number,
    alpha = 0.7
) => {
    const prevOp = ctx.globalCompositeOperation;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(getGlowSprite(color), cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.globalAlpha = prevAlpha;
    ctx.globalCompositeOperation = prevOp;
};

// --- HELPERS ---

const drawCachedSprite = (
    ctx: CanvasRenderingContext2D, 
    cache: Record<string, HTMLCanvasElement>, 
    key: string, 
    x: number, 
    y: number, 
    w: number, 
    h: number
) => {
    if (cache[key]) {
        ctx.drawImage(cache[key], x, y, w, h);
        return;
    }
    if (key.includes('_')) {
        const baseKey = key.split('_')[0];
        if (cache[baseKey]) {
             ctx.drawImage(cache[baseKey], x, y, w, h);
             return;
        }
    }
    ctx.fillStyle = '#ff00ff';
    ctx.fillRect(x, y, w, h);
};

// --- SUB-RENDERERS ---

const renderBackground = (ctx: CanvasRenderingContext2D, stars: Star[], nebulas: Nebula[], gameTime: number, level: number) => {
    ensureHdAssetsLoaded();

    // Layer 1: Low-contrast Sector Deep Space Gradient (ART_BIBLE Level 1 + instant fallback)
    ctx.drawImage(getBgGradientCanvas(level), 0, 0);

    // Layer 1a: Painted HD Sector Background with slow vertical parallax & smooth crossfade
    const targetSectorIdx = Math.max(0, (level - 1) % SECTOR_BG_URLS.length);
    if (targetSectorIdx !== activeSectorIdx) {
        previousSectorIdx = activeSectorIdx;
        activeSectorIdx = targetSectorIdx;
        sectorFadeProgress = 0;
    }
    if (sectorFadeProgress < 1) {
        const dt = lastBgGameTime >= 0 && gameTime >= lastBgGameTime
            ? Math.min(4, gameTime - lastBgGameTime)
            : 1;
        sectorFadeProgress = Math.min(1, sectorFadeProgress + dt * 0.012);
    }
    lastBgGameTime = gameTime;

    const scrollY = gameTime * 0.32;
    const baseOpacity = 0.28; // Level 1 ART_BIBLE: low luminance to preserve bullet readability
    const prevImg = sectorBgImages[previousSectorIdx];
    const currImg = sectorBgImages[activeSectorIdx];
    if (sectorFadeProgress < 1 && isImageReady(prevImg)) {
        drawSectorParallax(ctx, prevImg, scrollY, baseOpacity * (1 - sectorFadeProgress));
    }
    if (isImageReady(currImg)) {
        drawSectorParallax(ctx, currImg, scrollY, baseOpacity * sectorFadeProgress);
    }

    // Layer 1b: Distant Nebulae (vibrant enough for atmosphere, restrained for bullet readability)
    ctx.globalAlpha = 0.34;
    for (let i = 0; i < nebulas.length; i++) {
        const neb = nebulas[i];
        const nebCanvas = getNebulaCanvas(neb.color, neb.size);
        ctx.drawImage(nebCanvas, neb.x - neb.size, neb.y - neb.size);
    }

    // Layer 2: Scrolling Raiden-style Orbital Grid & Station Silhouettes (fast depth parallax)
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.045)';
    ctx.lineWidth = 1;
    const gridSpacing = 100;
    const gridOffsetY = (gameTime * 1.15) % gridSpacing;
    ctx.beginPath();
    for (let y = gridOffsetY - gridSpacing; y < CANVAS_HEIGHT; y += gridSpacing) {
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_WIDTH, y);
    }
    for (let x = gridSpacing / 2; x < CANVAS_WIDTH; x += gridSpacing) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CANVAS_HEIGHT);
    }
    ctx.stroke();

    // Subtle geometric orbital debris / ring silhouettes
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1.25;
    const driftY = (gameTime * 0.85) % (CANVAS_HEIGHT + 160);
    for (let i = 0; i < 4; i++) {
        const sx = ((i * 270 + 110) % (CANVAS_WIDTH - 140)) + 70;
        const sy = ((driftY + i * 240) % (CANVAS_HEIGHT + 160)) - 80;
        const r = 28 + i * 10;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
            const a = (Math.PI / 3) * k + gameTime * 0.0025 * (i % 2 === 0 ? 1 : -1);
            const px = sx + r * Math.cos(a);
            const py = sy + r * Math.sin(a);
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
    }
    ctx.restore();

    // Layer 3: Multi-depth Starfield (discrete low-luminance dots, no streaks or glow to keep projectiles readable)
    for (let i = 0; i < stars.length; i++) {
        const star = stars[i];
        const pulse = Math.sin(gameTime * 0.04 + star.x) * 0.15 + 0.85;
        const size = Math.min(star.size, 2.2);
        ctx.fillStyle = star.speed > 3 ? '#cbd5e1' : star.speed > 1.2 ? '#94a3b8' : '#64748b';
        ctx.globalAlpha = Math.min(0.45, Math.max(0.15, star.alpha * pulse));
        ctx.fillRect(star.x, star.y, size, size);
    }
    ctx.globalAlpha = 1;
};

const renderBlastZones = (ctx: CanvasRenderingContext2D, blastZones: BlastZone[], gameTime: number) => {
    const sprite = getBlastZoneCanvas();
    const prevOp = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < blastZones.length; i++) {
        const zone = blastZones[i];

        if (zone.kind === 'STASIS') {
            const fadeAlpha = Math.min(1, zone.life * 4);
            const r = zone.radius * (1 + Math.sin(gameTime * 0.08) * 0.03);
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';

            // Translucent temporal stasis dome
            const grad = ctx.createRadialGradient(zone.x, zone.y, r * 0.1, zone.x, zone.y, r);
            grad.addColorStop(0, `rgba(99, 102, 241, ${0.14 * fadeAlpha})`);
            grad.addColorStop(0.65, `rgba(56, 189, 248, ${0.22 * fadeAlpha})`);
            grad.addColorStop(1, `rgba(14, 165, 233, ${0.06 * fadeAlpha})`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(zone.x, zone.y, r, 0, Math.PI * 2);
            ctx.fill();

            // Rotating dashed outer stasis ring
            ctx.globalCompositeOperation = 'lighter';
            ctx.translate(zone.x, zone.y);
            ctx.rotate(gameTime * 0.02);
            ctx.strokeStyle = '#38bdf8';
            ctx.globalAlpha = 0.78 * fadeAlpha;
            ctx.lineWidth = 2.5;
            ctx.setLineDash([12, 8]);
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.stroke();

            // Counter-rotating inner purple temporal ring
            ctx.rotate(-gameTime * 0.05);
            ctx.strokeStyle = '#c084fc';
            ctx.globalAlpha = 0.55 * fadeAlpha;
            ctx.lineWidth = 1.6;
            ctx.setLineDash([6, 10]);
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.restore();
            continue;
        }

        const pulse = 1 + Math.sin(gameTime * 0.25) * 0.08;
        const currentRadius = zone.radius * pulse;
        const progress = Math.max(0, Math.min(1, 1 - zone.life));

        // Primary HD additive explosion frame (fallback to procedural radial sprite)
        const drewHd = drawExplosionFrame(
            ctx,
            zone.x,
            zone.y,
            currentRadius * 2.4,
            progress,
            zone.life * 0.95
        );
        if (!drewHd) {
            ctx.globalAlpha = zone.life * 0.9;
            ctx.drawImage(sprite, zone.x - currentRadius, zone.y - currentRadius, currentRadius * 2, currentRadius * 2);
        }

        // Boss Meltdown: cascading multi-detonations on large blast zones
        if (zone.maxRadius >= 90 || zone.radius >= 80) {
            const spread = Math.max(zone.radius, zone.maxRadius * 0.8);
            for (let k = 0; k < MELTDOWN_OFFSETS.length; k++) {
                const [ox, oy, scale, delay] = MELTDOWN_OFFSETS[k];
                const subProgress = (progress - delay) / (1 - delay);
                if (subProgress > 0 && subProgress < 1) {
                    const subAlpha = Math.sin(subProgress * Math.PI) * 0.9;
                    const sx = zone.x + ox * spread;
                    const sy = zone.y + oy * spread;
                    drawExplosionFrame(ctx, sx, sy, spread * scale * 1.4, subProgress, subAlpha);
                }
            }
        }

        // Crisp expanding shockwave ring (Option B Maîtrisée VFX)
        const ringRadius = currentRadius * (1.15 + progress * 0.35);
        ctx.globalAlpha = zone.life * 0.75;
        ctx.strokeStyle = zone.life > 0.5 ? '#fef08a' : '#fb923c';
        ctx.lineWidth = Math.max(1.5, 4 * zone.life);
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, ringRadius, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = prevOp;
};

const renderBullet = (ctx: CanvasRenderingContext2D, b: Bullet, gameTime: number, player: Player, cache: Record<string, HTMLCanvasElement>) => {
    let jitterX = 0;
    let jitterY = 0;

    if (b.isEnemy && player.active && player.isShielding && player.shieldEnergy > 0) {
        const cx = b.pos.x + b.width / 2;
        const cy = b.pos.y + b.height / 2;
        const pcx = player.pos.x + player.width / 2;
        const pcy = player.pos.y + player.height / 2;
        const dist = Math.hypot(cx - pcx, cy - pcy);
        
        if (dist < 120) { 
             jitterX = (Math.random() - 0.5) * 6;
             jitterY = (Math.random() - 0.5) * 6;
        }
    }

    ctx.save();
    ctx.translate(jitterX, jitterY);

    if (b.variant === 'PLAYER_MISSILE') {
        let rotation = b.missilePhase === 'DROP' ? b.vx * 0.2 : 0;
        ctx.translate(b.pos.x + b.width/2, b.pos.y + b.height/2);
        ctx.rotate(rotation);
        drawGlow(ctx, '#f87171', 0, 0, Math.max(b.width, b.height) * 0.9, 0.55);
        let spriteKey = 'MISSILE_SMALL';
        if (b.missileSize === 'MEDIUM') spriteKey = 'MISSILE_MEDIUM';
        if (b.missileSize === 'LARGE') spriteKey = 'MISSILE_LARGE';
        drawCachedSprite(ctx, cache, spriteKey, -b.width/2, -b.height/2, b.width, b.height);
        
        // Thruster smoke trail for player missile
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-2, b.height/2, 4, 6 + Math.random()*4);
        ctx.restore();
        return;
    }
    
    if (b.variant === 'PLAYER_FLAME') {
        const life = Math.max(0, Math.min(1, b.life ?? 1));
        const isBolton = player.shipId === 'BOLTON';
        const cx = b.pos.x + b.width * 0.5;
        const cy = b.pos.y + b.height * 0.5;
        const baseR = Math.max(8, b.width * 0.55);
        const radius = baseR * (isBolton ? 1.22 : 1.0) + Math.sin(gameTime * 0.7 + (b.wavePhase ?? 0)) * 2.2;
        const angle = Math.atan2(b.velocity, b.vx) + Math.PI * 0.5;

        ctx.globalCompositeOperation = 'lighter';

        // 1. Outer thermal fire aura (shifts from bright orange to deep crimson at plume tip)
        const outerColor = life > 0.45 ? '#f97316' : '#dc2626';
        drawGlow(ctx, outerColor, cx, cy, radius * (isBolton ? 2.1 : 1.65), life * (isBolton ? 0.65 : 0.45));

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);

        // 2. Stretched main flame plume sprite along jet vector
        ctx.globalAlpha = Math.min(1, life * 1.15);
        const stretchY = isBolton ? 1.48 : 1.3;
        ctx.drawImage(
            getFlameSpriteCanvas(),
            -radius,
            -radius * stretchY,
            radius * 2,
            radius * 2 * stretchY
        );

        // 3. Swirling fire tongue lobes for organic flamethrower turbulence
        const wobble = Math.sin(gameTime * 0.55 + (b.wavePhase ?? 0)) * radius * 0.22;
        ctx.fillStyle = life > 0.55 ? '#fde047' : life > 0.25 ? '#f97316' : '#b91c1c';
        ctx.globalAlpha = life * (isBolton ? 0.78 : 0.6);
        ctx.beginPath();
        ctx.moveTo(0, -radius * stretchY * 0.92);
        ctx.quadraticCurveTo(radius * 0.72 + wobble, -radius * 0.15, 0, radius * 0.85);
        ctx.quadraticCurveTo(-radius * 0.72 + wobble, -radius * 0.15, 0, -radius * stretchY * 0.92);
        ctx.fill();

        // 4. High-temperature incandescent core (Bolton gets blue-white plasma torch core near nozzle!)
        if (life > 0.35) {
            const coreScale = (life - 0.35) / 0.65;
            if (isBolton && life > 0.62) {
                ctx.fillStyle = '#7dd3fc';
                ctx.globalAlpha = ((life - 0.62) / 0.38) * 0.75;
                ctx.beginPath();
                ctx.ellipse(0, radius * 0.1, radius * 0.48 * coreScale, radius * 0.78 * coreScale, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = coreScale * (isBolton ? 0.95 : 0.8);
            ctx.beginPath();
            ctx.ellipse(0, 0, radius * 0.28 * coreScale, radius * 0.55 * coreScale, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // 5. Bolton signature orbiting fire sparks inside the jet
        if (isBolton) {
            ctx.rotate(b.rotation ?? gameTime * 0.18);
            ctx.fillStyle = '#fef08a';
            ctx.globalAlpha = life * 0.9;
            ctx.beginPath();
            ctx.arc(radius * 0.58, -radius * 0.25, 2.2, 0, Math.PI * 2);
            ctx.arc(-radius * 0.52, radius * 0.3, 1.8, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
        ctx.restore();
        return;
    }

    if (b.variant === 'UFO_BEAM') {
        const pulse = Math.abs(Math.sin(gameTime * 0.8));
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(239, 68, 68, ${0.35 + pulse * 0.2})`;
        ctx.fillRect(b.pos.x - 4, b.pos.y, b.width + 8, b.height);
        ctx.fillStyle = `rgba(248, 113, 113, ${0.6 + pulse * 0.3})`;
        ctx.fillRect(b.pos.x + b.width * 0.15, b.pos.y, b.width * 0.7, b.height);
        ctx.fillStyle = `rgba(255, 255, 255, ${0.85 + pulse * 0.15})`;
        ctx.fillRect(b.pos.x + b.width * 0.35, b.pos.y, b.width * 0.3, b.height);
        ctx.restore();
        return;
    }

    const cx = b.pos.x + b.width / 2;
    const cy = b.pos.y + b.height / 2;

    switch (b.variant) {
        case 'PLAYER_BEAM':
            drawGlow(ctx, COLORS.powerupBeam, cx, cy, Math.max(b.width, b.height) * 0.7, 0.5);
            // Outer Glowing Beam
            ctx.fillStyle = COLORS.powerupBeam;
            ctx.fillRect(b.pos.x - 1, b.pos.y, b.width + 2, b.height);
            // Incandescent White Core
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(b.pos.x + 1, b.pos.y, b.width - 2, b.height);
            break;
        case 'PLAYER_SPREAD':
            ctx.translate(cx, cy);
            ctx.rotate(Math.atan2(b.velocity, b.vx) - Math.PI / 2);
            drawGlow(ctx, COLORS.powerupSpread, 0, 0, 12, 0.55);
            ctx.fillStyle = COLORS.powerupSpread;
            ctx.beginPath();
            ctx.ellipse(0, 0, 4, 8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.ellipse(0, 0, 2, 4, 0, 0, Math.PI * 2);
            ctx.fill();
            break;
        case 'PLAYER_SIDEWINDER':
            ctx.translate(cx, cy);
            ctx.rotate(gameTime * 0.25); 
            drawGlow(ctx, COLORS.powerupSidewinder, 0, 0, 14, 0.6);
            ctx.fillStyle = COLORS.powerupSidewinder;
            ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(-2, -2, 3, 0, Math.PI * 2); ctx.fill();
            break;
        case 'ENEMY_NORMAL': {
            const r = Math.max(4, b.width * 0.48);
            const speed = Math.hypot(b.vx, b.velocity) || 1;
            const nx = b.vx / speed;
            const ny = b.velocity / speed;
            const trailLen = r * 2.4;
            drawGlow(ctx, '#4ade80', cx, cy, r * 2.1, 0.55);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            // Short directional comet tail
            ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
            ctx.lineWidth = Math.max(2, r * 0.7);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(cx - nx * trailLen, cy - ny * trailLen);
            ctx.lineTo(cx, cy);
            ctx.stroke();
            // Outer acid plasma ring & core
            ctx.fillStyle = '#22c55e';
            ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#bbf7d0';
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, r * 0.48), 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            break;
        }
        case 'ENEMY_FAST': {
            const r = Math.max(4, b.width * 0.5);
            const angle = Math.atan2(b.velocity, b.vx);
            const len = r * 2.4;
            drawGlow(ctx, '#e879f9', cx, cy, r * 2.4, 0.68);
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(angle);
            ctx.globalCompositeOperation = 'lighter';
            // Magenta wake
            ctx.fillStyle = 'rgba(192, 38, 211, 0.45)';
            ctx.beginPath();
            ctx.moveTo(len * 0.55, 0);
            ctx.lineTo(-len * 0.9, -r * 0.65);
            ctx.lineTo(-len * 0.4, 0);
            ctx.lineTo(-len * 0.9, r * 0.65);
            ctx.closePath();
            ctx.fill();
            // Sharp plasma dart diamond
            ctx.fillStyle = '#e879f9';
            ctx.beginPath();
            ctx.moveTo(len * 0.75, 0);
            ctx.lineTo(0, -r * 0.62);
            ctx.lineTo(-len * 0.55, 0);
            ctx.lineTo(0, r * 0.62);
            ctx.closePath();
            ctx.fill();
            // White-hot core diamond
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(len * 0.45, 0);
            ctx.lineTo(0, -r * 0.28);
            ctx.lineTo(-len * 0.28, 0);
            ctx.lineTo(0, r * 0.28);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
            break;
        }
        case 'ENEMY_HEAVY': {
            const r = Math.max(6, b.width * 0.5);
            const pulse = 1 + Math.sin(gameTime * 0.28) * 0.1;
            drawGlow(ctx, '#fbbf24', cx, cy, r * 2.5, 0.72);
            ctx.save();
            ctx.translate(cx, cy);
            // Dark armored octagonal shell
            ctx.fillStyle = '#451a03';
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
                const a = (i * Math.PI) / 4 + Math.PI / 8;
                const px = Math.cos(a) * r;
                const py = Math.sin(a) * r;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Two rotating energy arcs
            ctx.rotate(gameTime * 0.14);
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.arc(0, 0, r * 1.18, -0.7, 0.7); ctx.stroke();
            ctx.beginPath(); ctx.arc(0, 0, r * 1.18, Math.PI - 0.7, Math.PI + 0.7); ctx.stroke();
            // Pulsing incandescent core
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(0, 0, Math.max(2.6, r * 0.44 * pulse), 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            break;
        }
        case 'BOSS': {
            const r = Math.max(6, b.width / 2);
            drawGlow(ctx, '#ef4444', cx, cy, r * 2.6, 0.72);
            ctx.save();
            ctx.translate(cx, cy);
            ctx.fillStyle = '#991b1b';
            ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
            // Rotating dashed energy crown
            ctx.save();
            ctx.rotate(gameTime * 0.08);
            ctx.strokeStyle = '#fda4af';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 4]);
            ctx.beginPath(); ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
            ctx.fillStyle = '#ef4444';
            ctx.beginPath(); ctx.arc(0, 0, Math.max(2, r - 2), 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(0, 0, Math.max(2.4, r * 0.55), 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            break;
        }
        case 'ENEMY_SNIPER': {
            const angle = Math.atan2(b.velocity, b.vx);
            const len = Math.max(26, b.height);
            const trailLen = 52;
            drawGlow(ctx, '#f43f5e', cx, cy, len * 1.1, 0.85);
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(angle);
            ctx.globalCompositeOperation = 'lighter';
            // Long glowing sniper tracer trail behind projectile
            const grad = ctx.createLinearGradient(-trailLen, 0, len * 0.5, 0);
            grad.addColorStop(0, 'rgba(244, 63, 94, 0)');
            grad.addColorStop(0.55, 'rgba(244, 63, 94, 0.85)');
            grad.addColorStop(1, '#ffffff');
            ctx.strokeStyle = grad;
            ctx.lineWidth = Math.max(5, b.width * 0.85);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-trailLen, 0);
            ctx.lineTo(len * 0.45, 0);
            ctx.stroke();
            // White-hot core needle
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(-len * 0.55, 0);
            ctx.lineTo(len * 0.5, 0);
            ctx.stroke();
            // Reinforced tip flash
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(len * 0.5, 0, 3.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            break;
        }
        case 'ENEMY_DESTRUCTIBLE': {
            const r = Math.max(6, b.width * 0.48);
            const pulse = 1 + Math.sin(gameTime * 0.3) * 0.14;
            drawGlow(ctx, '#f97316', cx, cy, r * 2.4, 0.65);
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(gameTime * 0.08);
            // 6 triangular plasma spikes
            ctx.fillStyle = '#f97316';
            for (let i = 0; i < 6; i++) {
                ctx.save();
                ctx.rotate((i * Math.PI) / 3);
                ctx.beginPath();
                ctx.moveTo(0, -r * 1.38);
                ctx.lineTo(-r * 0.32, -r * 0.62);
                ctx.lineTo(r * 0.32, -r * 0.62);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }
            // Armored dark core
            ctx.fillStyle = '#1e1b4b';
            ctx.strokeStyle = '#fb923c';
            ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            // Pulsing white core indicating destructible target
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(0, 0, Math.max(2.2, r * 0.38 * pulse), 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            break;
        }
        case 'ENEMY_GALAXY': {
            const drawSize = Math.max(16, b.width * 1.35);
            const rot = b.rotation ?? gameTime * 0.065;
            const galaxyImg = HD_BULLETS.ENEMY_GALAXY;
            drawGlow(ctx, '#6366f1', cx, cy, drawSize * 0.65, 0.35);
            if (isImageReady(galaxyImg)) {
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(rot);
                ctx.globalCompositeOperation = 'lighter';
                const half = drawSize / 2;
                ctx.drawImage(galaxyImg, -half, -half, drawSize, drawSize);
                ctx.restore();
                // Discreet incandescent core for immediate hitbox clarity
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(cx, cy, Math.max(2, b.width * 0.14), 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            } else {
                const r = Math.max(6, b.width * 0.5);
                drawGlow(ctx, '#38bdf8', cx, cy, r * 1.5, 0.72);
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(rot);
                ctx.globalAlpha = 0.32;
                ctx.fillStyle = '#4f46e5';
                ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha = 1;
                ctx.fillStyle = '#ffffff';
                ctx.beginPath(); ctx.arc(0, 0, Math.max(1.8, r * 0.22), 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            }
            break;
        }
        case 'ENEMY_WAVE': {
            const rx = Math.max(4, b.width * 0.5);
            const ry = Math.max(5, b.height * 0.5);
            const pulse = 0.85 + Math.sin(gameTime * 0.35 + (b.wavePhase ?? 0)) * 0.15;
            drawGlow(ctx, '#2dd4bf', cx, cy, Math.max(rx, ry) * 2.4 * pulse, 0.65);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            // 2 ghost echoes emphasizing sinusoidal undulation
            for (let g = 2; g >= 1; g--) {
                ctx.globalAlpha = g === 1 ? 0.35 : 0.15;
                ctx.fillStyle = '#2dd4bf';
                ctx.beginPath();
                ctx.ellipse(cx - b.vx * g * 1.6, cy - b.velocity * g * 1.6, rx * (1 - g * 0.12), ry * (1 - g * 0.12), 0, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
            ctx.translate(cx, cy);
            ctx.fillStyle = '#14b8a6';
            ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#99f6e4';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(0, 0, Math.max(2, rx * 0.42), 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            break;
        }
        case 'ENEMY_BOOMERANG': {
            const drawSize = Math.max(14, Math.max(b.width, b.height) * 1.35);
            const rot = b.rotation ?? gameTime * 0.28;
            const img = HD_BULLETS.ENEMY_BOOMERANG;
            drawGlow(ctx, '#f59e0b', cx, cy, drawSize * 0.85, 0.45);
            if (isImageReady(img)) {
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(rot);
                ctx.globalCompositeOperation = 'lighter';
                const half = drawSize / 2;
                ctx.drawImage(img, -half, -half, drawSize, drawSize);
                ctx.restore();
            } else {
                const r = Math.max(6, Math.max(b.width, b.height) * 0.52);
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(rot);
                ctx.strokeStyle = '#fbbf24';
                ctx.lineWidth = Math.max(2.6, r * 0.32);
                ctx.lineCap = 'round';
                ctx.beginPath(); ctx.arc(0, 0, r * 0.72, -Math.PI * 0.68, Math.PI * 0.68); ctx.stroke();
                ctx.restore();
            }
            break;
        }
        case 'ENEMY_PLASMA_RING': {
            const img = HD_BULLETS.ENEMY_PLASMA_RING;
            const pulse = 1 + Math.sin(gameTime * 0.35) * 0.08;
            if (isImageReady(img)) {
                const w = Math.max(14, b.width * 1.25 * pulse);
                const h = Math.max(8, b.height * 1.25 * pulse);
                drawGlow(ctx, '#fb7185', cx, cy, Math.max(w, h) * 0.75, 0.42);
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(Math.sin(gameTime * 0.05) * 0.12);
                ctx.globalCompositeOperation = 'lighter';
                ctx.drawImage(img, -w / 2, -h / 2, w, h);
                ctx.restore();
            } else {
                const rx = Math.max(7, b.width * 0.5);
                const ry = Math.max(4, b.height * 0.5);
                drawGlow(ctx, '#fb7185', cx, cy, rx * 1.9, 0.62 * pulse);
                ctx.save();
                ctx.translate(cx, cy);
                ctx.strokeStyle = '#f43f5e';
                ctx.lineWidth = 3.2;
                ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
                ctx.restore();
            }
            break;
        }
        case 'ENEMY_STASIS': {
            const img = HD_BULLETS.ENEMY_STASIS;
            const pulse = 1 + Math.sin(gameTime * 0.2) * 0.06;
            const drawSize = Math.max(14, b.width * 1.35 * pulse);
            const rot = b.rotation ?? gameTime * 0.09;
            drawGlow(ctx, '#38bdf8', cx, cy, drawSize * 0.9, 0.5);
            if (isImageReady(img)) {
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(rot);
                ctx.globalCompositeOperation = 'lighter';
                const half = drawSize / 2;
                ctx.drawImage(img, -half, -half, drawSize, drawSize);
                ctx.restore();
            } else {
                const r = Math.max(7, b.width * 0.5);
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(rot);
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 1.8;
                ctx.beginPath(); ctx.ellipse(0, 0, r * 0.55, r * 1.15, 0, 0, Math.PI * 2); ctx.stroke();
                ctx.fillStyle = '#e0f2fe';
                ctx.beginPath(); ctx.arc(0, 0, Math.max(3, r * 0.48), 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            }
            break;
        }
        case 'ENEMY_POD': {
            const podWarning = b.lifeTime !== undefined && b.lifeTime <= 20;
            const warnScale = podWarning ? 1 + (1 - Math.max(0, b.lifeTime!) / 20) * 0.28 : 1;
            const drawSize = Math.max(14, b.width * 1.25 * warnScale);
            drawGlow(ctx, podWarning ? '#e879f9' : '#a855f7', cx, cy, drawSize * (podWarning ? 1.15 : 0.8), podWarning ? 0.85 : 0.5);
            const img = HD_BULLETS.ENEMY_POD;
            if (isImageReady(img)) {
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(gameTime * 0.04);
                const scaled = getScaledSprite('BULLET_POD_HD', img, drawSize, drawSize);
                ctx.drawImage(scaled, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
                ctx.restore();
            } else {
                drawCachedSprite(ctx, cache, 'BULLET_POD', b.pos.x, b.pos.y, b.width, b.height);
            }
            if (podWarning && Math.floor(gameTime / 3) % 2 === 0) {
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(cx, cy, drawSize * 0.65, 0, Math.PI * 2); ctx.stroke();
            }
            break;
        }
        case 'ENEMY_HOMING': {
            const img = HD_BULLETS.ENEMY_HOMING;
            const angle = Math.atan2(b.velocity, b.vx) + Math.PI / 2;
            const drawSize = Math.max(14, Math.max(b.width, b.height) * 1.3);
            drawGlow(ctx, '#ec4899', cx, cy, drawSize * 0.85, 0.55);
            if (isImageReady(img)) {
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(angle);
                // Rear thruster flare in additive mode
                ctx.globalCompositeOperation = 'lighter';
                ctx.fillStyle = '#ec4899';
                ctx.beginPath();
                ctx.moveTo(-drawSize * 0.14, drawSize * 0.36);
                ctx.lineTo(drawSize * 0.14, drawSize * 0.36);
                ctx.lineTo(0, drawSize * 0.64);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(0, drawSize * 0.42, drawSize * 0.08, 0, Math.PI * 2);
                ctx.fill();
                ctx.globalCompositeOperation = 'source-over';
                const scaled = getScaledSprite('BULLET_HOMING_HD', img, drawSize, drawSize);
                ctx.drawImage(scaled, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
                ctx.restore();
            } else {
                drawCachedSprite(ctx, cache, 'BULLET_HOMING', b.pos.x, b.pos.y, b.width, b.height);
                ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.8;
                ctx.beginPath(); ctx.arc(cx, cy, b.width / 4, 0, Math.PI * 2); ctx.fill();
            }
            break;
        }
        default:
            drawGlow(ctx, b.color, cx, cy, Math.max(b.width, b.height), 0.45);
            ctx.fillStyle = b.color;
            ctx.fillRect(b.pos.x, b.pos.y, b.width, b.height);
            break;
    }
    ctx.restore();
};

const renderPlayer = (ctx: CanvasRenderingContext2D, player: Player, gameTime: number, cache: Record<string, HTMLCanvasElement>) => {
    if (!player.active) return;

    const cx = player.pos.x + player.width / 2;
    const cy = player.pos.y + player.height / 2;

    // Shield Aura — Option B Maîtrisée Rotating Hexagonal Energy Dome
    if (player.isShielding && player.shieldEnergy > 0) {
        const radius = getPlayerShieldRadius(player);
        const pulse = 1 + Math.sin(gameTime * 0.14) * 0.04;
        const r = radius * pulse;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.globalCompositeOperation = 'lighter';

        // Soft energy dome fill
        ctx.fillStyle = COLORS.shieldAura;
        ctx.globalAlpha = 0.13 + Math.sin(gameTime * 0.1) * 0.05;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i + gameTime * 0.02;
            const hx = r * Math.cos(a);
            const hy = r * Math.sin(a);
            if (i === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.fill();

        // Crisp glowing hexagonal barrier frame
        ctx.strokeStyle = COLORS.shieldAura;
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 0.85;
        ctx.stroke();

        // Counter-rotating bright inner energy arcs
        ctx.beginPath();
        ctx.strokeStyle = '#cffafe';
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.7;
        ctx.arc(0, 0, r * 0.86, -gameTime * 0.12, -gameTime * 0.12 + Math.PI * 0.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.86, -gameTime * 0.12 + Math.PI, -gameTime * 0.12 + Math.PI * 1.85);
        ctx.stroke();

        ctx.restore();
    }

    // Ship Sprite Render + Vertical 2.5D Roll (no yaw tilt), Wingtip Contrails & Differential Thrusters
    ctx.save();
    const hoverBob = Math.sin(gameTime * 0.08) * 1.1;
    ctx.translate(cx, cy + hoverBob);
    drawGlow(ctx, player.color, 0, 0, Math.max(player.width, player.height) * 0.72, 0.42);

    // Pure longitudinal roll (ship stays strictly vertical, 0° yaw rotation)
    const rollNorm = Math.max(-1, Math.min(1, player.lean / 2));
    const rollAbs = Math.abs(rollNorm);
    const rollScaleX = 1 - rollAbs * 0.28;
    ctx.scale(rollScaleX, 1);

    const thrusterColor = getShipThrusterColor(player.shipId);
    const prevOp = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';

    // Vertical wingtip contrail streaks when rolling sharply
    if (rollAbs > 0.18) {
        const contrailAlpha = Math.min(0.55, (rollAbs - 0.15) * 0.6);
        const trailLen = 14 + rollAbs * 20;
        const wingX = player.width * 0.44;
        const wingY = player.height * 0.26;
        ctx.strokeStyle = thrusterColor;
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.globalAlpha = contrailAlpha;
        ctx.beginPath();
        ctx.moveTo(-wingX, wingY);
        ctx.lineTo(-wingX, wingY + trailLen);
        ctx.moveTo(wingX, wingY);
        ctx.lineTo(wingX, wingY + trailLen);
        ctx.stroke();
    }

    // Dynamic Differential Thruster Plumes locked to ship rear nozzles
    const flicker = Math.sin(gameTime * 0.85) * 3 + Math.random() * 5;
    const thrustBoost = Math.abs(player.lean) * 2.4;
    const baseFlameLen = (player.height * 0.24) + flicker + thrustBoost;
    const nozzleOffsets = player.shipId === 'TOPHE'
        ? [-player.width * 0.14, 0, player.width * 0.14]
        : [-player.width * 0.16, player.width * 0.16];
    const nozzleY = player.height * 0.42;

    for (let i = 0; i < nozzleOffsets.length; i++) {
        const nx = nozzleOffsets[i];
        // Outer thruster pushes harder when banking for vector-thrust feel
        const diffFactor = (nx !== 0 && nx * player.lean < 0) ? 1.24 : (nx !== 0 && nx * player.lean > 0) ? 0.82 : 1.0;
        const flameLen = baseFlameLen * diffFactor;
        const jetW = player.width * 0.13;
        ctx.globalAlpha = 0.85;
        ctx.drawImage(getGlowSprite(thrusterColor), nx - jetW, nozzleY - 4, jetW * 2, flameLen + 12);
        // Tapered neon plasma jet cone
        ctx.fillStyle = thrusterColor;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.moveTo(nx - jetW * 0.45, nozzleY);
        ctx.lineTo(nx + jetW * 0.45, nozzleY);
        ctx.lineTo(nx, nozzleY + flameLen);
        ctx.closePath();
        ctx.fill();
        // Incandescent white hot inner core
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.moveTo(nx - jetW * 0.22, nozzleY);
        ctx.lineTo(nx + jetW * 0.22, nozzleY);
        ctx.lineTo(nx, nozzleY + flameLen * 0.58);
        ctx.closePath();
        ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = prevOp;

    const hdImg = HD_SHIPS[player.shipId];
    if (hdImg && hdImg.complete && hdImg.naturalWidth > 0) {
        const transparentShip = getTransparentImageCanvas(`SHIP_${player.shipId}`, hdImg, 256);
        const scaledShip = getScaledSprite(`SHIP_${player.shipId}`, transparentShip || hdImg, player.width, player.height);
        ctx.drawImage(scaledShip, -player.width / 2, -player.height / 2, player.width, player.height);
    } else {
        let spriteKey = 'PLAYER';
        if (player.lean < -1.5) spriteKey = 'PLAYER_LEFT_HARD';
        else if (player.lean < -0.5) spriteKey = 'PLAYER_LEFT';
        else if (player.lean > 1.5) spriteKey = 'PLAYER_RIGHT_HARD';
        else if (player.lean > 0.5) spriteKey = 'PLAYER_RIGHT';

        const palettePrefix = `PLAYER_${player.shipId}`;
        if (cache[`${palettePrefix}_${spriteKey.replace('PLAYER_', '')}`] || cache[`${palettePrefix}`]) {
            spriteKey = spriteKey.replace('PLAYER', palettePrefix);
        }

        drawCachedSprite(ctx, cache, spriteKey, -player.width / 2, -player.height / 2, player.width, player.height);
    }

    // Subtle specular wing highlight on the raised wing during roll for 3D depth
    if (rollAbs > 0.12) {
        const raisedSide = rollNorm > 0 ? -1 : 1; // rolling right raises left wing
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = rollAbs * 0.22;
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.ellipse(
            raisedSide * player.width * 0.18,
            0,
            player.width * 0.16,
            player.height * 0.32,
            0,
            0,
            Math.PI * 2
        );
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = prevOp;
    }

    // Bolton front pyrotechnic nozzle ignition cone while firing flamethrower
    if (player.shipId === 'BOLTON' && player.flameLevel > 0 && player.flameTimer > 0) {
        const pulse = 0.85 + Math.sin(gameTime * 1.4) * 0.2;
        const noseY = -player.height * 0.52;
        const coneH = (26 + player.flameLevel * 6) * pulse;
        const coneW = (13 + player.flameLevel * 2.5) * pulse;
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(ctx, '#f97316', 0, noseY - coneH * 0.35, coneH * 1.15, 0.72);
        ctx.fillStyle = '#fde047';
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.moveTo(-coneW * 0.55, noseY + 4);
        ctx.lineTo(coneW * 0.55, noseY + 4);
        ctx.lineTo(0, noseY - coneH);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.moveTo(-coneW * 0.28, noseY + 2);
        ctx.lineTo(coneW * 0.28, noseY + 2);
        ctx.lineTo(0, noseY - coneH * 0.62);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = prevOp;
    }

    ctx.restore();
};

const renderBossModules = (ctx: CanvasRenderingContext2D, alien: Alien, gameTime: number) => {
    const modules = alien.modules;
    if (!modules || modules.length === 0) return;

    const halfW = alien.width / 2;
    const halfH = alien.height / 2;
    const phase = alien.bossPhase ?? 1;
    const smokeSprite = getSmokeSpriteCanvas();
    let hasActiveShield = false;

    for (let i = 0; i < modules.length; i++) {
        if (!modules[i].destroyed && modules[i].kind === 'SHIELD_GEN') {
            hasActiveShield = true;
            break;
        }
    }

    // 1. Phase 2 & 3 hull energy fissures (thin 1.5-2px vector cracks, Level 2 matte-safe)
    if (phase >= 2) {
        const prevOp = ctx.globalCompositeOperation;
        ctx.globalCompositeOperation = 'lighter';
        const fissureAlpha = phase === 3
            ? 0.45 + Math.abs(Math.sin(gameTime * 0.38)) * 0.15
            : 0.32 + Math.abs(Math.sin(gameTime * 0.18)) * 0.13;
        ctx.globalAlpha = fissureAlpha;
        ctx.strokeStyle = phase === 3 ? '#ef4444' : '#f59e0b';
        ctx.lineWidth = phase === 3 ? 2 : 1.5;

        ctx.beginPath();
        // Left fracture
        ctx.moveTo(-halfW * 0.08, -halfH * 0.05);
        ctx.lineTo(-halfW * 0.32, -halfH * 0.22);
        ctx.lineTo(-halfW * 0.54, -halfH * 0.10);
        // Right fracture
        ctx.moveTo(halfW * 0.08, -halfH * 0.05);
        ctx.lineTo(halfW * 0.34, -halfH * 0.20);
        ctx.lineTo(halfW * 0.56, -halfH * 0.06);
        // Lower fractures
        ctx.moveTo(-halfW * 0.06, halfH * 0.08);
        ctx.lineTo(-halfW * 0.26, halfH * 0.36);
        ctx.moveTo(halfW * 0.06, halfH * 0.08);
        ctx.lineTo(halfW * 0.28, halfH * 0.38);
        ctx.stroke();

        // Crisp #ffffff inner core filament
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.8;
        ctx.globalAlpha = fissureAlpha * 0.7;
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = prevOp;
    }

    // 2. Active Shield Generator protective cyan arc
    if (hasActiveShield) {
        const shieldPulse = 0.38 + Math.sin(gameTime * 0.14) * 0.12;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.globalAlpha = shieldPulse;
        ctx.beginPath();
        ctx.ellipse(0, 0, halfW * 0.92, halfH * 0.88, 0, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 0, halfW * 0.92, halfH * 0.88, 0, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    // 3. Per-module visuals (charred craters, smoke, sparks, hit flash, micro HP bars, exposed core)
    for (let i = 0; i < modules.length; i++) {
        const mod = modules[i];
        const mCx = mod.offsetX + mod.width / 2 - halfW;
        const mCy = mod.offsetY + mod.height / 2 - halfH;

        if (mod.kind === 'CORE') {
            if (phase === 3) {
                const prevOp = ctx.globalCompositeOperation;
                ctx.globalCompositeOperation = 'lighter';
                const pulse = 0.5 + Math.sin(gameTime * 0.38) * 0.5;
                const coreR = Math.min(mod.width, mod.height) * (0.28 + pulse * 0.1);
                drawGlow(ctx, '#ef4444', mCx, mCy, coreR * 2.4, 0.45 + pulse * 0.15);
                ctx.fillStyle = '#ef4444';
                ctx.globalAlpha = 0.75;
                ctx.beginPath();
                ctx.arc(mCx, mCy, coreR, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.globalAlpha = 0.85 + pulse * 0.15;
                ctx.beginPath();
                ctx.arc(mCx, mCy, coreR * 0.52, 0, Math.PI * 2);
                ctx.fill();
                ctx.globalAlpha = 1;
                ctx.globalCompositeOperation = prevOp;
            }
            continue;
        }

        if (mod.destroyed) {
            // Charred dark crater (Level 2 matte)
            const rx = mod.width * 0.36;
            const ry = mod.height * 0.34;
            ctx.fillStyle = '#0f172a';
            ctx.globalAlpha = 0.88;
            ctx.beginPath();
            ctx.ellipse(mCx, mCy, rx, ry, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Rising volumetric smoke from destroyed subsystem (cached offscreen sprite)
            const smokePhase = ((gameTime * 0.045 + i * 0.37) % 1);
            const puffSize = Math.max(mod.width, mod.height) * (0.55 + smokePhase * 0.65);
            ctx.globalAlpha = (1 - smokePhase) * 0.52;
            ctx.drawImage(
                smokeSprite,
                mCx - puffSize / 2,
                mCy - smokePhase * 20 - puffSize / 2,
                puffSize,
                puffSize
            );
            ctx.globalAlpha = 1;

            // Occasional electrical spark on destroyed socket
            if ((gameTime + i * 7) % 14 < 3) {
                const prevOp = ctx.globalCompositeOperation;
                ctx.globalCompositeOperation = 'lighter';
                const sx = mCx + Math.sin(gameTime * 1.7 + i) * rx * 0.8;
                const sy = mCy + Math.cos(gameTime * 2.1 + i) * ry * 0.8;
                ctx.strokeStyle = '#f59e0b';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(mCx, mCy);
                ctx.lineTo(sx, sy);
                ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(sx, sy, 1.8, 0, Math.PI * 2);
                ctx.fill();
                ctx.globalCompositeOperation = prevOp;
            }
            continue;
        }

        // Active SHIELD_GEN node indicator
        if (mod.kind === 'SHIELD_GEN') {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.5;
            ctx.globalAlpha = 0.55 + Math.sin(gameTime * 0.2 + i) * 0.2;
            ctx.beginPath();
            ctx.arc(mCx, mCy, Math.min(mod.width, mod.height) * 0.35, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
        }

        // Module hit flash
        if ((mod.hitFlashTimer || 0) > 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
            ctx.fillRect(mCx - mod.width / 2, mCy - mod.height / 2, mod.width, mod.height);
        }

        // Micro HP bar on damaged peripheral module
        if (mod.maxHp > 0 && mod.hp < mod.maxHp) {
            const barW = Math.max(16, mod.width * 0.8);
            const barH = 3;
            const bx = mCx - barW / 2;
            const by = mCy - mod.height / 2 - 5;
            const ratio = Math.max(0, Math.min(1, mod.hp / mod.maxHp));
            ctx.fillStyle = 'rgba(9, 6, 23, 0.85)';
            ctx.fillRect(bx, by, barW, barH);
            ctx.fillStyle = mod.kind === 'SHIELD_GEN'
                ? '#38bdf8'
                : ratio > 0.5 ? '#f59e0b' : '#ef4444';
            ctx.fillRect(bx, by, barW * ratio, barH);
        }
    }
};

const renderAlien = (ctx: CanvasRenderingContext2D, alien: Alien, gameTime: number, player: Player, cache: Record<string, HTMLCanvasElement>) => {
    if (!alien.active || alien.pathState?.phase === 'DELAY') return;
    
    ctx.save();
    
    // Sniper Aim Laser Sight (suppressed during off-screen EXIT retreat)
    if (alien.type === AlienType.SNIPER && alien.aimAngle !== undefined && alien.pathState?.phase !== 'EXIT') {
        const startX = alien.pos.x + alien.width / 2;
        const startY = alien.pos.y + alien.height;
        const endX = startX + Math.cos(alien.aimAngle) * 1000;
        const endY = startY + Math.sin(alien.aimAngle) * 1000;

        if (alien.sniperPhase === 'AIMING') {
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(endX, endY);
            ctx.strokeStyle = '#f43f5e';
            ctx.lineWidth = 1.5;
            ctx.globalAlpha = 0.4 + Math.sin(gameTime * 0.2) * 0.15;
            ctx.stroke();
            ctx.globalAlpha = 1;
        } else if (alien.sniperPhase === 'LOCKED') {
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(endX, endY);
            ctx.strokeStyle = '#ff0044';
            ctx.lineWidth = 4;
            ctx.globalAlpha = 0.35;
            ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.globalAlpha = Math.floor(gameTime / 3) % 2 === 0 ? 0.9 : 0.4;
            ctx.stroke();
            ctx.globalAlpha = 1;
        }
    }

    // Beam Corvette Vertical Telegraph Guide Line during CHARGE
    if (alien.type === AlienType.BEAM_CORVETTE && alien.ufoState === 'CHARGE') {
        const startX = alien.pos.x + alien.width / 2;
        const startY = alien.pos.y + alien.height;
        const flash = Math.floor(gameTime / 4) % 2 === 0;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(startX, CANVAS_HEIGHT);
        ctx.strokeStyle = flash ? '#ffffff' : '#ef4444';
        ctx.lineWidth = flash ? 2.5 : 1.5;
        ctx.setLineDash([8, 6]);
        ctx.globalAlpha = 0.75;
        ctx.stroke();
        ctx.setLineDash([]);
        drawGlow(ctx, '#ef4444', startX, startY, 18 + Math.sin(gameTime * 0.4) * 4, 0.85);
        ctx.restore();
    }

    // Generic Telegraph Muzzle/Core Charge Flash (Kamikaze, Gunner, Elite, Boss, Mini-Boss, etc.)
    if ((alien.telegraphTimer || 0) > 0 && alien.type !== AlienType.BEAM_CORVETTE && alien.type !== AlienType.UFO) {
        const tColor = alien.telegraphColor || '#ef4444';
        const tPulse = 0.55 + Math.abs(Math.sin(gameTime * 0.55)) * 0.4;
        const tY = alien.type === AlienType.KAMIKAZE ? alien.pos.y + alien.height / 2 : alien.pos.y + alien.height - 2;
        drawGlow(ctx, tColor, alien.pos.x + alien.width / 2, tY, Math.max(14, alien.width * 0.42), tPulse);
    }

    const alienCx = alien.pos.x + alien.width / 2;
    const alienCy = alien.pos.y + alien.height / 2;
    const isSupreme = alien.type === AlienType.SUPREME_ARTILLERY || alien.type === AlienType.SUPREME_MOTHERSHIP;
    const baseRadius = Math.max(alien.width, alien.height);
    if (isSupreme) {
        const auraColor = alien.type === AlienType.SUPREME_MOTHERSHIP ? '#a855f7' : '#f43f5e';
        const auraPulse = 0.65 + Math.sin(gameTime * 0.12) * 0.18;
        drawGlow(ctx, auraColor, alienCx, alienCy, baseRadius * 0.88, auraPulse);
        drawGlow(ctx, '#cbd5e1', alienCx, alienCy, baseRadius * 0.62, 0.20);
    } else {
        // Subtle rim-light + color separation halo (ART_BIBLE Level 2: keeps dark hulls readable against space)
        drawGlow(ctx, alien.color, alienCx, alienCy, baseRadius * 0.72, 0.44);
        drawGlow(ctx, '#cbd5e1', alienCx, alienCy, baseRadius * 0.58, 0.18);
    }
    
    let spriteKey = alien.type.toString();
    const hpRatio = alien.hp / alien.maxHp;
    if (hpRatio <= 0.20) spriteKey += '_CRITICAL';
    else if (hpRatio <= 0.40) spriteKey += '_HEAVY';
    else if (hpRatio <= 0.60) spriteKey += '_DAMAGED';
    else if (hpRatio <= 0.80) spriteKey += '_LIGHT';

    if (alien.type === AlienType.REFLECTOR && (alien.shieldHp || 0) > 0) {
        ctx.beginPath();
        ctx.arc(alienCx, alienCy, alien.width/2 + 6, 0, Math.PI * 2);
        ctx.strokeStyle = PALETTES.REFLECTOR['3'];
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 0.7;
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
    
    if (alien.type === AlienType.UFO) {
        ctx.save();
        ctx.translate(alienCx, alien.pos.y + alien.height - 5);
        ctx.strokeStyle = PALETTES.UFO['3'] || '#0ea5e9';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.scale(1, 0.3);
        ctx.arc(0, 0, 16 + Math.sin(gameTime * 0.2) * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = PALETTES.UFO['1'] || '#22d3ee';
        ctx.arc(0, 0, 26, gameTime * 0.1, gameTime * 0.1 + Math.PI * 1.5);
        ctx.stroke();
        if (alien.ufoState === 'CHARGE') {
            drawGlow(ctx, '#ef4444', 0, 0, 22, 0.85);
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(0, 0, 9 + Math.random() * 4, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    // Boss Phase 2 (Crimson-Gold Overdrive) & Phase 3 (Critical Exposed Core) Auras
    // Capped alpha per ART_BIBLE.md (<=0.45 P2, <=0.60 P3) to preserve projectile readability
    if (alien.bossPhase === 2) {
        const phasePulse = 0.30 + Math.sin(gameTime * 0.20) * 0.14;
        drawGlow(ctx, '#f59e0b', alienCx, alienCy, Math.max(alien.width, alien.height) * 0.92, phasePulse);
        drawGlow(ctx, '#f43f5e', alienCx, alienCy, Math.max(alien.width, alien.height) * 0.72, phasePulse * 0.85);
    } else if (alien.bossPhase === 3) {
        const critPulse = 0.42 + Math.abs(Math.sin(gameTime * 0.38)) * 0.18;
        drawGlow(ctx, '#ef4444', alienCx, alienCy, Math.max(alien.width, alien.height) * 0.98, critPulse);
    }

    // Phase Transition Shockwave Ring (30 frames)
    if (alien.phaseTransitionTimer && alien.phaseTransitionTimer > 0) {
        const progress = 1 - alien.phaseTransitionTimer / 30;
        const maxR = Math.max(alien.width, alien.height) * 1.45;
        const r = 20 + progress * maxR;
        const prevOp = ctx.globalCompositeOperation;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.max(0, (1 - progress) * 0.75);
        ctx.strokeStyle = alien.bossPhase === 3 ? '#ffffff' : '#f59e0b';
        ctx.lineWidth = Math.max(1.5, 4 * (1 - progress));
        ctx.beginPath();
        ctx.arc(alienCx, alienCy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = prevOp;
    }

    // Dynamic Enemy Motion Transform (smoothed banking along velocity vector + organic jellyfish pulse)
    const enemyTilt = getSmoothedEnemyTilt(alien);
    const enemyScaleX = 1 - Math.abs(enemyTilt) * 0.20;
    const enemyScaleY = alien.type === AlienType.JELLYFISH
        ? 1 + Math.sin(gameTime * 0.14 + alien.timeOffset) * 0.06
        : 1;

    ctx.save();
    ctx.translate(alienCx, alienCy);
    if (enemyTilt !== 0) ctx.rotate(enemyTilt);
    if (enemyScaleX !== 1 || enemyScaleY !== 1) ctx.scale(enemyScaleX, enemyScaleY);

    // Subtle animated top propulsion glow for agile enemy interceptors
    if (
        alien.type === AlienType.SCOUT ||
        alien.type === AlienType.FIGHTER ||
        alien.type === AlienType.KAMIKAZE ||
        alien.type === AlienType.SNIPER ||
        alien.type === AlienType.ELITE
    ) {
        const eFlicker = 0.55 + Math.sin(gameTime * 0.45 + alien.timeOffset) * 0.25;
        const eColor = alien.type === AlienType.KAMIKAZE ? '#f97316' : '#ef4444';
        drawGlow(ctx, eColor, 0, -alien.height * 0.44, alien.width * 0.26, eFlicker * 0.65);
    }

    const hdEnemy = HD_ENEMIES[alien.type.toString()];
    if (hdEnemy && hdEnemy.complete && hdEnemy.naturalWidth > 0) {
        const typeKey = alien.type.toString();
        const maxDim = (alien.type === AlienType.BOSS || alien.type === AlienType.MINI_DREADNOUGHT || alien.type === AlienType.MOTHERSHIP || isSupreme) ? 512 : 256;
        const transparentCanvas = getTransparentImageCanvas(typeKey, hdEnemy, maxDim);
        const baseSource = transparentCanvas || hdEnemy;
        const scaledSource = getScaledSprite(typeKey, baseSource, alien.width, alien.height);
        ctx.drawImage(scaledSource, -alien.width / 2, -alien.height / 2, alien.width, alien.height);

        // Masked Hull Overlay: Hit Flash (cached silhouette = 1 drawImage) OR Progressive 3-Tier Visual Damage Tint
        const hasMultiHp = alien.maxHp > 2;
        const isCriticalDmg = hasMultiHp && hpRatio < 0.25;
        const isLightOrHeavyDmg = hasMultiHp && hpRatio < 0.70;
        const showHitFlash = (alien.hitFlashTimer || 0) > 0;

        if (showHitFlash) {
            const flashSprite = getFlashSprite(typeKey, baseSource, alien.width, alien.height);
            if (flashSprite) {
                ctx.drawImage(flashSprite, -alien.width / 2, -alien.height / 2, alien.width, alien.height);
            }
        } else if (isCriticalDmg || isLightOrHeavyDmg) {
            const flashW = Math.max(1, Math.round(alien.width));
            const flashH = Math.max(1, Math.round(alien.height));
            const flash = getHitFlashCanvas(flashW, flashH);
            if (flash) {
                flash.ctx.drawImage(scaledSource, 0, 0, flashW, flashH);
                flash.ctx.globalCompositeOperation = 'source-atop';
                if (isCriticalDmg) {
                    const critPulse = 0.22 + Math.abs(Math.sin(gameTime * 0.32 + alien.timeOffset)) * 0.36;
                    flash.ctx.fillStyle = `rgba(239, 68, 68, ${critPulse.toFixed(2)})`;
                } else {
                    const dmgIntensity = hpRatio < 0.45 ? 0.24 : 0.12;
                    flash.ctx.fillStyle = `rgba(249, 115, 22, ${dmgIntensity})`;
                }
                flash.ctx.fillRect(0, 0, flashW, flashH);
                flash.ctx.globalCompositeOperation = 'source-over';
                ctx.drawImage(flash.canvas, 0, 0, flashW, flashH, -alien.width / 2, -alien.height / 2, alien.width, alien.height);
            }
        }

        // Progressive 3-Tier Hull Damage VFX (Smoke Puffs + Electric Crackling Arcs + Sparks)
        if (hasMultiHp && hpRatio < 0.70) {
            const seed = Math.abs(Math.sin(alien.timeOffset * 13.7));
            const dmgX = (seed - 0.5) * alien.width * 0.46;
            const dmgY = ((Math.cos(alien.timeOffset * 7.3)) * 0.28) * alien.height;

            // Tier 2 & 3 (<45% HP): Rising volumetric dark smoke trail from hull breach
            if (hpRatio < 0.45) {
                const smokeSprite = getSmokeSpriteCanvas();
                const puffCount = hpRatio < 0.25 ? 2 : 1;
                for (let s = 0; s < puffCount; s++) {
                    const phase = ((gameTime * 0.05 + alien.timeOffset + s * 0.5) % 1);
                    const puffSize = (alien.width * 0.28) + phase * (alien.width * 0.34);
                    ctx.globalAlpha = (1 - phase) * (hpRatio < 0.25 ? 0.65 : 0.42);
                    ctx.drawImage(
                        smokeSprite,
                        dmgX * (s === 0 ? 1 : -0.8) - puffSize / 2,
                        dmgY - phase * (alien.height * 0.55) - puffSize / 2,
                        puffSize,
                        puffSize
                    );
                }
                ctx.globalAlpha = 1;
            }

            // Tier 1/2/3: Crackling electrical hull arcs & breach sparks
            const arcFreq = hpRatio < 0.25 ? 6 : hpRatio < 0.45 ? 11 : 18;
            if (Math.floor(gameTime + alien.timeOffset * 10) % arcFreq < 3) {
                const prevOp = ctx.globalCompositeOperation;
                ctx.globalCompositeOperation = 'lighter';
                const jx = Math.sin(gameTime * 1.9 + alien.timeOffset) * alien.width * 0.24;
                const jy = Math.cos(gameTime * 2.3 + alien.timeOffset) * alien.height * 0.22;
                ctx.strokeStyle = hpRatio < 0.25 ? '#f43f5e' : '#22d3ee';
                ctx.lineWidth = hpRatio < 0.25 ? 2.2 : 1.5;
                ctx.beginPath();
                ctx.moveTo(dmgX, dmgY);
                ctx.lineTo((dmgX + jx) * 0.5 + 4, (dmgY + jy) * 0.5 - 3);
                ctx.lineTo(jx, jy);
                ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(dmgX, dmgY, hpRatio < 0.25 ? 3 : 2, 0, Math.PI * 2);
                ctx.fill();
                ctx.globalCompositeOperation = prevOp;
            }
        }
    } else {
        drawCachedSprite(ctx, cache, spriteKey, -alien.width / 2, -alien.height / 2, alien.width, alien.height);
    }

    if (alien.modules && alien.modules.length > 0) {
        renderBossModules(ctx, alien, gameTime);
    }
    ctx.restore();

    if (
        alien.hp < alien.maxHp &&
        (alien.type === AlienType.ELITE ||
            alien.type === AlienType.GUNNER ||
            alien.type === AlienType.BEAM_CORVETTE ||
            alien.type === AlienType.MINELAYER ||
            alien.type === AlienType.ARTILLERY ||
            alien.type === AlienType.MOTHERSHIP ||
            alien.type === AlienType.MINI_DREADNOUGHT)
    ) {
        const barW = alien.width;
        const barH = 3;
        const barX = alien.pos.x;
        const barY = alien.pos.y - 6;
        const ratio = Math.max(0, Math.min(1, hpRatio));
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.fillRect(barX, barY, barW, barH);
        ctx.fillStyle = ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#eab308' : '#ef4444';
        ctx.fillRect(barX, barY, barW * ratio, barH);
    }
    ctx.restore();
};

const renderPowerUps = (ctx: CanvasRenderingContext2D, powerUps: PowerUp[], gameTime: number, cache: Record<string, HTMLCanvasElement>) => {
    for (let i = 0; i < powerUps.length; i++) {
        const p = powerUps[i];
        if (p.lifeTime < 180 && Math.floor(p.lifeTime / 8) % 2 === 0) continue;
        ctx.save();
        ctx.translate(p.pos.x + p.width / 2, p.pos.y + p.height / 2);
        const scale = 1.0 + Math.sin(gameTime * 0.12 + p.timeOffset) * 0.08;
        const wobble = Math.sin(gameTime * 0.06 + p.timeOffset) * 0.08;
        ctx.scale(scale, scale);
        ctx.rotate(wobble);

        let spriteKey = 'POWERUP_BEAM';
        if (p.type === PowerUpType.SPREAD_GUN) spriteKey = 'POWERUP_SPREAD';
        else if (p.type === PowerUpType.SHIELD_REFILL) spriteKey = 'POWERUP_SHIELD';
        else if (p.type === PowerUpType.MISSILE_PACK) spriteKey = 'POWERUP_MISSILE';
        else if (p.type === PowerUpType.FLAME_THROWER) spriteKey = 'POWERUP_FLAME';
        else if (p.type === PowerUpType.SIDEWINDER) spriteKey = 'POWERUP_SIDEWINDER';
        else if (p.type === PowerUpType.REPAIR_KIT) spriteKey = 'POWERUP_REPAIR';

        const drawSize = Math.round(Math.max(48, p.width * 1.3));
        const halfDraw = drawSize / 2;
        const glowPulse = 1 + Math.sin(gameTime * 0.16) * 0.12;
        drawGlow(ctx, p.color || '#38bdf8', 0, 0, drawSize * 0.85 * glowPulse, 0.55);

        const hdImg = HD_POWERUPS[spriteKey];
        if (isImageReady(hdImg)) {
            const scaled = getScaledSprite(spriteKey, hdImg, drawSize, drawSize);
            ctx.drawImage(scaled, -halfDraw, -halfDraw, drawSize, drawSize);
        } else {
            drawCachedSprite(ctx, cache, spriteKey, -halfDraw, -halfDraw, drawSize, drawSize);
        }
        ctx.restore();
    }
};

const renderParticles = (ctx: CanvasRenderingContext2D, particles: Particle[]) => {
    const smokeSprite = getSmokeSpriteCanvas();
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.fillStyle = p.color;

        if (p.type === 'FLASH') {
            const progress = Math.max(0, Math.min(1, 1 - p.life));
            const drewHd = drawExplosionFrame(
                ctx,
                p.pos.x,
                p.pos.y,
                Math.max(24, p.size * 3.2),
                progress,
                Math.max(0, Math.min(1, p.life * 1.15))
            );
            if (!drewHd) {
                const radius = p.size * p.life * 1.6;
                drawGlow(ctx, '#facc15', p.pos.x, p.pos.y, radius * 1.8, p.life * 0.9);
            }
            // Crisp shockwave ring on impact/explosion flash
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = Math.max(1, 2.5 * p.life);
            ctx.beginPath();
            ctx.arc(p.pos.x, p.pos.y, p.size * (1.8 - p.life * 0.7), 0, Math.PI * 2);
            ctx.stroke();
            if (!drewHd) {
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(p.pos.x, p.pos.y, p.size * p.life * 1.1, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        } else if (p.type === 'SMOKE') {
            const s = (p.size + (1 - p.life) * 16) * 1.4;
            ctx.globalAlpha = Math.max(0, p.life * 0.55);
            ctx.drawImage(smokeSprite, p.pos.x - s / 2, p.pos.y - s / 2, s, s);
        } else if (p.type === 'SPARK') {
            // Velocity-stretched glowing spark streak (replaces blocky squares)
            const prevOp = ctx.globalCompositeOperation;
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = p.color;
            ctx.lineWidth = Math.max(1.5, p.size * 0.65);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(p.pos.x, p.pos.y);
            ctx.lineTo(p.pos.x - p.velocity.x * 2.6, p.pos.y - p.velocity.y * 2.6);
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(p.pos.x, p.pos.y, Math.max(1, p.size * 0.35), 0, Math.PI * 2);
            ctx.fill();
            ctx.globalCompositeOperation = prevOp;
        } else if (p.type === 'TEXT' && p.text) {
            ctx.font = 'bold 13px monospace';
            ctx.textAlign = 'center';
            ctx.strokeStyle = 'rgba(5, 2, 15, 0.85)';
            ctx.lineWidth = 3;
            ctx.strokeText(p.text, p.pos.x, p.pos.y);
            ctx.fillStyle = p.color;
            ctx.fillText(p.text, p.pos.x, p.pos.y);
        } else {
            // Glowing energy debris particle
            const prevOp = ctx.globalCompositeOperation;
            ctx.globalCompositeOperation = 'lighter';
            ctx.beginPath();
            ctx.arc(p.pos.x, p.pos.y, Math.max(1.2, p.size * 0.55), 0, Math.PI * 2);
            ctx.fill();
            ctx.globalCompositeOperation = prevOp;
        }
    }
    ctx.globalAlpha = 1;
};

// Smooth per-alien banking angle cache (auto-GC'd, zero per-frame allocation)
const alienTiltCache = new WeakMap<Alien, number>();

const HEAVY_STABLE_TYPES = new Set<AlienType>([
    AlienType.BOSS,
    AlienType.MINI_DREADNOUGHT,
    AlienType.MOTHERSHIP,
    AlienType.SUPREME_ARTILLERY,
    AlienType.SUPREME_MOTHERSHIP,
]);

const SEMI_HEAVY_TYPES = new Set<AlienType>([
    AlienType.ARTILLERY,
    AlienType.MINELAYER,
    AlienType.BEAM_CORVETTE,
    AlienType.REFLECTOR,
    AlienType.JELLYFISH,
]);

export const computeTargetEnemyTilt = (alien: Alien): number => {
    if (HEAVY_STABLE_TYPES.has(alien.type)) return 0;
    const vx = alien.vx || 0;
    const vy = alien.vy || 0;
    if (Math.abs(vx) < 0.05 && Math.abs(vy) < 0.05) return 0;

    // Enemy sprites face downward (+Y), so negative canvas rotation tilts the nose toward +X (right)
    if (SEMI_HEAVY_TYPES.has(alien.type) || alien.pathState?.isAnchor) {
        return Math.max(-0.06, Math.min(0.06, -vx * 0.03));
    }

    // Agile fighters/squadrons bank smoothly along their velocity vector (S-Curve, U-Turn, Loop, Scissors, Sweep)
    const maxTilt = vy < -0.5 ? 0.52 : 0.44;
    const raw = -Math.atan2(vx, Math.max(2.2, Math.abs(vy) + 1.5)) * 0.85;
    return Math.max(-maxTilt, Math.min(maxTilt, raw));
};

const getSmoothedEnemyTilt = (alien: Alien): number => {
    const target = computeTargetEnemyTilt(alien);
    const prev = alienTiltCache.get(alien);
    if (prev === undefined) {
        alienTiltCache.set(alien, target);
        return target;
    }
    const next = prev + (target - prev) * 0.16;
    const settled = Math.abs(next) < 0.002 && target === 0 ? 0 : next;
    alienTiltCache.set(alien, settled);
    return settled;
};

const TELEGRAPH_EDGE_BITS: Record<string, number> = {
    'bottom-left': 1,
    'bottom-right': 2,
    'left': 4,
    'right': 8,
    'top': 16,
};

// Reusable flat scratch buffer [edgeBit, x, y, ...] for zero-allocation telegraph deduplication
const _drawnTelegraphs: number[] = [];

const renderEntryTelegraphs = (ctx: CanvasRenderingContext2D, aliens: Alien[], gameTime: number) => {
    _drawnTelegraphs.length = 0;
    for (let i = 0; i < aliens.length; i++) {
        const alien = aliens[i];
        if (!alien.active) continue;
        const t = alien.entryTelegraph;
        if (!t || t.timer <= 0) continue;

        const bit = TELEGRAPH_EDGE_BITS[t.edge] || 0;
        const x = Math.max(28, Math.min(CANVAS_WIDTH - 28, t.x));
        const y = Math.max(28, Math.min(CANVAS_HEIGHT - 28, t.y));

        // Deduplicate stacked telegraphs on the same edge within 40px, while preserving distinct lanes (e.g. Sniper Battery)
        let duplicate = false;
        for (let j = 0; j < _drawnTelegraphs.length; j += 3) {
            if (
                _drawnTelegraphs[j] === bit &&
                Math.abs(_drawnTelegraphs[j + 1] - x) < 40 &&
                Math.abs(_drawnTelegraphs[j + 2] - y) < 40
            ) {
                duplicate = true;
                break;
            }
        }
        if (duplicate) continue;
        _drawnTelegraphs.push(bit, x, y);

        const maxT = Math.max(1, t.maxTimer);
        const progress = 1 - Math.max(0, Math.min(1, t.timer / maxT));
        const blink = 0.5 + 0.5 * Math.sin(gameTime * (0.28 + progress * 0.25));
        const alpha = 0.45 + blink * 0.5;
        const color = t.color || '#f43f5e';

        let angle = Math.PI / 2; // top -> pointing down
        if (t.edge === 'bottom-left') angle = -Math.PI / 4;
        else if (t.edge === 'bottom-right') angle = (-3 * Math.PI) / 4;
        else if (t.edge === 'left') angle = 0;
        else if (t.edge === 'right') angle = Math.PI;

        const offset = Math.sin(gameTime * 0.22) * 4;
        drawGlow(ctx, color, x, y, 24 + blink * 10, 0.35 + blink * 0.35);

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Double arcade chevron pointing into the arena
        for (let c = 0; c < 2; c++) {
            const cx = offset - 6 + c * 9;
            ctx.beginPath();
            ctx.moveTo(cx - 6, -8);
            ctx.lineTo(cx + 4, 0);
            ctx.lineTo(cx - 6, 8);
            ctx.stroke();
        }
        // Crisp white inner highlight on front chevron
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(offset - 3, -6);
        ctx.lineTo(offset + 7, 0);
        ctx.lineTo(offset - 3, 6);
        ctx.stroke();
        ctx.restore();

        if (t.label) {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.font = 'bold 11px monospace';
            ctx.textAlign = t.edge === 'bottom-left' || t.edge === 'left' ? 'left' : t.edge === 'bottom-right' || t.edge === 'right' ? 'right' : 'center';
            const lx = t.edge === 'bottom-left' || t.edge === 'left' ? x + 20 : t.edge === 'bottom-right' || t.edge === 'right' ? x - 20 : x;
            const ly = t.edge === 'top' ? y + 26 : y - 16;
            ctx.strokeStyle = 'rgba(5, 2, 15, 0.9)';
            ctx.lineWidth = 3;
            ctx.strokeText(t.label, lx, ly);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(t.label, lx, ly);
            ctx.restore();
        }
    }
};

const renderOverlays = (ctx: CanvasRenderingContext2D) => {
    ctx.drawImage(getOverlayCanvas(), 0, 0);
};

// --- MAIN RENDERER ---

export const drawGame = (
    ctx: CanvasRenderingContext2D,
    gameState: {
        player: Player;
        aliens: Alien[];
        bullets: Bullet[];
        powerUps: PowerUp[];
        particles: Particle[];
        blastZones: BlastZone[];
        stars: Star[];
        nebulas: Nebula[];
        ufo: Alien | null; 
        bossActive: boolean;
        gameTime: number;
        level: number;
        state: GameState;
        shakeIntensity?: number;
    },
    cache: Record<string, HTMLCanvasElement>
) => {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const shake = gameState.shakeIntensity || 0;
    ctx.save();
    if (shake > 0.2) {
        const dx = (Math.random() * 2 - 1) * shake;
        const dy = (Math.random() * 2 - 1) * shake;
        ctx.translate(dx, dy);
    }

    renderBackground(ctx, gameState.stars, gameState.nebulas, gameState.gameTime, gameState.level);
    renderBlastZones(ctx, gameState.blastZones, gameState.gameTime);
    
    if (gameState.player.active) {
        const bullets = gameState.bullets;
        for (let i = 0; i < bullets.length; i++) {
            renderBullet(ctx, bullets[i], gameState.gameTime, gameState.player, cache);
        }
        renderPlayer(ctx, gameState.player, gameState.gameTime, cache);
    }
    
    const aliens = gameState.aliens;
    for (let i = 0; i < aliens.length; i++) {
        renderAlien(ctx, aliens[i], gameState.gameTime, gameState.player, cache);
    }
    renderPowerUps(ctx, gameState.powerUps, gameState.gameTime, cache);
    renderParticles(ctx, gameState.particles);
    renderEntryTelegraphs(ctx, aliens, gameState.gameTime);
    ctx.restore();

    renderOverlays(ctx);
};
