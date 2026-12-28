/**
 * Supersampled HD Vector-Neon Sprite Generator (Option B Maîtrisée — ART_BIBLE.md Phase 3)
 * Replaces legacy 4x4 ASCII pixel-art projectiles, missiles, and power-up icons
 * with razor-sharp 64x64 offscreen Canvas sprites featuring incandescent #FFFFFF cores
 * and distinct geometric silhouettes for instant bullet-hell readability.
 */

const createCanvas = (w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return { canvas, ctx: canvas.getContext('2d') };
};

const drawHexagonPath = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 2;
        const x = cx + r * Math.cos(angle);
        const y = cy + r * Math.sin(angle);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
};

const createPowerUpCapsule = (
    accent: string,
    glow: string,
    drawIcon: (ctx: CanvasRenderingContext2D, cx: number, cy: number) => void
): HTMLCanvasElement => {
    const size = 64;
    const cx = size / 2;
    const cy = size / 2;
    const { canvas, ctx } = createCanvas(size, size);
    if (!ctx) return canvas;

    // Dark obsidian hexagonal capsule base
    const bodyGrad = ctx.createLinearGradient(cx - 24, cy - 26, cx + 24, cy + 26);
    bodyGrad.addColorStop(0, '#1e2230');
    bodyGrad.addColorStop(0.5, '#0f111a');
    bodyGrad.addColorStop(1, '#07080e');

    drawHexagonPath(ctx, cx, cy, 27);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Inner subtle accent wash
    const innerGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 24);
    innerGrad.addColorStop(0, glow);
    innerGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    drawHexagonPath(ctx, cx, cy, 25);
    ctx.clip();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = innerGrad;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();

    // Crisp outer dark ink edge + bright neon hex rim
    drawHexagonPath(ctx, cx, cy, 28);
    ctx.strokeStyle = '#05060a';
    ctx.lineWidth = 3;
    ctx.stroke();

    drawHexagonPath(ctx, cx, cy, 25.5);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Subtle inner metallic bevel
    drawHexagonPath(ctx, cx, cy, 21.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // High-contrast white-core emblem
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 8;
    drawIcon(ctx, cx, cy);
    ctx.restore();

    return canvas;
};

const createMissileSprite = (tier: 'SMALL' | 'MEDIUM' | 'LARGE'): HTMLCanvasElement => {
    const w = 48;
    const h = 64;
    const cx = w / 2;
    const { canvas, ctx } = createCanvas(w, h);
    if (!ctx) return canvas;

    const bodyHalfW = tier === 'SMALL' ? 5.5 : tier === 'MEDIUM' ? 7.5 : 10;
    const finSpread = tier === 'SMALL' ? 12 : tier === 'MEDIUM' ? 15.5 : 19;
    const warheadColor = tier === 'SMALL' ? '#f87171' : tier === 'MEDIUM' ? '#ef4444' : '#dc2626';

    // Stabilizer fins
    ctx.fillStyle = '#1e2430';
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - bodyHalfW, 38);
    ctx.lineTo(cx - finSpread, 53);
    ctx.lineTo(cx - finSpread, 58);
    ctx.lineTo(cx - bodyHalfW + 1, 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + bodyHalfW, 38);
    ctx.lineTo(cx + finSpread, 53);
    ctx.lineTo(cx + finSpread, 58);
    ctx.lineTo(cx + bodyHalfW - 1, 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Metallic body
    const hullGrad = ctx.createLinearGradient(cx - bodyHalfW, 0, cx + bodyHalfW, 0);
    hullGrad.addColorStop(0, '#181c26');
    hullGrad.addColorStop(0.35, '#475569');
    hullGrad.addColorStop(0.55, '#94a3b8');
    hullGrad.addColorStop(1, '#141720');

    ctx.beginPath();
    ctx.moveTo(cx, 5);
    ctx.quadraticCurveTo(cx + bodyHalfW, 14, cx + bodyHalfW, 24);
    ctx.lineTo(cx + bodyHalfW, 55);
    ctx.lineTo(cx - bodyHalfW, 55);
    ctx.lineTo(cx - bodyHalfW, 24);
    ctx.quadraticCurveTo(cx - bodyHalfW, 14, cx, 5);
    ctx.closePath();
    ctx.fillStyle = hullGrad;
    ctx.fill();
    ctx.strokeStyle = '#07090f';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Warhead nose cone
    ctx.beginPath();
    ctx.moveTo(cx, 5);
    ctx.quadraticCurveTo(cx + bodyHalfW, 14, cx + bodyHalfW, 23);
    ctx.lineTo(cx - bodyHalfW, 23);
    ctx.quadraticCurveTo(cx - bodyHalfW, 14, cx, 5);
    ctx.closePath();
    ctx.fillStyle = warheadColor;
    ctx.fill();

    // Incandescent warhead highlight / energy seam
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, 15, bodyHalfW * 0.34, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (tier !== 'SMALL') {
        // Gold-bronze band + glowing red plasma core seam
        ctx.fillStyle = '#d97706';
        ctx.fillRect(cx - bodyHalfW + 1, 24, (bodyHalfW - 1) * 2, 3);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(cx - 1.5, 29, 3, 18);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 0.7, 30, 1.4, 16);
    }

    // Clean metallic nozzle
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx - bodyHalfW * 0.65, 55, bodyHalfW * 1.3, 5);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(cx - bodyHalfW * 0.4, 58, bodyHalfW * 0.8, 2);

    return canvas;
};

