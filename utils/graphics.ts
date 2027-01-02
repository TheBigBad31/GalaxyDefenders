import { PALETTES } from '../constants/palettes';
import { SPRITES } from '../constants/sprites';
import { generateHDPhase3Sprites } from './hdVectorSprites';

// HD Ship & Enemy Images Cache
export const HD_SHIPS: Record<string, HTMLImageElement> = {};
export const HD_ENEMIES: Record<string, HTMLImageElement> = {};
export const HD_POWERUPS: Record<string, HTMLImageElement> = {};
export const HD_BULLETS: Record<string, HTMLImageElement> = {};
export const TRANSPARENT_CACHE: Record<string, HTMLCanvasElement> = {};
export const SCALED_SPRITE_CACHE: Record<string, HTMLCanvasElement> = {};
export const FLASH_SPRITE_CACHE: Record<string, HTMLCanvasElement> = {};
const GLOW_SPRITE_CACHE: Record<string, HTMLCanvasElement> = {};

/** Pre-warm glow sprites for common colors to avoid runtime gradient creation spikes. */
export const prewarmGlowSprites = (colors: string[]): void => {
    for (let i = 0; i < colors.length; i++) {
        getGlowSprite(colors[i]);
    }
};

/** Pre-scale a sprite image/canvas to exact render dimensions (HiDPI-aware, capped at source size) and cache it. */
export const getScaledSprite = (
    key: string,
    source: HTMLCanvasElement | HTMLImageElement,
    targetW: number,
    targetH: number
): HTMLCanvasElement | HTMLImageElement => {
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const srcW = source instanceof HTMLImageElement ? (source.naturalWidth || targetW * dpr) : source.width;
    const srcH = source instanceof HTMLImageElement ? (source.naturalHeight || targetH * dpr) : source.height;
    const w = Math.max(1, Math.min(srcW, Math.round(targetW * dpr)));
    const h = Math.max(1, Math.min(srcH, Math.round(targetH * dpr)));
    const cacheKey = `${key}_${w}x${h}`;
    if (SCALED_SPRITE_CACHE[cacheKey]) return SCALED_SPRITE_CACHE[cacheKey];
    if (typeof document === 'undefined') return source;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return source;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, w, h);
    SCALED_SPRITE_CACHE[cacheKey] = canvas;
    return canvas;
};

/** Pre-generate and cache a white hit-flash silhouette for a sprite (single drawImage on impact). */
export const getFlashSprite = (
    key: string,
    source: HTMLCanvasElement | HTMLImageElement,
    targetW: number,
    targetH: number
): HTMLCanvasElement | null => {
    const w = Math.max(1, Math.round(targetW));
    const h = Math.max(1, Math.round(targetH));
    const cacheKey = `${key}_FLASH_${w}x${h}`;
    if (FLASH_SPRITE_CACHE[cacheKey]) return FLASH_SPRITE_CACHE[cacheKey];
    if (typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, w, h);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    FLASH_SPRITE_CACHE[cacheKey] = canvas;
    return canvas;
};

/** Convert a hex (#rrggbb or #rgb) or rgb() color string to rgba(r, g, b, alpha). */
export const colorToRgba = (color: string, alpha: number): string => {
    if (color.startsWith('#')) {
        let hex = color.slice(1);
        if (hex.length === 3) {
            hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
        }
        const num = parseInt(hex, 16);
        const r = (num >> 16) & 255;
        const g = (num >> 8) & 255;
        const b = num & 255;
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    if (color.startsWith('rgb(')) {
        return color.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
    }
    return color;
};

/** Pre-rendered radial glow sprite cached by color to avoid runtime shadowBlur / createRadialGradient. */
export const getGlowSprite = (color: string): HTMLCanvasElement => {
    if (GLOW_SPRITE_CACHE[color]) return GLOW_SPRITE_CACHE[color];
    const size = 64;
    const half = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
        grad.addColorStop(0, colorToRgba(color, 0.9));
        grad.addColorStop(0.35, colorToRgba(color, 0.45));
        grad.addColorStop(0.7, colorToRgba(color, 0.12));
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
    }
    GLOW_SPRITE_CACHE[color] = canvas;
    return canvas;
};

const isNearWhite = (r: number, g: number, b: number, threshold = 215): boolean =>
    r > threshold && g > threshold && b > threshold;

