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

const TELEGRAPH_FRAMES = 20;
const MINE_LIFETIME = 240;

export class MinelayerAlien extends AlienEntity {
    constructor(props: Alien) {
        super(props);
        if (this.fireCooldown === undefined) {
            this.fireCooldown = 80 + Math.floor(Math.random() * 50);
        }
    }

    update(ctx: AlienUpdateContext): void {
        const { gameTime, currentLevel, bullets, playSound } = ctx;

        if (this.pathState) {
            stepAlienPath(this, ctx);
            if (!this.active || this.pathState.phase === 'DELAY' || this.pathState.phase === 'DONE') return;
        } else {
            // Lateral combat patrol inside visible band until destroyed
            const minX = COMBAT_ARENA_BOUNDS.minX;
            const maxX = Math.max(minX, COMBAT_ARENA_BOUNDS.maxX - this.width);
            const minY = COMBAT_ARENA_BOUNDS.minY;
            const maxY = Math.max(minY, COMBAT_ARENA_BOUNDS.maxY - this.height);
            const prevX = this.pos.x;
            const prevY = this.pos.y;
            const t = (gameTime + this.timeOffset) * 0.014;
            this.pos.x = Math.max(minX, Math.min(maxX, this.startX + Math.sin(t) * 110));
            if (this.pos.y < maxY * 0.65) {
                this.pos.y += Math.max(0.5, Math.abs(this.vy));
            } else {
                this.pos.y = Math.max(minY, Math.min(maxY, this.pos.y + Math.sin(t * 1.2) * 0.8));
            }
            this.vx = this.pos.x - prevX;
            const dy = this.pos.y - prevY;
            if (this.vx * this.vx + dy * dy > 0.0004) this.headingAngle = Math.atan2(dy, this.vx);
        }

        if (!isAlienOnScreenForFire(this)) return;

        if ((this.telegraphTimer || 0) > 0) {
            this.telegraphTimer = (this.telegraphTimer || 0) - 1;
            if (this.telegraphTimer <= 0) {
                const speed = 0.9 * getEnemyBulletSpeedMultiplier(currentLevel);
                const offsets = [-14, 14];
                const driftX = [-0.35, 0.35];
                for (let i = 0; i < 2; i++) {
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: this.pos.x + this.width / 2 + offsets[i] - 7, y: this.pos.y + this.height },
                        width: 14,
                        height: 14,
                        color: COLORS.enemyBulletDestructible,
                        active: true,
                        vx: driftX[i],
                        velocity: speed,
                        isEnemy: true,
                        bulletType: 'DESTRUCTIBLE',
                        variant: 'ENEMY_DESTRUCTIBLE',
                        isMine: true,
                        lifeTime: MINE_LIFETIME,
                        damage: 16
                    });
                }
                playSound('SHOOT');
                this.fireCooldown = Math.round(180 * getEnemyFireCooldownMultiplier(currentLevel));
            }
            return;
        }

        this.fireCooldown = (this.fireCooldown ?? 120) - 1;
        if (this.fireCooldown <= 0) {
            this.telegraphTimer = TELEGRAPH_FRAMES;
            this.telegraphColor = '#fbbf24';
        }
    }
}
