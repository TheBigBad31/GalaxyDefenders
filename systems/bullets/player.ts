
import { BulletUpdateContext } from './types';
import { nextEntityId } from '../../utils/id';

export const updatePlayerBullet = (ctx: BulletUpdateContext) => {
    const { bullet, gameTime } = ctx;
    
    if (bullet.variant === 'PLAYER_FLAME') {
        bullet.age = (bullet.age ?? 0) + 1;
        bullet.velocity *= 0.968;
        bullet.vx *= 0.985;
        const phase = bullet.wavePhase ?? 0;
        const sway = Math.sin(bullet.age * 0.45 + phase) * 1.4;
        bullet.pos.y += bullet.velocity;
        bullet.pos.x += bullet.vx + sway;
        bullet.rotation = (bullet.rotation ?? 0) + 0.14;

        bullet.life = (bullet.life ?? 1) - 0.05;
        if (bullet.life <= 0) {
            bullet.active = false;
            return;
        }

        // Expanding fire plume cone while keeping center aligned
        if (bullet.baseWidth === undefined) bullet.baseWidth = bullet.width;
        if (bullet.baseHeight === undefined) bullet.baseHeight = bullet.height;
        const maxScale = bullet.maxScale ?? 2.6;
        const progress = Math.max(0, Math.min(1, 1 - bullet.life));
        const scale = 1 + (maxScale - 1) * Math.pow(progress, 0.72);
        const cx = bullet.pos.x + bullet.width * 0.5;
        const cy = bullet.pos.y + bullet.height * 0.5;
        bullet.width = bullet.baseWidth * scale;
        bullet.height = bullet.baseHeight * scale;
        bullet.pos.x = cx - bullet.width * 0.5;
        bullet.pos.y = cy - bullet.height * 0.5;

        // Rising incandescent ember sparks along the flame stream
        if (Math.random() < (maxScale > 3 ? 0.28 : 0.14)) {
            ctx.particles.push({
                id: nextEntityId(),
                pos: {
                    x: cx + (Math.random() - 0.5) * bullet.width * 0.65,
                    y: cy + (Math.random() - 0.5) * bullet.height * 0.4
                },
                velocity: {
                    x: bullet.vx * 0.4 + (Math.random() - 0.5) * 1.8,
                    y: bullet.velocity * 0.35 - 1.2
                },
                life: 0.55,
                color: Math.random() > 0.4 ? '#fde047' : '#f97316',
                size: Math.random() * 2.2 + 1.2,
                type: 'SPARK',
                decay: 0.055
            });
        }
    }
    else if (bullet.variant === 'PLAYER_SIDEWINDER') {
        if (bullet.homing && ctx.aliens && ctx.aliens.length > 0) {
            let nearest: typeof ctx.aliens[0] | null = null;
            let minDist = Infinity;
            const bx = bullet.pos.x + bullet.width / 2;
            const by = bullet.pos.y + bullet.height / 2;
            for (const a of ctx.aliens) {
                if (!a.active || a.pos.y > by) continue;
                const dx = (a.pos.x + a.width / 2) - bx;
                const dy = (a.pos.y + a.height / 2) - by;
                const dist = dx * dx + dy * dy;
                if (dist < minDist) {
                    minDist = dist;
                    nearest = a;
                }
            }
            if (nearest) {
                const targetX = nearest.pos.x + nearest.width / 2;
                const dx = targetX - bx;
                bullet.vx += Math.sign(dx) * 0.15;
                bullet.vx = Math.max(-4.5, Math.min(4.5, bullet.vx));
            }
        }
        bullet.pos.y += bullet.velocity; 
        bullet.pos.x += bullet.vx;
        bullet.width = 8 + Math.sin(gameTime * 0.5) * 4; 
    }
    else {
        // Beam, Spread, Satellite
        bullet.pos.y += bullet.velocity;
        bullet.pos.x += bullet.vx;
    }
};