// Transparent Background Filter Cache (BFS flood-fill from edges + alpha feathering, preserves internal white)
export const getTransparentImageCanvas = (
    key: string,
    img: HTMLImageElement,
    maxDim = 256
): HTMLCanvasElement | null => {
    if (TRANSPARENT_CACHE[key]) return TRANSPARENT_CACHE[key];
    if (!img.complete || img.naturalWidth === 0) return null;

    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, w, h);

    // Fast path: sample only the 4 corner pixels to avoid full getImageData on native 32-bit RGBA PNGs
    const hasNativeAlpha =
        ctx.getImageData(0, 0, 1, 1).data[3] === 0 &&
        ctx.getImageData(w - 1, 0, 1, 1).data[3] === 0 &&
        ctx.getImageData(0, h - 1, 1, 1).data[3] === 0 &&
        ctx.getImageData(w - 1, h - 1, 1, 1).data[3] === 0;
    if (hasNativeAlpha) {
        TRANSPARENT_CACHE[key] = canvas;
        return canvas;
    }

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    const total = w * h;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const tryEnqueue = (idx: number) => {
        if (visited[idx]) return;
        const p = idx * 4;
        if (data[p + 3] === 0 || isNearWhite(data[p], data[p + 1], data[p + 2])) {
            visited[idx] = 1;
            queue[tail++] = idx;
        }
    };

    // Seed BFS from all 4 borders
    for (let x = 0; x < w; x++) {
        tryEnqueue(x);
        tryEnqueue((h - 1) * w + x);
    }
    for (let y = 1; y < h - 1; y++) {
        tryEnqueue(y * w);
        tryEnqueue(y * w + (w - 1));
    }

    while (head < tail) {
        const idx = queue[head++];
        data[idx * 4 + 3] = 0;

        const x = idx % w;
        const y = (idx - x) / w;
        if (x > 0) tryEnqueue(idx - 1);
        if (x < w - 1) tryEnqueue(idx + 1);
        if (y > 0) tryEnqueue(idx - w);
        if (y < h - 1) tryEnqueue(idx + w);
    }

    // Soften 1px anti-aliased fringe adjacent to flood-filled background
    for (let i = 0; i < tail; i++) {
        const idx = queue[i];
        const x = idx % w;
        const y = (idx - x) / w;
        const neighbors = [
            x > 0 ? idx - 1 : -1,
            x < w - 1 ? idx + 1 : -1,
            y > 0 ? idx - w : -1,
            y < h - 1 ? idx + w : -1,
        ];
        for (let n = 0; n < 4; n++) {
            const nIdx = neighbors[n];
            if (nIdx >= 0 && !visited[nIdx]) {
                const p = nIdx * 4;
                const lum = (data[p] + data[p + 1] + data[p + 2]) / 3;
                if (lum > 180) {
                    data[p + 3] = Math.round(data[p + 3] * Math.max(0, (235 - lum) / 55));
                }
            }
        }
    }

    ctx.putImageData(imgData, 0, 0);
    TRANSPARENT_CACHE[key] = canvas;
    return canvas;
};

const shipPaths: Record<string, string> = {
    'MATTEWS': '/assets/ships/ship_mattews.png',
    'TOPHE': '/assets/ships/ship_tophe.png',
    'BOLTON': '/assets/ships/ship_bolton.png',
    'JEFF': '/assets/ships/ship_jeff.png',
    'MICKA': '/assets/ships/ship_micka.png',
    'BALI': '/assets/ships/ship_bali.png',
};

const enemyPaths: Record<string, string> = {
    'SCOUT': '/assets/enemies/enemy_scout.png',
    'FIGHTER': '/assets/enemies/enemy_fighter.png',
    'ASSAULT': '/assets/enemies/enemy_assault.png',
    'REFLECTOR': '/assets/enemies/enemy_reflector.png',
    'GUNNER': '/assets/enemies/enemy_gunner.png',
    'SNIPER': '/assets/enemies/enemy_sniper.png',
    'ARTILLERY': '/assets/enemies/enemy_artillery.png',
    'UFO': '/assets/enemies/enemy_ufo.png',
    'ELITE': '/assets/enemies/enemy_elite.png',
    'KAMIKAZE': '/assets/enemies/enemy_kamikaze.png',
    'JELLYFISH': '/assets/enemies/enemy_jellyfish.png',
    'BOSS': '/assets/enemies/enemy_boss.png',
    'MOTHERSHIP': '/assets/enemies/enemy_mothership.png',
    'MINI_DREADNOUGHT': '/assets/enemies/enemy_mini_dreadnought.png',
    'INTERCEPTOR': '/assets/enemies/enemy_interceptor.png',
    'BEAM_CORVETTE': '/assets/enemies/enemy_beam_corvette.png',
    'MINELAYER': '/assets/enemies/enemy_minelayer.png',
    'SUPREME_ARTILLERY': '/assets/enemies/enemy_supreme_artillery.png',
    'SUPREME_MOTHERSHIP': '/assets/enemies/enemy_supreme_mothership.png',
};

