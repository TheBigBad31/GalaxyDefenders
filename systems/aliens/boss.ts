
import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import { COLORS, getEnemyBulletSpeedMultiplier } from '../../constants';
import { AlienEntity } from './entity';
import { checkBossPhaseTransition } from './bossPhase';
import { nextEntityId } from '../../utils/id';

const BOSS_TELEGRAPH_FRAMES = 36;

export class BossAlien extends AlienEntity {
    constructor(props: Alien) {
        super(props);
        if (this.gatlingTimer === undefined) {
            this.gatlingTimer = 120;
            this.isGatlingFiring = false;
        }
        if (this.spiralAngle === undefined) {
            this.spiralAngle = 0;
        }
    }

    update(ctx: AlienUpdateContext) {
        const { player, gameTime, bullets, playSound, createExplosion, currentLevel } = ctx;
        checkBossPhaseTransition(this, createExplosion, playSound, currentLevel);
        const phase2 = this.bossPhase === 2;
        const bulletMult = getEnemyBulletSpeedMultiplier(currentLevel);

        // 1. Movement: Tracking with inertia
        const targetX = player.pos.x + player.width / 2 - this.width / 2;
        const dx = targetX - this.pos.x;
        let vx = dx * 0.02;
        const maxSpeed = 1.2;
        if (vx > maxSpeed) vx = maxSpeed;
        if (vx < -maxSpeed) vx = -maxSpeed;
        this.pos.x += vx;

        this.pos.y = Math.min(50, this.pos.y + 0.5);

        // 2. Attack: QUAD GATLING (Cooldown -> 36f Telegraph -> Firing)
        if ((this.telegraphTimer || 0) > 0) {
            this.telegraphTimer = (this.telegraphTimer || 0) - 1;
            if (this.telegraphTimer <= 0) {
                this.isGatlingFiring = true;
                this.gatlingTimer = 180;
            }
        } else {
            this.gatlingTimer!--;
            if (this.gatlingTimer! <= 0) {
                if (this.isGatlingFiring) {
                    this.isGatlingFiring = false;
                    this.gatlingTimer = 120;
                } else {
                    this.telegraphTimer = BOSS_TELEGRAPH_FRAMES;
                    this.telegraphColor = '#ef4444';
                }
            }
        }

        // Phase 2 cadence cap: +25% max (12 -> 10)
        const gatlingCadence = phase2 ? 10 : 12;
        if (this.isGatlingFiring && gameTime % gatlingCadence === 0) {
            const gunOffsets = [10, 40, this.width - 40, this.width - 10];
            const speed = 4.2 * bulletMult;
            for (let i = 0; i < gunOffsets.length; i++) {
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: this.pos.x + gunOffsets[i] - 5, y: this.pos.y + this.height - 10 },
                    width: 10, height: 18,
                    color: '#ef4444',
                    active: true,
                    velocity: speed,
                    vx: 0,
                    isEnemy: true,
                    bulletType: 'HEAVY',
                    variant: 'BOSS',
                    damage: 22
                });
            }
            if (gameTime % 24 === 0) playSound('SHOOT');
        }

        // Phase 2 extra: alternating aimed fan salvo
        if (phase2 && gameTime % 96 === 0) {
            const cx = this.pos.x + this.width / 2;
            const cy = this.pos.y + this.height;
            const baseAngle = Math.atan2((player.pos.y + player.height / 2) - cy, (player.pos.x + player.width / 2) - cx);
            const speed = 4.0 * bulletMult;
            for (let i = -2; i <= 2; i++) {
                const a = baseAngle + i * 0.18;
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - 5, y: cy },
                    width: 10, height: 10,
                    color: COLORS.enemyBulletFast,
                    active: true,
                    velocity: Math.sin(a) * speed,
                    vx: Math.cos(a) * speed,
                    isEnemy: true,
                    bulletType: 'FAST',
                    variant: 'ENEMY_FAST',
                    damage: 12
                });
            }
        }

        // 3. Attack: SPIRAL (Continuous Double Stream)
        this.spiralAngle! += 0.05;
        if (gameTime % 5 === 0) {
            const centerX = this.pos.x + this.width / 2;
            const centerY = this.pos.y + this.height / 2;
            const speed = 2.8 * bulletMult;
            for (let i = 0; i < 2; i++) {
                const angle = this.spiralAngle! + (Math.PI * i);
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: centerX - 5, y: centerY - 5 },
                    width: 10, height: 10,
                    color: COLORS.enemyBulletDestructible,
                    active: true,
                    velocity: Math.sin(angle) * speed,
                    vx: Math.cos(angle) * speed,
                    isEnemy: true,
                    bulletType: 'DESTRUCTIBLE',
                    variant: 'ENEMY_DESTRUCTIBLE',
                    damage: 15
                });
            }
        }
    }
}
