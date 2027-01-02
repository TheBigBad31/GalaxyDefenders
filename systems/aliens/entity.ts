
import { Alien, AlienType, BossModule, BossPhase, MovementType } from '../../types';
import type { EntryTelegraph, PathState } from '../paths/types';
import { AlienUpdateContext } from './types';

// Classe de base abstraite pour tous les aliens
export abstract class AlienEntity implements Alien {
    id: string;
    pos: { x: number; y: number };
    width: number;
    height: number;
    color: string;
    active: boolean;
    type: AlienType;
    scoreValue: number;
    hp: number;
    maxHp: number;
    shieldHp?: number;
    movementType: MovementType;
    startX: number;
    baseY?: number;
    timeOffset: number;
    vy: number;
    burstRemaining?: number;
    burstTimer?: number;
    spawnTimer?: number;
    squadId?: string;
    vx?: number;
    phase?: 'PROTECT' | 'TRACKING' | 'TELEGRAPH' | 'LOCKED' | 'CHARGE';
    parentAlienId?: string;
    protectTimer?: number;
    lockedVector?: { x: number; y: number };
    lockedAngle?: number;
    hasFired?: boolean;
    returnTimer?: number;
    spiralAngle?: number;
    gatlingTimer?: number;
    isGatlingFiring?: boolean;
    fireCooldown?: number;
    telegraphTimer?: number;
    telegraphColor?: string;
    guaranteedDropCategory?: 'PRIMARY' | 'SECONDARY' | 'SUPPORT';
    sniperPhase?: 'AIMING' | 'LOCKED' | 'COOLDOWN';
    aimAngle?: number;
    sniperTimer?: number;
    ufoState?: 'PATROL' | 'CHARGE' | 'BEAM';
    beamTimer?: number;
    bossPhase?: BossPhase;
    modules?: BossModule[];
    phaseTransitionTimer?: number;
    hitFlashTimer?: number;
    pathState?: PathState;
    headingAngle?: number;
    entryTelegraph?: EntryTelegraph;

    constructor(props: Alien) {
        this.id = props.id;
        this.pos = { ...props.pos };
        this.width = props.width;
        this.height = props.height;
        this.color = props.color;
        this.active = props.active;
        this.type = props.type;
        this.scoreValue = props.scoreValue;
        this.hp = props.hp;
        this.maxHp = props.maxHp;
        this.shieldHp = props.shieldHp;
        this.movementType = props.movementType;
        this.startX = props.startX;
        this.baseY = props.baseY;
        this.timeOffset = props.timeOffset;
        this.vy = props.vy;
        this.burstRemaining = props.burstRemaining;
        this.burstTimer = props.burstTimer;
        this.spawnTimer = props.spawnTimer;
        this.squadId = props.squadId;
        this.vx = props.vx;
        this.phase = props.phase;
        this.parentAlienId = props.parentAlienId;
        this.protectTimer = props.protectTimer;
        this.lockedVector = props.lockedVector;
        this.lockedAngle = props.lockedAngle;
        this.hasFired = props.hasFired;
        this.returnTimer = props.returnTimer;
        
        // Copie des props spécifiques (Boss, Sniper, etc.)
        if (props.spiralAngle !== undefined) this.spiralAngle = props.spiralAngle;
        if (props.gatlingTimer !== undefined) this.gatlingTimer = props.gatlingTimer;
        if (props.isGatlingFiring !== undefined) this.isGatlingFiring = props.isGatlingFiring;
        if (props.fireCooldown !== undefined) this.fireCooldown = props.fireCooldown;
        if (props.telegraphTimer !== undefined) this.telegraphTimer = props.telegraphTimer;
        if (props.telegraphColor !== undefined) this.telegraphColor = props.telegraphColor;
        if (props.guaranteedDropCategory !== undefined) this.guaranteedDropCategory = props.guaranteedDropCategory;
        if (props.sniperPhase) this.sniperPhase = props.sniperPhase;
        if (props.sniperTimer !== undefined) this.sniperTimer = props.sniperTimer;
        if (props.aimAngle !== undefined) this.aimAngle = props.aimAngle;
        if (props.ufoState) this.ufoState = props.ufoState;
        if (props.beamTimer !== undefined) this.beamTimer = props.beamTimer;
        if (props.bossPhase !== undefined) this.bossPhase = props.bossPhase;
        if (props.modules !== undefined) this.modules = props.modules;
        if (props.phaseTransitionTimer !== undefined) this.phaseTransitionTimer = props.phaseTransitionTimer;
        if (props.hitFlashTimer !== undefined) this.hitFlashTimer = props.hitFlashTimer;
        if (props.pathState !== undefined) this.pathState = props.pathState;
        if (props.headingAngle !== undefined) this.headingAngle = props.headingAngle;
        if (props.entryTelegraph !== undefined) this.entryTelegraph = props.entryTelegraph;
    }

    // Méthode polymorphique principale
    abstract update(ctx: AlienUpdateContext): void;
}
