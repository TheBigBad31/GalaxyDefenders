import { AlienEntity } from './entity';
import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import {
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    getEnemyBulletSpeedMultiplier,
    getEnemyFireCooldownMultiplier
} from '../../constants';
import { nextEntityId } from '../../utils/id';
import { COMBAT_ARENA_BOUNDS, isAlienOnScreenForFire, stepAlienPath } from '../paths/runner';

export class JellyfishAlien extends AlienEntity {
    private shotIndex = 0;

    constructor(props: Alien) {
        super(props);
        if (this.fireCooldown === undefined) {
            this.fireCooldown = 85 + Math.floor(Math.random() * 65);
        }
    }

    update(ctx: AlienUpdateContext): void {
        if (this.pathState) {
            stepAlienPath(this, ctx);
            if (!this.active || this.pathState.phase === 'DELAY' || this.pathState.phase === 'DONE') return;
        } else {
            // Gentle floating patrol inside visible combat band until destroyed
            const minX = COMBAT_ARENA_BOUNDS.minX;
            const maxX = Math.max(minX, COMBAT_ARENA_BOUNDS.maxX - this.width);
            const minY = COMBAT_ARENA_BOUNDS.minY;
            const maxY = Math.max(minY, COMBAT_ARENA_BOUNDS.maxY - this.height);
            const prevX = this.pos.x;
            const prevY = this.pos.y;
            if (this.pos.y < maxY * 0.7) {
                this.pos.y += Math.max(0.4, Math.abs(this.vy) * 0.7);
            } else if (this.pos.y > maxY) {
                this.pos.y -= 1.2;
            } else {
                this.pos.y = Math.max(minY, Math.min(maxY, this.pos.y + Math.cos(ctx.gameTime * 0.03 + this.timeOffset) * 0.8));
            }
            this.pos.x += Math.sin(ctx.gameTime * 0.04 + this.timeOffset) * 1.2;
            this.pos.x = Math.max(minX, Math.min(maxX, this.pos.x));
            this.vx = this.pos.x - prevX;
            const dy = this.pos.y - prevY;
            if (this.vx * this.vx + dy * dy > 0.0004) this.headingAngle = Math.atan2(dy, this.vx);
        }

        if (!isAlienOnScreenForFire(this)) return;

        this.fireCooldown = (this.fireCooldown ?? 165) - 1;
        if (this.fireCooldown <= 0) {
            this.fireCooldown = Math.round(165 * getEnemyFireCooldownMultiplier(ctx.currentLevel));
            const fireStasis = this.shotIndex % 2 === 1;
            this.shotIndex++;
            if (fireStasis) {
                ctx.bullets.push({
                    id: nextEntityId(),
                    pos: { x: this.pos.x + this.width / 2 - 8, y: this.pos.y + this.height },
                    width: 16,
                    height: 16,
                    color: '#38bdf8',
                    active: true,
                    velocity: 2.3 * getEnemyBulletSpeedMultiplier(ctx.currentLevel),
                    vx: 0,
                    isEnemy: true,
                    variant: 'ENEMY_STASIS',
                    lifeTime: 75,
                    damage: 10
                });
            } else {
                ctx.bullets.push({
                    id: nextEntityId(),
                    pos: { x: this.pos.x + this.width / 2 - 7, y: this.pos.y + this.height },
                    width: 14,
                    height: 14,
                    color: '#a855f7',
                    active: true,
                    velocity: 2.0 * getEnemyBulletSpeedMultiplier(ctx.currentLevel),
                    vx: 0,
                    isEnemy: true,
                    variant: 'ENEMY_POD',
                    lifeTime: 85,
                    damage: 12
                });
            }
        }
    }
}
