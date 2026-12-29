import { AlienEntity } from './entity';
import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import {
    COLORS,
    getEnemyBulletSpeedMultiplier,
    getEnemyFireCooldownMultiplier
} from '../../constants';
import { nextEntityId } from '../../utils/id';
import { isAlienOnScreenForFire, stepAlienPath } from '../paths/runner';

const GATLING_TELEGRAPH = 30;
const GATLING_SHOTS = 6;
const GATLING_SHOT_INTERVAL = 10;

export class MiniDreadnoughtAlien extends AlienEntity {
    private spiralCooldown: number;

    constructor(props: Alien) {
        super(props);
        if (this.gatlingTimer === undefined) this.gatlingTimer = 90;
        if (this.isGatlingFiring === undefined) this.isGatlingFiring = false;
        if (this.burstRemaining === undefined) this.burstRemaining = 0;
        if (this.burstTimer === undefined) this.burstTimer = 0;
        if (this.spiralAngle === undefined) this.spiralAngle = 0;
        this.spiralCooldown = 140;
    }

    update(ctx: AlienUpdateContext): void {
        const { player, bullets, currentLevel, playSound } = ctx;
        const cdMult = getEnemyFireCooldownMultiplier(currentLevel);
        const bulletMult = getEnemyBulletSpeedMultiplier(currentLevel);

        // 1. Movement: Parametric path when assigned; fallback smooth tracking hover
        if (this.pathState) {
            stepAlienPath(this, ctx);
            if (!this.active || this.pathState.phase === 'DELAY' || this.pathState.phase === 'DONE') return;
            if (!isAlienOnScreenForFire(this)) return;
        } else {
            const targetX = player.pos.x + player.width / 2 - this.width / 2;
            const dx = targetX - this.pos.x;
            let vx = dx * 0.018;
            if (vx > 1.0) vx = 1.0;
            if (vx < -1.0) vx = -1.0;
            this.vx = vx;
            this.pos.x += vx;
            this.pos.y = Math.min(85, this.pos.y + Math.max(0.5, this.vy));
            this.headingAngle = Math.PI * 0.5;
            if (this.pos.y < 20) return;
        }

        // 2. Attack A: Double Gatling (2 side cannons, 6 shots, cd 180f * cdMult, 30f red telegraph)
        if ((this.burstRemaining || 0) > 0) {
            this.burstTimer = (this.burstTimer || 0) - 1;
            if (this.burstTimer <= 0) {
                const gunOffsets = [14, this.width - 14];
                const speed = 4.2 * bulletMult;
                for (let i = 0; i < gunOffsets.length; i++) {
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: this.pos.x + gunOffsets[i] - 5, y: this.pos.y + this.height - 8 },
                        width: 10,
                        height: 18,
                        color: '#ef4444',
                        active: true,
                        velocity: speed,
                        vx: 0,
                        isEnemy: true,
                        bulletType: 'HEAVY',
                        variant: 'BOSS',
                        damage: 20
                    });
                }
                playSound('SHOOT');
                this.burstRemaining = (this.burstRemaining || 0) - 1;
                this.burstTimer = GATLING_SHOT_INTERVAL;
                if (this.burstRemaining <= 0) {
                    this.isGatlingFiring = false;
                    this.gatlingTimer = Math.round(180 * cdMult);
                }
            }
        } else if ((this.telegraphTimer || 0) > 0) {
            this.telegraphTimer = (this.telegraphTimer || 0) - 1;
            if (this.telegraphTimer <= 0) {
                this.isGatlingFiring = true;
                this.burstRemaining = GATLING_SHOTS;
                this.burstTimer = 0;
            }
        } else {
            this.gatlingTimer = (this.gatlingTimer ?? 120) - 1;
            if (this.gatlingTimer <= 0) {
                this.telegraphTimer = GATLING_TELEGRAPH;
                this.telegraphColor = '#ef4444';
            }
        }

        // 3. Attack B: Mini-spiral 4 branches ENEMY_DESTRUCTIBLE every 240f * cdMult
        this.spiralCooldown--;
        if (this.spiralCooldown <= 0) {
            this.spiralCooldown = Math.round(240 * cdMult);
            this.spiralAngle = (this.spiralAngle || 0) + 0.35;
            const cx = this.pos.x + this.width / 2;
            const cy = this.pos.y + this.height / 2;
            const speed = 2.5 * bulletMult;
            for (let i = 0; i < 4; i++) {
                const angle = this.spiralAngle + (Math.PI / 2) * i;
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - 6, y: cy - 6 },
                    width: 12,
                    height: 12,
                    color: COLORS.enemyBulletDestructible,
                    active: true,
                    vx: Math.cos(angle) * speed,
                    velocity: Math.sin(angle) * speed,
                    isEnemy: true,
                    bulletType: 'DESTRUCTIBLE',
                    variant: 'ENEMY_DESTRUCTIBLE',
                    damage: 15
                });
            }
        }
    }
}
