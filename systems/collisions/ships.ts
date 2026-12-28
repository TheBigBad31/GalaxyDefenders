
import { CollisionContext } from './types';
import { checkCollision } from './utils';
import { AlienType, Alien } from '../../types';
import { isSupremeBoss } from '../aliens/bossModules';

const HEAVY_RAM_IMMUNE_TYPES = new Set<AlienType>([
    AlienType.MOTHERSHIP,
    AlienType.ARTILLERY,
    AlienType.MINI_DREADNOUGHT,
]);

export const handleShipCollisions = (ctx: CollisionContext) => {
    const { player, handleAlienHit, handlePlayerHit, createExplosion, grid } = ctx;

    if (!player.active) return;

    // OPTIMIZATION: Retrieve aliens near the player from the grid
    const nearbyAliens = grid.retrieve(player);

    for (let i = 0; i < nearbyAliens.length; i++) {
        const alien = nearbyAliens[i] as Alien;
        if (!alien.active) continue;
        if (alien.returnTimer && alien.returnTimer > 0) continue;

        if (checkCollision(alien, player)) {
            if (isSupremeBoss(alien.type) || HEAVY_RAM_IMMUNE_TYPES.has(alien.type)) {
                // Bosses & mini-bosses take heavy collision damage instead of being insta-killed
                handleAlienHit(alien, 20);
            } else {
                // Standard enemies are destroyed on impact
                alien.hp = 0;
                handleAlienHit(alien, 1);
            }
            
            // Damage Player
            const damageSource = alien.type === AlienType.KAMIKAZE ? 'KAMIKAZE_COLLISION' : 'DEFAULT_COLLISION';
            handlePlayerHit(damageSource);

            // FX
            createExplosion(
                (alien.pos.x + player.pos.x) / 2, 
                (alien.pos.y + player.pos.y) / 2, 
                '#ff8800', 
                'LARGE'
            );
        }
    }
};
