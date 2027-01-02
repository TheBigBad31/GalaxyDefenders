
import { BulletUpdateContext } from './types';
import { COLORS } from '../../constants';
import { nextEntityId } from '../../utils/id';

export const updateEnemyBullet = (ctx: BulletUpdateContext) => {
    const { bullet, player } = ctx;

    bullet.age = (bullet.age ?? 0) + 1;

    if (bullet.hitCooldown && bullet.hitCooldown > 0) {
        bullet.hitCooldown--;
    }

    if (bullet.variant === 'ENEMY_GALAXY') {
        bullet.pos.x += bullet.vx;
        bullet.pos.y += bullet.velocity;
        bullet.rotation = (bullet.rotation ?? 0) + 0.11;

        if (bullet.baseWidth === undefined) bullet.baseWidth = bullet.width;
        if (bullet.baseHeight === undefined) bullet.baseHeight = bullet.height;
        const growthRate = bullet.growthRate ?? 0.014;
        const maxScale = bullet.maxScale ?? 2.8;
        const scale = Math.min(maxScale, 1 + bullet.age * growthRate);

        const cx = bullet.pos.x + bullet.width * 0.5;
        const cy = bullet.pos.y + bullet.height * 0.5;
        bullet.width = bullet.baseWidth * scale;
        bullet.height = bullet.baseHeight * scale;
        bullet.pos.x = cx - bullet.width * 0.5;
        bullet.pos.y = cy - bullet.height * 0.5;
    } else if (bullet.variant === 'ENEMY_WAVE') {
        const amp = bullet.waveAmp ?? 22;
        const freq = bullet.waveFreq ?? 0.12;
        const phase = bullet.wavePhase ?? 0;
        const speed = Math.hypot(bullet.vx, bullet.velocity) || 1;
        const nx = -bullet.velocity / speed;
        const ny = bullet.vx / speed;
        const latStep = amp * freq * Math.cos(bullet.age * freq + phase);
        bullet.pos.x += bullet.vx + nx * latStep;
        bullet.pos.y += bullet.velocity + ny * latStep;
    } else if (bullet.variant === 'ENEMY_BOOMERANG') {
        bullet.vx += bullet.curveAccelX ?? 0;
        bullet.velocity += bullet.curveAccelY ?? 0.018;
        bullet.pos.x += bullet.vx;
        bullet.pos.y += bullet.velocity;
        bullet.rotation = (bullet.rotation ?? 0) + 0.24;
    } else if (bullet.variant === 'ENEMY_PLASMA_RING') {
        bullet.pos.x += bullet.vx;
        bullet.pos.y += bullet.velocity;
        if (bullet.baseWidth === undefined) bullet.baseWidth = bullet.width;
        if (bullet.baseHeight === undefined) bullet.baseHeight = bullet.height;
        const growthRate = bullet.growthRate ?? 0.008;
        const maxScale = bullet.maxScale ?? 1.9;
        const scaleX = Math.min(maxScale, 1 + bullet.age * growthRate);
        const scaleY = Math.min(1 + (maxScale - 1) * 0.45, 1 + bullet.age * growthRate * 0.45);
        const cx = bullet.pos.x + bullet.width * 0.5;
        const cy = bullet.pos.y + bullet.height * 0.5;
        bullet.width = bullet.baseWidth * scaleX;
        bullet.height = bullet.baseHeight * scaleY;
        bullet.pos.x = cx - bullet.width * 0.5;
        bullet.pos.y = cy - bullet.height * 0.5;
    } else if (bullet.variant === 'ENEMY_STASIS') {
        bullet.pos.x += bullet.vx;
        bullet.pos.y += bullet.velocity;
        bullet.rotation = (bullet.rotation ?? 0) + 0.14;
        if (bullet.lifeTime !== undefined) {
            bullet.lifeTime--;
            if (bullet.lifeTime <= 0) {
                bullet.active = false;
                const cx = bullet.pos.x + bullet.width * 0.5;
                const cy = bullet.pos.y + bullet.height * 0.5;
                ctx.blastZones?.push({
                    id: nextEntityId(),
                    x: cx,
                    y: cy,
                    radius: 95,
                    maxRadius: 95,
                    life: 1.0,
                    decay: 1 / 270, // ~4.5s at 60fps
                    color: '#38bdf8',
                    damage: 0,
                    damageTimer: 0,
                    damageInterval: 999,
                    ticksRemaining: 0,
                    kind: 'STASIS',
                    slowFactor: 0.38
                });
                ctx.playSound('SHIELD');
                for (let i = 0; i < 10; i++) {
                    const angle = (Math.PI * 2 * i) / 10;
                    ctx.particles.push({
                        id: nextEntityId(),
                        pos: { x: cx, y: cy },
                        velocity: { x: Math.cos(angle) * 2.2, y: Math.sin(angle) * 2.2 },
                        life: 0.85,
                        color: i % 2 === 0 ? '#38bdf8' : '#a78bfa',
                        size: 3.5,
                        type: 'SPARK',
                        decay: 0.04
                    });
                }
            }
        }
    } else if (bullet.variant === 'ENEMY_HOMING') {
        if (bullet.lifeTime !== undefined) {
            bullet.lifeTime--;
            if (bullet.lifeTime <= 0) {
                bullet.active = false;
                return;
            }
        }

        const targetX = player.pos.x + player.width / 2;
        const targetY = player.pos.y + player.height / 2;
        const bulletX = bullet.pos.x + bullet.width / 2;
        const bulletY = bullet.pos.y + bullet.height / 2;

        const angleToPlayer = Math.atan2(targetY - bulletY, targetX - bulletX);
        const currentAngle = Math.atan2(bullet.velocity, bullet.vx);

        let diff = angleToPlayer - currentAngle;
        while (diff <= -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;

        const newAngle = currentAngle + diff * 0.05;
        const speed = Math.hypot(bullet.vx, bullet.velocity);
        bullet.vx = Math.cos(newAngle) * speed;
        bullet.velocity = Math.sin(newAngle) * speed;

        bullet.pos.x += bullet.vx;
        bullet.pos.y += bullet.velocity;
    } else if (bullet.variant === 'ENEMY_POD') {
        bullet.pos.y += bullet.velocity;
        bullet.pos.x += bullet.vx;
        if (bullet.lifeTime !== undefined) {
            bullet.lifeTime--;
            if (bullet.lifeTime <= 0) {
                bullet.active = false;
                const cx = bullet.pos.x + bullet.width / 2;
                const cy = bullet.pos.y + bullet.height / 2;
                const speed = 2.8;
                // 6 fragments ENEMY_FAST (2.8 px/f)
                for (let i = 0; i < 6; i++) {
                    const angle = (Math.PI * 2 * i) / 6;
                    ctx.bullets?.push({
                        id: nextEntityId(),
                        pos: { x: cx - 3, y: cy - 3 },
                        width: 6,
                        height: 6,
                        color: COLORS.enemyBulletFast,
                        active: true,
                        vx: Math.cos(angle) * speed,
                        velocity: Math.sin(angle) * speed,
                        isEnemy: true,
                        bulletType: 'FAST',
                        variant: 'ENEMY_FAST',
                        damage: 12
                    });
                }
            }
        }
    } else if (bullet.variant === 'ENEMY_DESTRUCTIBLE' && bullet.isMine) {
        bullet.pos.y += bullet.velocity;
        bullet.pos.x += bullet.vx;
        if (bullet.lifeTime !== undefined) {
            bullet.lifeTime--;
            if (bullet.lifeTime <= 0) {
                bullet.active = false;
                const cx = bullet.pos.x + bullet.width / 2;
                const cy = bullet.pos.y + bullet.height / 2;
                const speed = 2.8;
                // Mine detonates into 4 fragments if not destroyed in time
                for (let i = 0; i < 4; i++) {
                    const angle = Math.PI / 4 + (Math.PI / 2) * i;
                    ctx.bullets?.push({
                        id: nextEntityId(),
                        pos: { x: cx - 3, y: cy - 3 },
                        width: 6,
                        height: 6,
                        color: COLORS.enemyBulletFast,
                        active: true,
                        vx: Math.cos(angle) * speed,
                        velocity: Math.sin(angle) * speed,
                        isEnemy: true,
                        bulletType: 'FAST',
                        variant: 'ENEMY_FAST',
                        damage: 12
                    });
                }
            }
        }
    } else if (bullet.variant === 'UFO_BEAM') {
        if (bullet.lifeTime !== undefined) {
            bullet.lifeTime--;
            if (bullet.lifeTime <= 0) {
                bullet.active = false;
            }
        }
    } else {
        bullet.pos.y += bullet.velocity;
        bullet.pos.x += bullet.vx;
    }
};
