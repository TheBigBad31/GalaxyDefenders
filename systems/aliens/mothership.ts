import { AlienEntity } from './entity';
import { AlienUpdateContext } from './types';
import { Alien, AlienType } from '../../types';
import { spawnKamikaze } from '../spawning/factories';
import { getEnemyBulletSpeedMultiplier, getEnemyFireCooldownMultiplier } from '../../constants';
import { checkBossPhaseTransition } from './bossPhase';
import { isModuleActive } from './bossModules';
import { nextEntityId } from '../../utils/id';
import { isAlienOnScreenForFire, stepAlienPath } from '../paths/runner';

const MOTHERSHIP_MAX_KAMIKAZES = 4;
const TELEGRAPH_FRAMES = 36;

export class MothershipAlien extends AlienEntity {
    private orbCooldown: number;

    constructor(props: Alien) {
        super(props);
        this.orbCooldown = 240;
    }

    update(ctx: AlienUpdateContext): void {
        const alien: Alien = this;
        const { gameTime, aliens, bullets, playSound, player, createExplosion, currentLevel } = ctx;
        const isSupreme = alien.type === AlienType.SUPREME_MOTHERSHIP;
        if (isSupreme) {
            checkBossPhaseTransition(alien, createExplosion, playSound, currentLevel);
        }
        const phase = isSupreme ? (alien.bossPhase ?? 1) : 1;
        const cdMult = getEnemyFireCooldownMultiplier(currentLevel);
        const bulletMult = getEnemyBulletSpeedMultiplier(currentLevel);

        // Movement: Parametric path for non-supreme Mothership; Boss sine for Supreme Mothership
        if (!isSupreme && this.pathState) {
            stepAlienPath(this, ctx);
            if (!this.active || this.pathState.phase === 'DELAY' || this.pathState.phase === 'DONE') return;
            if (!isAlienOnScreenForFire(alien)) return;
        } else {
            const speedMult = phase === 3 ? 1.45 : phase === 2 ? 1.25 : 1.0;
            alien.pos.y = Math.min(60, alien.pos.y + alien.vy);
            const prevX = alien.pos.x;
            alien.pos.x = alien.startX + Math.sin(gameTime * 0.01 * speedMult) * (isSupreme ? 250 : 200);
            alien.vx = alien.pos.x - prevX;
            alien.headingAngle = Math.PI * 0.5;
        }

        // Spawning logic coupled to bay-l & bay-r
        if (alien.spawnTimer !== undefined) {
            alien.spawnTimer--;
            if (alien.spawnTimer <= 0) {
                const leftBayActive = isModuleActive(alien, 'bay-l');
                const rightBayActive = isModuleActive(alien, 'bay-r');
                let spawned = false;

                if (isSupreme) {
                    if (leftBayActive) {
                        aliens.push(spawnKamikaze(alien.pos.x, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        aliens.push(spawnKamikaze(alien.pos.x + 30, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        spawned = true;
                    }
                    if (rightBayActive) {
                        aliens.push(spawnKamikaze(alien.pos.x + alien.width - 30, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        aliens.push(spawnKamikaze(alien.pos.x + alien.width - 20, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        spawned = true;
                    }
                    alien.spawnTimer = phase === 3 ? 115 : phase === 2 ? 144 : 180;
                } else {
                    // Post-L1 MOTHERSHIP: up to 2 KAMIKAZE / 270f, capped at 4 active owned, coupled to bays
                    let activeOwned = 0;
                    for (let i = 0; i < aliens.length; i++) {
                        if (aliens[i].active && aliens[i].type === AlienType.KAMIKAZE && aliens[i].parentAlienId === alien.id) {
                            activeOwned++;
                        }
                    }
                    let slots = Math.min(2, MOTHERSHIP_MAX_KAMIKAZES - activeOwned);
                    if (slots > 0 && leftBayActive) {
                        aliens.push(spawnKamikaze(alien.pos.x, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        slots--;
                        spawned = true;
                    }
                    if (slots > 0 && rightBayActive) {
                        aliens.push(spawnKamikaze(alien.pos.x + alien.width - 20, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        slots--;
                        spawned = true;
                    }
                    alien.spawnTimer = Math.round(270 * cdMult);
                }

                if (spawned) {
                    playSound('BOSS_SPAWN');
                }
            }
        }

        const cx = alien.pos.x + alien.width / 2;
        const cy = alien.pos.y + alien.height;

        if (!isSupreme) {
            // Post-L1 MOTHERSHIP: Homing Orb with 36f purple telegraph
            if ((alien.telegraphTimer || 0) > 0) {
                alien.telegraphTimer = (alien.telegraphTimer || 0) - 1;
                if (alien.telegraphTimer <= 0) {
                    const pCx = player.pos.x + player.width / 2;
                    const pCy = player.pos.y + player.height / 2;
                    const angle = Math.atan2(pCy - cy, pCx - cx);
                    const speed = 1.9 * bulletMult;
                    const size = 22;
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: cx - size / 2, y: cy },
                        width: size,
                        height: size,
                        color: '#a855f7',
                        active: true,
                        velocity: Math.sin(angle) * speed,
                        vx: Math.cos(angle) * speed,
                        isEnemy: true,
                        bulletType: 'HEAVY',
                        variant: 'ENEMY_HOMING',
                        lifeTime: 240,
                        damage: 18
                    });
                    createExplosion(cx, cy, '#a855f7', 'MEDIUM');
                    this.orbCooldown = Math.round(360 * cdMult);
                }
            } else {
                this.orbCooldown--;
                if (this.orbCooldown <= 0 && alien.pos.y >= 10) {
                    alien.telegraphTimer = TELEGRAPH_FRAMES;
                    alien.telegraphColor = '#a855f7';
                }
            }
            return;
        }

        // Phase 2: 8x ENEMY_POD ring every 180f
        if (phase === 2 && gameTime % 180 === 0) {
            const podCount = 8;
            const podSpeed = 2.6 * bulletMult;
            for (let i = 0; i < podCount; i++) {
                const a = ((Math.PI * 2) / podCount) * i + (gameTime * 0.01);
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - 6, y: alien.pos.y + alien.height / 2 - 6 },
                    width: 12,
                    height: 12,
                    color: '#a855f7',
                    active: true,
                    velocity: Math.sin(a) * podSpeed,
                    vx: Math.cos(a) * podSpeed,
                    isEnemy: true,
                    bulletType: 'NORMAL',
                    variant: 'ENEMY_POD',
                    lifeTime: 85,
                    damage: 14
                });
            }
            playSound('SHOOT');
        }

        // Phase 3: Alternating 14x BOSS ring every 120f
        if (phase === 3 && gameTime % 120 === 0) {
            const ringCount = 14;
            const ringSpeed = 2.7 * bulletMult;
            const altOffset = (Math.floor(gameTime / 120) % 2) * (Math.PI / ringCount);
            for (let i = 0; i < ringCount; i++) {
                const a = altOffset + ((Math.PI * 2) / ringCount) * i;
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - 7, y: alien.pos.y + alien.height / 2 - 7 },
                    width: 14,
                    height: 14,
                    color: '#ef4444',
                    active: true,
                    velocity: Math.sin(a) * ringSpeed,
                    vx: Math.cos(a) * ringSpeed,
                    isEnemy: true,
                    bulletType: 'HEAVY',
                    variant: 'BOSS',
                    damage: 22
                });
            }
            playSound('SHOOT');
        }

        // SUPREME SPECIAL: Homing Missiles (1x in P1/P2 every 420f, 2x in P3 every 360f)
        const homingInterval = phase === 3 ? 360 : 420;
        if (gameTime % homingInterval === 0) {
            const pCx = player.pos.x + player.width / 2;
            const pCy = player.pos.y + player.height / 2;
            const dx = pCx - cx;
            const dy = pCy - cy;
            const baseAngle = Math.atan2(dy, dx);
            const speed = 1.8 * bulletMult;
            const size = 26;
            const angles = phase === 3 ? [baseAngle - 0.3, baseAngle + 0.3] : [baseAngle];

            for (let i = 0; i < angles.length; i++) {
                const a = angles[i];
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - size / 2 + (angles.length > 1 ? (i === 0 ? -18 : 18) : 0), y: cy },
                    width: size,
                    height: size,
                    color: '#a855f7',
                    active: true,
                    velocity: Math.sin(a) * speed,
                    vx: Math.cos(a) * speed,
                    isEnemy: true,
                    bulletType: 'HEAVY',
                    variant: 'ENEMY_HOMING',
                    lifeTime: 240,
                    damage: 18
                });
            }
            createExplosion(cx, cy, '#a855f7', 'MEDIUM');
        }
    }
}