const powerupPaths: Record<string, string> = {
    'POWERUP_BEAM': '/assets/powerups/powerup_beam.png',
    'POWERUP_SPREAD': '/assets/powerups/powerup_spread.png',
    'POWERUP_MISSILE': '/assets/powerups/powerup_missile.png',
    'POWERUP_FLAME': '/assets/powerups/powerup_flame.png',
    'POWERUP_SIDEWINDER': '/assets/powerups/powerup_sidewinder.png',
    'POWERUP_REPAIR': '/assets/powerups/powerup_repair.png',
    'POWERUP_SHIELD': '/assets/powerups/powerup_shield.png',
};

const bulletPaths: Record<string, string> = {
    'ENEMY_GALAXY': '/assets/bullets/bullet_galaxy.png',
    'ENEMY_BOOMERANG': '/assets/bullets/bullet_boomerang.png',
    'ENEMY_PLASMA_RING': '/assets/bullets/bullet_plasma_ring.png',
    'ENEMY_STASIS': '/assets/bullets/bullet_stasis.png',
    'ENEMY_POD': '/assets/bullets/bullet_pod.png',
    'ENEMY_HOMING': '/assets/bullets/bullet_homing.png',
};

const LARGE_SPRITE_KEYS = new Set(['BOSS', 'MOTHERSHIP', 'MINI_DREADNOUGHT', 'SUPREME_ARTILLERY', 'SUPREME_MOTHERSHIP']);

// Preload HD ship & enemy PNG assets and pre-process transparency on load
if (typeof window !== 'undefined') {
    Object.entries(shipPaths).forEach(([shipId, path]) => {
        const img = new Image();
        img.onload = () => getTransparentImageCanvas(`SHIP_${shipId}`, img, 256);
        img.src = path;
        HD_SHIPS[shipId] = img;
    });

    Object.entries(enemyPaths).forEach(([enemyType, path]) => {
        const img = new Image();
        const maxDim = LARGE_SPRITE_KEYS.has(enemyType) ? 512 : 256;
        img.onload = () => getTransparentImageCanvas(enemyType, img, maxDim);
        img.src = path;
        HD_ENEMIES[enemyType] = img;
    });

    // Native RGBA power-ups & additive/RGBA enemy bullets (no BFS getImageData needed)
    Object.entries(powerupPaths).forEach(([key, path]) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = path;
        HD_POWERUPS[key] = img;
    });

    Object.entries(bulletPaths).forEach(([key, path]) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = path;
        HD_BULLETS[key] = img;
    });
}

// Procedural Fallback Generator for Cyber-Military Enemy Fleet (Style Guide Compliant)
export const createHDEnemyCanvasFallback = (type: string): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    const size = type === 'BOSS' || type === 'MOTHERSHIP' ? 256 : 128;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const cx = size / 2;

    ctx.save();
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#ef4444';

    const bodyGrad = ctx.createLinearGradient(0, 0, 0, size);
    bodyGrad.addColorStop(0, '#334155');
    bodyGrad.addColorStop(0.3, '#1e293b');
    bodyGrad.addColorStop(0.8, '#0f172a');
    bodyGrad.addColorStop(1, '#020617');

    ctx.beginPath();
    ctx.moveTo(cx, size * 0.85);
    ctx.lineTo(cx + size * 0.35, size * 0.2);
    ctx.lineTo(cx - size * 0.35, size * 0.2);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(cx - 12, size * 0.5, 24, 6);

    ctx.restore();
    return canvas;
};

