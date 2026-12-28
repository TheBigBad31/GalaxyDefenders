import { AlienEntity } from './entity';
import { AlienUpdateContext } from './types';
import { Alien, AlienType } from '../../types';
import { spawnKamikaze } from '../spawning/factories';
import { getEnemyBulletSpeedMultiplier, getEnemyFireCooldownMultiplier } from '../../constants';
import { checkBossPhaseTransition } from './bossPhase';
import { nextEntityId } from '../../utils/id';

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
        const phase2 = isSupreme && alien.bossPhase === 2;
        const cdMult = getEnemyFireCooldownMultiplier(currentLevel);
        const bulletMult = getEnemyBulletSpeedMultiplier(currentLevel);

        // Movement: Slow sine wave
        alien.pos.y = Math.min(60, alien.pos.y + alien.vy);
        alien.pos.x = alien.startX + Math.sin(gameTime * 0.01) * 200;

        // Spawning logic
        if (alien.spawnTimer !== undefined) {
            alien.spawnTimer--;
            if (alien.spawnTimer <= 0) {
                if (isSupreme) {
                    // QUAD SPAWN (Phase 2 capped at +25% cadence -> 180 -> 144)
                    aliens.push(spawnKamikaze(alien.pos.x, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                    aliens.push(spawnKamikaze(alien.pos.x + 30, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                    aliens.push(spawnKamikaze(alien.pos.x + alien.width - 30, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                    aliens.push(spawnKamikaze(alien.pos.x + alien.width - 20, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                    alien.spawnTimer = phase2 ? 144 : 180;
                    playSound('BOSS_SPAWN');
                } else {
                    // Post-L1 MOTHERSHIP: 2 KAMIKAZE / 270f (4.5s), capped at 4 active
                    let activeOwned = 0;
                    for (let i = 0; i < aliens.length; i++) {
                        if (aliens[i].active && aliens[i].type === AlienType.KAMIKAZE && aliens[i].parentAlienId === alien.id) {
                            activeOwned++;
                        }
                    }
                    const slots = Math.min(2, MOTHERSHIP_MAX_KAMIKAZES - activeOwned);
                    if (slots >= 1) {
                        aliens.push(spawnKamikaze(alien.pos.x, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                    }
                    if (slots >= 2) {
                        aliens.push(spawnKamikaze(alien.pos.x + alien.width - 20, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                    }
                    if (slots > 0) playSound('BOSS_SPAWN');
                    alien.spawnTimer = Math.round(270 * cdMult);
                }
            }
        }

        // Homing Orb with 36f purple telegraph (both MOTHERSHIP & SUPREME_MOTHERSHIP)
        if ((alien.telegraphTimer || 0) > 0) {
            alien.telegraphTimer = (alien.telegraphTimer || 0) - 1;
            if (alien.telegraphTimer <= 0) {
                const pCx = player.pos.x + player.width / 2;
                const pCy = player.pos.y + player.height / 2;
                const dx = pCx - (alien.pos.x + alien.width / 2);
                const dy = pCy - (alien.pos.y + alien.height);
                const angle = Math.atan2(dy, dx);

                const speed = (isSupreme ? 1.8 : 1.9) * bulletMult;
                const size = isSupreme ? 26 : 22;

                bullets.push({
                    id: nextEntityId(),
                    pos: { x: alien.pos.x + alien.width / 2 - size / 2, y: alien.pos.y + alien.height },
                    width: size, height: size,
                    color: '#a855f7',
                    active: true, velocity: Math.sin(angle) * speed, vx: Math.cos(angle) * speed,
                    isEnemy: true, bulletType: 'HEAVY', variant: 'ENEMY_HOMING',
                    lifeTime: 240, damage: 18
                });
                createExplosion(alien.pos.x + alien.width / 2, alien.pos.y + alien.height, '#a855f7', 'MEDIUM');
                this.orbCooldown = isSupreme
                    ? (phase2 ? 320 : 400)
                    : Math.round(360 * cdMult);
            }
        } else {
            this.orbCooldown--;
            if (this.orbCooldown <= 0 && alien.pos.y >= 10) {
                alien.telegraphTimer = TELEGRAPH_FRAMES;
                alien.telegraphColor = '#a855f7';
            }
        }
    }
}