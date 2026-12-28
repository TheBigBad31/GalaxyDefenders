import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import { COLORS } from '../../constants';
import { AlienEntity } from './entity';
import { checkBossPhaseTransition } from './bossPhase';
import { isModuleActive } from './bossModules';
import { nextEntityId } from '../../utils/id';

export class BossAlien extends AlienEntity {
    constructor(props: Alien) {
        super(props);
        if (this.gatlingTimer === undefined) {
            this.gatlingTimer = 180;
            this.isGatlingFiring = true;
        }
        if (this.spiralAngle === undefined) {
            this.spiralAngle = 0;
        }
        if (this.bossPhase === undefined) {
            this.bossPhase = 1;
        }
    }

    update(ctx: AlienUpdateContext) {
        const { player, gameTime, bullets, playSound, createExplosion } = ctx;
        checkBossPhaseTransition(this, createExplosion, playSound);
        const phase = this.bossPhase ?? 1;

        // 1. Movement: Tracking with inertia scaled by phase (1.0x / 1.25x / 1.45x)
        const speedMult = phase === 3 ? 1.45 : phase === 2 ? 1.25 : 1.0;
        const targetX = player.pos.x + player.width / 2 - this.width / 2;
        const dx = targetX - this.pos.x;
        let vx = dx * 0.02 * speedMult;
        const maxSpeed = 1.2 * speedMult;
        if (vx > maxSpeed) vx = maxSpeed;
        if (vx < -maxSpeed) vx = -maxSpeed;
        this.vx = vx;
        this.pos.x += vx;

        this.pos.y = Math.min(50, this.pos.y + 0.5);

        // 2. Attack: QUAD GATLING coupled to turret-l & turret-r modules
        this.gatlingTimer!--;
        if (this.gatlingTimer! <= 0) {
            this.isGatlingFiring = !this.isGatlingFiring;
            this.gatlingTimer = this.isGatlingFiring ? 180 : 120;
        }

        const leftTurretActive = isModuleActive(this, 'turret-l');
        const rightTurretActive = isModuleActive(this, 'turret-r');
        const gatlingCadence = phase === 3 ? 8 : phase === 2 ? 9 : 12;

        if (this.isGatlingFiring && (leftTurretActive || rightTurretActive) && gameTime % gatlingCadence === 0) {
            const gunOffsets: number[] = [];
            if (leftTurretActive) gunOffsets.push(10, 40);
            if (rightTurretActive) gunOffsets.push(this.width - 40, this.width - 10);

            for (let i = 0; i < gunOffsets.length; i++) {
                const offset = gunOffsets[i];
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: this.pos.x + offset - 4, y: this.pos.y + this.height - 10 },
                    width: 8,
                    height: 20,
                    color: '#f97316',
                    active: true,
                    velocity: 4.5,
                    vx: 0,
                    isEnemy: true,
                    bulletType: 'HEAVY',
                    variant: 'ENEMY_NORMAL',
                });
            }
            if (gameTime % 24 === 0) playSound('SHOOT');
        }

        // Phase 2+: aimed 5x ENEMY_FAST fan salvo every 85f
        if (phase >= 2 && gameTime % 85 === 0) {
            const cx = this.pos.x + this.width / 2;
            const cy = this.pos.y + this.height;
            const baseAngle = Math.atan2(
                player.pos.y + player.height / 2 - cy,
                player.pos.x + player.width / 2 - cx
            );
            for (let i = -2; i <= 2; i++) {
                const a = baseAngle + i * 0.18;
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - 5, y: cy },
                    width: 10,
                    height: 10,
                    color: '#f43f5e',
                    active: true,
                    velocity: Math.sin(a) * 4.2,
                    vx: Math.cos(a) * 4.2,
                    isEnemy: true,
                    bulletType: 'FAST',
                    variant: 'ENEMY_FAST',
                });
            }
        }

        // 3. Attack: CORE SPIRAL & Phase 3 Bullet Hell
        const centerX = this.pos.x + this.width / 2;
        const centerY = this.pos.y + this.height / 2;

        if (phase === 3) {
            // Phase 3: Triple Spiral (variant: 'BOSS', readable #FFFFFF core, v=2.8)
            this.spiralAngle! += 0.075;
            if (gameTime % 5 === 0) {
                const speed = 2.8;
                for (let i = 0; i < 3; i++) {
                    const angle = this.spiralAngle! + ((Math.PI * 2) / 3) * i;
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: centerX - 6, y: centerY - 6 },
                        width: 12,
                        height: 12,
                        color: '#ef4444',
                        active: true,
                        velocity: Math.sin(angle) * speed,
                        vx: Math.cos(angle) * speed,
                        isEnemy: true,
                        bulletType: 'HEAVY',
                        variant: 'BOSS',
                    });
                }
            }

            // Phase 3 Ultimate Ring: 12 readable BOSS projectiles every 110f
            if (gameTime % 110 === 0) {
                const ringCount = 12;
                const ringOffset = (gameTime / 110) * 0.26;
                const speed = 2.6;
                for (let i = 0; i < ringCount; i++) {
                    const angle = ringOffset + ((Math.PI * 2) / ringCount) * i;
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: centerX - 7, y: centerY - 7 },
                        width: 14,
                        height: 14,
                        color: '#ef4444',
                        active: true,
                        velocity: Math.sin(angle) * speed,
                        vx: Math.cos(angle) * speed,
                        isEnemy: true,
                        bulletType: 'HEAVY',
                        variant: 'BOSS',
                    });
                }
                playSound('SHOOT');
            }
        } else {
            // Phase 1 & Phase 2: Double Spiral (accelerated in Phase 2)
            this.spiralAngle! += phase === 2 ? 0.065 : 0.05;
            const spiralCadence = phase === 2 ? 3 : 4;
            if (gameTime % spiralCadence === 0) {
                const speed = phase === 2 ? 3.3 : 3.0;
                for (let i = 0; i < 2; i++) {
                    const angle = this.spiralAngle! + Math.PI * i;
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: centerX, y: centerY },
                        width: 10,
                        height: 10,
                        color: COLORS.enemyBulletDestructible,
                        active: true,
                        velocity: Math.sin(angle) * speed,
                        vx: Math.cos(angle) * speed,
                        isEnemy: true,
                        bulletType: 'DESTRUCTIBLE',
                        variant: 'ENEMY_DESTRUCTIBLE',
                    });
                }
            }
        }
    }
}
