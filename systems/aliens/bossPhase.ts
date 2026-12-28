import { Alien, SoundType } from '../../types';

export function isBossPhase2(alien: Alien, threshold = 0.5): boolean {
    return alien.maxHp > 0 && alien.hp <= alien.maxHp * threshold;
}

export function checkBossPhaseTransition(
    alien: Alien,
    createExplosion?: (x: number, y: number, color: string, intensity: 'SMALL' | 'MEDIUM' | 'LARGE' | 'MASSIVE') => void,
    playSound?: (type: SoundType) => void,
    currentLevel = 1
): boolean {
    const threshold = currentLevel >= 4 ? 0.55 : 0.5;
    if (alien.bossPhase !== 2 && isBossPhase2(alien, threshold)) {
        alien.bossPhase = 2;
        if (createExplosion) {
            createExplosion(
                alien.pos.x + alien.width / 2,
                alien.pos.y + alien.height / 2,
                '#f43f5e',
                'MASSIVE'
            );
        }
        playSound?.('EXPLOSION');
        return true;
    }
    return false;
}
