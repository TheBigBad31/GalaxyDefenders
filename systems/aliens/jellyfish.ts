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

export class JellyfishAlien extends AlienEntity {
    constructor(props: Alien) {
        super(props);
        if (this.fireCooldown === undefined) {
            this.fireCooldown = 85 + Math.floor(Math.random() * 65);
        }
    }

    update(ctx: AlienUpdateContext): void {
        // Gentle floating descent with sine wave
        this.pos.y += this.vy * 0.7;
        this.pos.x += Math.sin(ctx.gameTime * 0.04 + this.timeOffset) * 1.2;
        this.pos.x = Math.max(0, Math.min(CANVAS_WIDTH - this.width, this.pos.x));

        this.fireCooldown = (this.fireCooldown ?? 165) - 1;
        if (this.fireCooldown <= 0 && this.pos.y > 0 && this.pos.y < CANVAS_HEIGHT - 120) {
            this.fireCooldown = Math.round(165 * getEnemyFireCooldownMultiplier(ctx.currentLevel));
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