// Generates a Canvas element from a pixel string array
export const generateSpriteCanvas = (key: string, data: string[], paletteKey?: string): HTMLCanvasElement => {
    let palette: Record<string, string> = PALETTES.PLAYER;
    
    if (paletteKey && (PALETTES as any)[paletteKey]) {
        palette = (PALETTES as any)[paletteKey];
    } else {
        if (key.startsWith('PLAYER')) palette = PALETTES.PLAYER; 
        else if (key.startsWith('SCOUT')) palette = PALETTES.SCOUT;
        else if (key.startsWith('FIGHTER')) palette = PALETTES.FIGHTER;
        else if (key.startsWith('ASSAULT')) palette = key.includes('DAMAGED') ? PALETTES.ASSAULT_DAMAGED : PALETTES.ASSAULT;
        else if (key.startsWith('REFLECTOR')) palette = PALETTES.REFLECTOR;
        else if (key.startsWith('GUNNER')) palette = PALETTES.GUNNER;
        else if (key.startsWith('SNIPER')) palette = PALETTES.SNIPER;
        else if (key.startsWith('ARTILLERY')) palette = PALETTES.ARTILLERY;
        else if (key.startsWith('ELITE')) palette = PALETTES.ELITE;
        else if (key.startsWith('KAMIKAZE')) palette = PALETTES.KAMIKAZE;
        else if (key.startsWith('JELLYFISH')) palette = PALETTES.JELLYFISH;
        else if (key.startsWith('UFO')) palette = PALETTES.UFO; 
        else if (key.startsWith('BOSS')) palette = PALETTES.BOSS;
        else if (key.startsWith('SUPREME_ARTILLERY')) palette = PALETTES.SUPREME_ARTILLERY;
        else if (key.startsWith('SUPREME_MOTHERSHIP')) palette = PALETTES.SUPREME_MOTHERSHIP;
        else if (key.startsWith('MOTHERSHIP')) palette = PALETTES.MOTHERSHIP;
        else if (key.startsWith('POWERUP')) {
            if (key.includes('BEAM')) palette = PALETTES.POWERUP_BEAM;
            else if (key.includes('SPREAD')) palette = PALETTES.POWERUP_SPREAD;
            else if (key.includes('MISSILE')) palette = PALETTES.POWERUP_MISSILE;
            else if (key.includes('SHIELD')) palette = PALETTES.POWERUP_SHIELD;
            else if (key.includes('FLAME')) palette = PALETTES.POWERUP_FLAME;
            else if (key.includes('SIDEWINDER')) palette = PALETTES.POWERUP_SIDEWINDER;
            else if (key.includes('REPAIR')) palette = PALETTES.POWERUP_REPAIR;
        }
        else if (key.startsWith('MISSILE')) palette = PALETTES.MISSILE;
        else if (key.startsWith('BULLET')) palette = PALETTES.ENEMY_PROJECTILES;
    }

    if (!data || !Array.isArray(data) || data.length === 0 || !data[0]) {
        const errCanvas = document.createElement('canvas');
        errCanvas.width = 32; errCanvas.height = 32;
        const ctx = errCanvas.getContext('2d');
        if (ctx) {
            ctx.fillStyle = '#ff00ff';
            ctx.fillRect(0, 0, 32, 32);
        }
        return errCanvas;
    }

    const scale = 4; 
    const height = data.length;
    const width = data[0].length;
    
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    
    if (!ctx) return canvas;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const char = data[y][x];
            if (char !== '0' && char !== ' ') {
                const color = palette[char] || '#ff00ff';
                ctx.fillStyle = color;
                ctx.fillRect(x * scale, y * scale, scale, scale);

                if (char === '9' || char === '1' || char === '5' || char === 'A' || char === '3') {
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
                    ctx.fillRect(x * scale, y * scale, scale, 1);
                    ctx.fillRect(x * scale, y * scale, 1, scale);
                }
            }
        }
    }

    return canvas;
};

// Synchronously generate all sprites into a cache
export const generateAllSprites = (): Record<string, HTMLCanvasElement> => {
    const cache: Record<string, HTMLCanvasElement> = {};
    console.log(`[GRAPHICS] Generating HD sprites & preloading HD ships & enemies...`);
    
    Object.entries(SPRITES).forEach(([key, data]) => {
        cache[key] = generateSpriteCanvas(key, data);
    });

    const playerBaseKeys = ['PLAYER', 'PLAYER_LEFT', 'PLAYER_RIGHT', 'PLAYER_LEFT_HARD', 'PLAYER_RIGHT_HARD'];
    const shipPalettes = ['PLAYER_MATTEWS', 'PLAYER_TOPHE', 'PLAYER_BOLTON', 'PLAYER_JEFF', 'PLAYER_MICKA', 'PLAYER_BALI'];

    shipPalettes.forEach(paletteKey => {
        playerBaseKeys.forEach(baseKey => {
            const data = SPRITES[baseKey];
            if (data) {
                const suffix = baseKey.replace('PLAYER', ''); 
                const newKey = `${paletteKey}${suffix}`; 
                cache[newKey] = generateSpriteCanvas(baseKey, data, paletteKey);
            }
        });
    });
    
    // Override legacy ASCII power-ups, missiles, and enemy projectiles with HD Vector-Neon sprites (Phase 3)
    Object.assign(cache, generateHDPhase3Sprites());

    console.log(`[GRAPHICS] Generation complete. Cached Sprites: ${Object.keys(cache).length}`);
    return cache;
};