const createBulletSprite = (variant: string): HTMLCanvasElement => {
    const size = 48;
    const cx = size / 2;
    const cy = size / 2;
    const { canvas, ctx } = createCanvas(size, size);
    if (!ctx) return canvas;

    const radialOrb = (outer: string, mid: string, r: number) => {
        const g = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.38, '#ffffff');
        g.addColorStop(0.65, mid);
        g.addColorStop(0.92, outer);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
    };

    switch (variant) {
        case 'BULLET_NORMAL': {
            // Emerald plasma orb with crisp white-hot core
            radialOrb('#15803d', '#4ade80', 19);
            ctx.strokeStyle = '#86efac';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, 13, 0, Math.PI * 2);
            ctx.stroke();
            break;
        }
        case 'BULLET_FAST': {
            // Sleek magenta diamond dart pointing down
            ctx.beginPath();
            ctx.moveTo(cx, 4);
            ctx.lineTo(cx + 11, cy);
            ctx.lineTo(cx, size - 4);
            ctx.lineTo(cx - 11, cy);
            ctx.closePath();
            ctx.fillStyle = '#d946ef';
            ctx.fill();
            ctx.strokeStyle = '#f5d0fe';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx, 11);
            ctx.lineTo(cx + 5, cy);
            ctx.lineTo(cx, size - 11);
            ctx.lineTo(cx - 5, cy);
            ctx.closePath();
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            break;
        }
        case 'BULLET_HEAVY': {
            // Armored amber plasma shell with bright ring + incandescent core
            radialOrb('#b45309', '#f59e0b', 21);
            ctx.strokeStyle = '#fde68a';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, cy, 15, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(cx, cy, 8, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'BULLET_SNIPER': {
            // Razor rose-crimson railgun needle
            const g = ctx.createLinearGradient(cx - 7, 0, cx + 7, 0);
            g.addColorStop(0, 'rgba(244,63,94,0)');
            g.addColorStop(0.25, '#f43f5e');
            g.addColorStop(0.5, '#ffffff');
            g.addColorStop(0.75, '#f43f5e');
            g.addColorStop(1, 'rgba(244,63,94,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(cx, 2);
            ctx.lineTo(cx + 7, cy);
            ctx.lineTo(cx, size - 2);
            ctx.lineTo(cx - 7, cy);
            ctx.closePath();
            ctx.fill();
            break;
        }
        case 'BULLET_DESTRUCTIBLE': {
            // Spiked orange destructible plasma mine (distinct 8-point silhouette)
            ctx.beginPath();
            for (let i = 0; i < 16; i++) {
                const a = (Math.PI / 8) * i;
                const r = i % 2 === 0 ? 21 : 12;
                const x = cx + r * Math.cos(a);
                const y = cy + r * Math.sin(a);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.fillStyle = '#ea580c';
            ctx.fill();
            ctx.strokeStyle = '#fdba74';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'BULLET_GALAXY': {
            // Cyan swirling vortex ring + bright white core
            radialOrb('#0369a1', '#0ea5e9', 20);
            ctx.strokeStyle = '#e0f2fe';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, cy, 14, 0.2, Math.PI * 1.15);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, 14, Math.PI + 0.2, Math.PI * 2.15);
            ctx.stroke();
            break;
        }
        case 'BULLET_POD': {
            // Violet armored hexagonal split-pod with white energy core
            drawHexagonPath(ctx, cx, cy, 18);
            ctx.fillStyle = '#7e22ce';
            ctx.fill();
            ctx.strokeStyle = '#e9d5ff';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'BULLET_HOMING': {
            // Vivid pink-magenta seeker diamond with outer lock ring
            ctx.strokeStyle = '#f472b6';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, cy, 17, 0, Math.PI * 2);
            ctx.stroke();
            radialOrb('#be185d', '#ec4899', 14);
            break;
        }
        default:
            radialOrb('#dc2626', '#ef4444', 18);
            break;
    }

    return canvas;
};

/**
 * Generates all Phase 3 HD vector-neon sprites (7 Power-Ups, 3 Missiles, 8 Enemy Projectiles)
 * to override legacy ASCII pixel-art entries in the sprite cache.
 */
export const generateHDPhase3Sprites = (): Record<string, HTMLCanvasElement> => {
    const sprites: Record<string, HTMLCanvasElement> = {};

    // --- 7 POWER-UP HEXAGONAL NEON CAPSULES ---
    sprites['POWERUP_BEAM'] = createPowerUpCapsule('#22d3ee', '#22d3ee', (ctx, cx, cy) => {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 7, cy - 13, 4, 26);
        ctx.fillRect(cx + 3, cy - 13, 4, 26);
        ctx.fillStyle = '#cffafe';
        ctx.fillRect(cx - 9, cy - 3, 18, 6);
    });

    sprites['POWERUP_SPREAD'] = createPowerUpCapsule('#facc15', '#facc15', (ctx, cx, cy) => {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, cy + 12);
        ctx.lineTo(cx, cy - 12);
        ctx.moveTo(cx, cy + 8);
        ctx.lineTo(cx - 11, cy - 9);
        ctx.moveTo(cx, cy + 8);
        ctx.lineTo(cx + 11, cy - 9);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        [ [cx, cy - 13], [cx - 12, cy - 10], [cx + 12, cy - 10] ].forEach(([x, y]) => {
            ctx.beginPath();
            ctx.arc(x, y, 2.8, 0, Math.PI * 2);
            ctx.fill();
        });
    });

    sprites['POWERUP_MISSILE'] = createPowerUpCapsule('#ef4444', '#ef4444', (ctx, cx, cy) => {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 14);
        ctx.lineTo(cx + 5, cy - 4);
        ctx.lineTo(cx + 5, cy + 8);
        ctx.lineTo(cx + 10, cy + 13);
        ctx.lineTo(cx + 4, cy + 12);
        ctx.lineTo(cx - 4, cy + 12);
        ctx.lineTo(cx - 10, cy + 13);
        ctx.lineTo(cx - 5, cy + 8);
        ctx.lineTo(cx - 5, cy - 4);
        ctx.closePath();
        ctx.fill();
    });

    sprites['POWERUP_SHIELD'] = createPowerUpCapsule('#06b6d4', '#06b6d4', (ctx, cx, cy) => {
        ctx.strokeStyle = '#ffffff';
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 13);
        ctx.lineTo(cx + 11, cy - 8);
        ctx.lineTo(cx + 9, cy + 4);
        ctx.quadraticCurveTo(cx, cy + 14, cx, cy + 14);
        ctx.quadraticCurveTo(cx, cy + 14, cx - 9, cy + 4);
        ctx.lineTo(cx - 11, cy - 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    });

    sprites['POWERUP_FLAME'] = createPowerUpCapsule('#f97316', '#f97316', (ctx, cx, cy) => {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 14);
        ctx.quadraticCurveTo(cx + 11, cy - 2, cx + 9, cy + 7);
        ctx.quadraticCurveTo(cx + 6, cy + 14, cx, cy + 13);
        ctx.quadraticCurveTo(cx - 8, cy + 14, cx - 9, cy + 6);
        ctx.quadraticCurveTo(cx - 11, cy - 2, cx - 3, cy - 8);
        ctx.quadraticCurveTo(cx - 2, cy - 11, cx, cy - 14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(cx, cy + 5, 3.8, 0, Math.PI * 2);
        ctx.fill();
    });

    sprites['POWERUP_SIDEWINDER'] = createPowerUpCapsule('#c084fc', '#c084fc', (ctx, cx, cy) => {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy + 11);
        ctx.lineTo(cx - 3, cy + 2);
        ctx.lineTo(cx - 9, cy - 2);
        ctx.lineTo(cx + 1, cy - 12);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + 10, cy + 11);
        ctx.lineTo(cx + 3, cy + 2);
        ctx.lineTo(cx + 9, cy - 2);
        ctx.lineTo(cx - 1, cy - 12);
        ctx.stroke();
    });

    sprites['POWERUP_REPAIR'] = createPowerUpCapsule('#22c55e', '#22c55e', (ctx, cx, cy) => {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 4, cy - 12, 8, 24);
        ctx.fillRect(cx - 12, cy - 4, 24, 8);
    });

    // --- 3 PLAYER MISSILES ---
    sprites['MISSILE_SMALL'] = createMissileSprite('SMALL');
    sprites['MISSILE_PROJECTILE'] = sprites['MISSILE_SMALL'];
    sprites['MISSILE_MEDIUM'] = createMissileSprite('MEDIUM');
    sprites['MISSILE_LARGE'] = createMissileSprite('LARGE');

    // --- 8 ENEMY PROJECTILES ---
    const bulletKeys = [
        'BULLET_NORMAL',
        'BULLET_FAST',
        'BULLET_HEAVY',
        'BULLET_SNIPER',
        'BULLET_DESTRUCTIBLE',
        'BULLET_GALAXY',
        'BULLET_POD',
        'BULLET_HOMING',
    ];
    bulletKeys.forEach(key => {
        sprites[key] = createBulletSprite(key);
    });

    return sprites;
};
