
import { AlienType, Player } from '../../types';
import { PLAYER_BALANCE, ENEMY_BALANCE } from '../../constants';

export const getPlayerShieldRadius = (player: Pick<Player, 'width' | 'shieldRadius' | 'shieldRadiusMult'>): number => {
    if (player.shieldRadius !== undefined) return player.shieldRadius;
    return (player.width / 2) * (player.shieldRadiusMult ?? PLAYER_BALANCE.SHIELD.RADIUS_MULT);
};

const SMALL_ALIEN_HITBOX_TYPES = new Set<AlienType>([
    AlienType.SCOUT,
    AlienType.FIGHTER,
    AlienType.INTERCEPTOR,
    AlienType.KAMIKAZE,
    AlienType.JELLYFISH,
]);

const LARGE_ALIEN_HITBOX_TYPES = new Set<AlienType>([
    AlienType.BOSS,
    AlienType.MINI_DREADNOUGHT,
    AlienType.MOTHERSHIP,
    AlienType.SUPREME_MOTHERSHIP,
    AlienType.ARTILLERY,
    AlienType.SUPREME_ARTILLERY,
    AlienType.ELITE,
    AlienType.UFO,
]);

export const getHitbox = (entity: any) => {
    let reductionX = 0;
    let reductionY = 0;

    // 1. PLAYER
    if (entity.id === 'player') {
        reductionX = PLAYER_BALANCE.HITBOX.X_REDUCTION;
        reductionY = PLAYER_BALANCE.HITBOX.Y_REDUCTION;
    }
    // 2. ALIENS
    else if (entity.type) {
        const t = entity.type as AlienType;
        if (SMALL_ALIEN_HITBOX_TYPES.has(t)) {
            reductionX = ENEMY_BALANCE.ALIEN_HITBOX.SMALL_REDUCTION;
            reductionY = ENEMY_BALANCE.ALIEN_HITBOX.SMALL_REDUCTION;
        } else if (LARGE_ALIEN_HITBOX_TYPES.has(t)) {
            reductionX = ENEMY_BALANCE.ALIEN_HITBOX.LARGE_REDUCTION;
            reductionY = ENEMY_BALANCE.ALIEN_HITBOX.LARGE_REDUCTION;
        } else {
            reductionX = ENEMY_BALANCE.ALIEN_HITBOX.DEFAULT_REDUCTION;
            reductionY = ENEMY_BALANCE.ALIEN_HITBOX.DEFAULT_REDUCTION;
        }
    }
    // 3. PROJECTILES
    else if (entity.variant) {
        if (entity.variant === 'ENEMY_HOMING') {
            // Reduced hitbox 18x18 centered (5px grace on 28x28 orb)
            const w = Math.min(entity.width, 18);
            const h = Math.min(entity.height, 18);
            return {
                x: entity.pos.x + (entity.width - w) / 2,
                y: entity.pos.y + (entity.height - h) / 2,
                width: w,
                height: h
            };
        }
        if (entity.variant === 'ENEMY_GALAXY') {
            // Proportional fair-play hitbox (~72% of visual diameter: 10x10 on 14x14, scales cleanly as galaxy expands)
            const w = Math.max(8, Math.floor(entity.width * 0.72));
            const h = Math.max(8, Math.floor(entity.height * 0.72));
            return {
                x: entity.pos.x + (entity.width - w) / 2,
                y: entity.pos.y + (entity.height - h) / 2,
                width: w,
                height: h
            };
        }
        if (entity.variant === 'ENEMY_PLASMA_RING') {
            const w = Math.max(8, Math.floor(entity.width * 0.78));
            const h = Math.max(6, Math.floor(entity.height * 0.70));
            return {
                x: entity.pos.x + (entity.width - w) / 2,
                y: entity.pos.y + (entity.height - h) / 2,
                width: w,
                height: h
            };
        }
        if (entity.variant === 'PLAYER_MISSILE' || entity.variant === 'UFO_BEAM') {
            reductionX = 0.0;
            reductionY = 0.0;
        } else {
            return {
                x: entity.pos.x + 2,
                y: entity.pos.y + 2,
                width: Math.max(1, entity.width - 4),
                height: Math.max(1, entity.height - 4)
            };
        }
    }
    // 4. POWERUPS & OTHERS (Default AABB)
    else {
        return {
            x: entity.pos.x,
            y: entity.pos.y,
            width: entity.width,
            height: entity.height
        };
    }

    const rw = entity.width * reductionX;
    const rh = entity.height * reductionY;

    return {
        x: entity.pos.x + rw / 2,
        y: entity.pos.y + rh / 2,
        width: entity.width - rw,
        height: entity.height - rh
    };
};

export const checkCollision = (ent1: any, ent2: any) => {
    const b1 = getHitbox(ent1);
    const b2 = getHitbox(ent2);
    return (
        b1.x < b2.x + b2.width &&
        b1.x + b1.width > b2.x &&
        b1.y < b2.y + b2.height &&
        b1.y + b1.height > b2.y
    );
};
