import { AlienEntity } from './entity';
import { nextEntityId } from '../../utils/id';
import { COMBAT_ARENA_BOUNDS, isAlienOnScreenForFire, stepAlienPath } from '../paths/runner';
import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import {
    COLORS,
    CANVAS_HEIGHT,
    getEnemyBulletSpeedMultiplier,
    getEnemyFireCooldownMultiplier
} from '../../constants';

const GUNNER_TELEGRAPH_FRAMES = 24;

export class GunnerAlien extends AlienEntity {
    constructor(props: Alien) {
        super(props);
        if (this.fireCooldown === undefined) {
            this.fireCooldown = 80 + Math.floor(Math.random() * 50);
        }
    }

    update(ctx: AlienUpdateContext): void {
        const alien: Alien = this;
        const { player, bullets, currentLevel, playSound } = ctx;

        if (this.pathState) {
            stepAlienPath(this, ctx);
            if (!this.active || this.pathState.phase === 'DELAY' || this.pathState.phase === 'DONE') return;
        } else {
            // Movement: Tracking combat patrol staying inside visible arena until destroyed
            const minX = COMBAT_ARENA_BOUNDS.minX;
            const maxX = Math.max(minX, COMBAT_ARENA_BOUNDS.maxX - alien.width);
            const maxY = Math.max(COMBAT_ARENA_BOUNDS.minY, COMBAT_ARENA_BOUNDS.maxY - alien.height);
            const targetX = player.pos.x + player.width / 2 - alien.width / 2;
            const dx = targetX - alien.pos.x;
            const maxTrackSpeed = 1.2;
            let trackVx = dx * 0.02;
            if (trackVx > maxTrackSpeed) trackVx = maxTrackSpeed;
            if (trackVx < -maxTrackSpeed) trackVx = -maxTrackSpeed;
            alien.vx = trackVx;
            alien.pos.x = Math.max(minX, Math.min(maxX, alien.pos.x + trackVx));
            if (alien.pos.y < maxY * 0.65) {
                alien.pos.y += Math.max(0.5, Math.abs(alien.vy));
            }
            alien.headingAngle = Math.PI * 0.5;
        }

        if (!isAlienOnScreenForFire(alien)) return;

        // 1. Active 3-shot burst on locked angle (spaced 10f)
        if ((alien.burstRemaining || 0) > 0) {
            alien.burstTimer = (alien.burstTimer || 0) - 1;
            if (alien.burstTimer <= 0) {
                const originX = alien.pos.x + alien.width / 2;
                const originY = alien.pos.y + alien.height;
                if (alien.lockedAngle === undefined) {
                    const pCx = player.pos.x + player.width / 2;
                    const pCy = player.pos.y + player.height / 2;
                    alien.lockedAngle = Math.atan2(pCy - originY, pCx - originX);
                }
                const angle = alien.lockedAngle;
                const isFinalRing = (alien.burstRemaining || 0) === 1;
                const speed = (isFinalRing ? 3.2 : 4.2) * getEnemyBulletSpeedMultiplier(currentLevel);
                if (isFinalRing) {
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: originX - 9, y: originY },
                        width: 18, height: 10,
                        baseWidth: 18, baseHeight: 10,
                        growthRate: 0.009, maxScale: 1.9,
                        color: COLORS.enemyBulletPlasmaRing,
                        active: true, velocity: Math.sin(angle) * speed, vx: Math.cos(angle) * speed,
                        isEnemy: true, bulletType: 'HEAVY', variant: 'ENEMY_PLASMA_RING', damage: 16
                    });
                } else {
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: originX - 3, y: originY },
                        width: 6, height: 14,
                        color: COLORS.enemyBulletFast,
                        active: true, velocity: Math.sin(angle) * speed, vx: Math.cos(angle) * speed,
                        isEnemy: true, bulletType: 'FAST', variant: 'ENEMY_FAST', damage: 12
                    });
                }
                playSound('SHOOT');
                alien.burstRemaining = (alien.burstRemaining || 0) - 1;
                alien.burstTimer = 10;
                if (alien.burstRemaining <= 0) {
                    alien.lockedAngle = undefined;
                    alien.fireCooldown = Math.round(150 * getEnemyFireCooldownMultiplier(currentLevel));
                }
            }
            return;
        }

        // 2. Telegraph 24f amber before burst
        if ((alien.telegraphTimer || 0) > 0) {
            alien.telegraphTimer = (alien.telegraphTimer || 0) - 1;
            if (alien.telegraphTimer <= 0) {
                const originX = alien.pos.x + alien.width / 2;
                const originY = alien.pos.y + alien.height;
                const pCx = player.pos.x + player.width / 2;
                const pCy = player.pos.y + player.height / 2;
                alien.lockedAngle = Math.atan2(pCy - originY, pCx - originX);
                alien.burstRemaining = 3;
                alien.burstTimer = 0;
            }
            return;
        }

        // 3. Cooldown
        alien.fireCooldown = (alien.fireCooldown ?? 120) - 1;
        if (alien.fireCooldown <= 0) {
            alien.telegraphTimer = GUNNER_TELEGRAPH_FRAMES;
            alien.telegraphColor = '#fbbf24';
        }
    }
}