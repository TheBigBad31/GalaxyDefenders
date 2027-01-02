import { AlienEntity } from './entity';
import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import {
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    COLORS,
    getEnemyBulletSpeedMultiplier,
    getEnemyFireCooldownMultiplier
} from '../../constants';
import { nextEntityId } from '../../utils/id';
import { COMBAT_ARENA_BOUNDS, isAlienOnScreenForFire, stepAlienPath } from '../paths/runner';

const TELEGRAPH_FRAMES = 18;
const LEAD_FRAMES = 21; // 0.35s at 60fps

export class InterceptorAlien extends AlienEntity {
    private lastPlayerX: number | null = null;
    private shotIndex = 0;

    constructor(props: Alien) {
        super(props);
        if (this.fireCooldown === undefined) {
            this.fireCooldown = 60 + Math.floor(Math.random() * 40);
        }
    }

    update(ctx: AlienUpdateContext): void {
        const { player, bullets, gameTime, currentLevel, playSound } = ctx;

        if (this.pathState) {
            stepAlienPath(this, ctx);
            if (!this.active || this.pathState.phase === 'DELAY' || this.pathState.phase === 'DONE') return;
        } else {
            // Agile swooping / weaving patrol staying inside visible combat band until destroyed
            const minX = COMBAT_ARENA_BOUNDS.minX;
            const maxX = Math.max(minX, COMBAT_ARENA_BOUNDS.maxX - this.width);
            const minY = COMBAT_ARENA_BOUNDS.minY;
            const maxY = Math.max(minY, COMBAT_ARENA_BOUNDS.maxY - this.height);
            const prevX = this.pos.x;
            const prevY = this.pos.y;
            const t = (gameTime + this.timeOffset) * 0.028;
            this.pos.x = Math.max(minX, Math.min(maxX, this.startX + Math.sin(t) * 85));
            if (this.pos.y < maxY * 0.72) {
                this.pos.y += Math.max(0.8, Math.abs(this.vy));
            } else {
                this.pos.y = Math.max(minY, Math.min(maxY, this.pos.y + Math.sin(t * 1.4) * 1.2));
            }
            this.vx = this.pos.x - prevX;
            const dy = this.pos.y - prevY;
            if (this.vx * this.vx + dy * dy > 0.0004) this.headingAngle = Math.atan2(dy, this.vx);
        }

        // Estimate player horizontal velocity for predictive lead
        const pCx = player.pos.x + player.width / 2;
        const pCy = player.pos.y + player.height / 2;
        const playerVx = this.lastPlayerX !== null ? pCx - this.lastPlayerX : 0;
        this.lastPlayerX = pCx;

        if (!isAlienOnScreenForFire(this)) return;

        // Telegraph countdown -> fire predictive shot
        if ((this.telegraphTimer || 0) > 0) {
            this.telegraphTimer = (this.telegraphTimer || 0) - 1;
            if (this.telegraphTimer <= 0) {
                const predictedX = Math.max(20, Math.min(CANVAS_WIDTH - 20, pCx + playerVx * LEAD_FRAMES));
                const originX = this.pos.x + this.width / 2;
                const originY = this.pos.y + this.height;
                const angle = Math.atan2(pCy - originY, predictedX - originX);
                const speed = 4.6 * getEnemyBulletSpeedMultiplier(currentLevel);

                const useBoomerang = this.shotIndex % 2 === 1;
                this.shotIndex++;

                if (useBoomerang) {
                    const curveSign = predictedX >= originX ? 1 : -1;
                    const boomSpeed = 3.4 * getEnemyBulletSpeedMultiplier(currentLevel);
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: originX - 7, y: originY },
                        width: 14,
                        height: 14,
                        color: COLORS.enemyBulletBoomerang,
                        active: true,
                        vx: Math.cos(angle) * boomSpeed - curveSign * 0.9,
                        velocity: Math.sin(angle) * boomSpeed,
                        isEnemy: true,
                        bulletType: 'FAST',
                        variant: 'ENEMY_BOOMERANG',
                        damage: 14,
                        curveAccelX: curveSign * 0.03,
                        curveAccelY: 0.012
                    });
                } else {
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: originX - 3, y: originY },
                        width: 6,
                        height: 14,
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
                playSound('SHOOT');
                this.fireCooldown = Math.round(110 * getEnemyFireCooldownMultiplier(currentLevel));
            }
            return;
        }

        this.fireCooldown = (this.fireCooldown ?? 90) - 1;
        if (this.fireCooldown <= 0) {
            this.telegraphTimer = TELEGRAPH_FRAMES;
            this.telegraphColor = '#ec4899';
        }
    }
}
