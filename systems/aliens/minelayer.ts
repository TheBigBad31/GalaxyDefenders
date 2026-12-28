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

        // Slow lateral drift in upper-mid zone
        const t = (gameTime + this.timeOffset) * 0.014;
        this.pos.x = Math.max(20, Math.min(CANVAS_WIDTH - this.width - 20, this.startX + Math.sin(t) * 110));
        this.pos.y += this.vy;

        if (this.pos.y > CANVAS_HEIGHT * 0.45 && this.vy > 0) this.vy = -Math.abs(this.vy);
        if (this.pos.y > 0 && this.pos.y < 60 && this.vy < 0) this.vy = Math.abs(this.vy);

        if (this.pos.y <= 0) return;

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
