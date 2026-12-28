
import { BulletUpdateContext } from './types';
import { COLORS } from '../../constants';
import { nextEntityId } from '../../utils/id';

export const updateEnemyBullet = (ctx: BulletUpdateContext) => {
    const { bullet, player } = ctx;

    if (bullet.hitCooldown && bullet.hitCooldown > 0) {
        bullet.hitCooldown--;
    }

    if (bullet.variant === 'ENEMY_HOMING') {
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
