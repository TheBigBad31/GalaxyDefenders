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

const TELEGRAPH_FRAMES = 18;
const LEAD_FRAMES = 21; // 0.35s at 60fps

export class InterceptorAlien extends AlienEntity {
    private lastPlayerX: number | null = null;

    constructor(props: Alien) {
        super(props);
        if (this.fireCooldown === undefined) {
            this.fireCooldown = 60 + Math.floor(Math.random() * 40);
        }
    }

    update(ctx: AlienUpdateContext): void {
        const { player, bullets, gameTime, currentLevel, playSound } = ctx;

        // Agile swooping / weaving movement
        const t = (gameTime + this.timeOffset) * 0.028;
        this.pos.x = Math.max(10, Math.min(CANVAS_WIDTH - this.width - 10, this.startX + Math.sin(t) * 65));
        this.pos.y += this.vy;

        // Bounce vertically within upper 70% of screen
        if (this.pos.y > CANVAS_HEIGHT * 0.65 && this.vy > 0) this.vy = -Math.abs(this.vy);
        if (this.pos.y > 0 && this.pos.y < 55 && this.vy < 0) this.vy = Math.abs(this.vy);

        // Estimate player horizontal velocity for predictive lead
        const pCx = player.pos.x + player.width / 2;
        const pCy = player.pos.y + player.height / 2;
        const playerVx = this.lastPlayerX !== null ? pCx - this.lastPlayerX : 0;
        this.lastPlayerX = pCx;

        if (this.pos.y <= 0 || this.pos.y >= CANVAS_HEIGHT - 60) return;

        // Telegraph countdown -> fire predictive shot
        if ((this.telegraphTimer || 0) > 0) {
            this.telegraphTimer = (this.telegraphTimer || 0) - 1;
            if (this.telegraphTimer <= 0) {
                const predictedX = Math.max(20, Math.min(CANVAS_WIDTH - 20, pCx + playerVx * LEAD_FRAMES));
                const originX = this.pos.x + this.width / 2;
                const originY = this.pos.y + this.height;
                const angle = Math.atan2(pCy - originY, predictedX - originX);
                const speed = 4.6 * getEnemyBulletSpeedMultiplier(currentLevel);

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
