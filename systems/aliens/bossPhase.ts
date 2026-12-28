import { Alien, BossPhase, SoundType } from '../../types';

export const PHASE_2_THRESHOLD = 0.65;
export const PHASE_3_THRESHOLD = 0.30;

export function getBossPhase(alien: Alien): BossPhase {
    if (alien.maxHp <= 0) return 1;
    const ratio = alien.hp / alien.maxHp;
    if (ratio <= PHASE_3_THRESHOLD) return 3;
    if (ratio <= PHASE_2_THRESHOLD) return 2;
    return 1;
}

export function isBossPhase2(alien: Alien): boolean {
    return getBossPhase(alien) >= 2;
}

export function checkBossPhaseTransition(
    alien: Alien,
    createExplosion?: (
        x: number,
        y: number,
        color: string,
        intensity: 'SMALL' | 'MEDIUM' | 'LARGE' | 'MASSIVE'
    ) => void,
    playSound?: (type: SoundType) => void,
    _currentLevel = 1
): BossPhase | null {
    const currentPhase: BossPhase = alien.bossPhase ?? 1;
    const targetPhase = getBossPhase(alien);

    if (targetPhase > currentPhase) {
        alien.bossPhase = targetPhase;
        alien.phaseTransitionTimer = 30;

        const cx = alien.pos.x + alien.width / 2;
        const cy = alien.pos.y + alien.height / 2;

        if (targetPhase === 3) {
            createExplosion?.(cx, cy, '#ef4444', 'MASSIVE');
            playSound?.('BOSS_SPAWN');
        } else {
            createExplosion?.(cx, cy, '#f59e0b', 'MASSIVE');
            playSound?.('EXPLOSION');
        }

        return targetPhase;
    }

    return null;
}
