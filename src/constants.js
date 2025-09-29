// Configuration constants for the ground map application
// All magic numbers have been extracted into this centralized configuration file

export const CAMERA = {
    FOV: 35,
    NEAR: 0.1,
    FAR: 100,
    INITIAL_POSITION: { x: -10, y: 8, z: -2.2 }
};

export const LIGHTING = {
    AMBIENT: {
        COLOR: 0x404040,
        INTENSITY: 0.3
    },
    DIRECTIONAL: {
        COLOR: '#ffffff',
        INTENSITY: 2,
        POSITION_1: { x: 6.25, y: 3, z: 4 },
        POSITION_2: { x: -6.25, y: -3, z: -4 }
    }
};

export const TERRAIN = {
    GEOMETRY: {
        WIDTH: 10,
        HEIGHT: 10,
        SEGMENTS: 500
    },
    MATERIAL: {
        METALNESS: 0,
        ROUGHNESS: 0.5,
        COLOR: '#6B5B47',
        OPACITY: 0.75
    },
    NOISE: {
        ITERATIONS: 2,
        POSITION_FREQUENCY: 0.1,
        WARP_FREQUENCY: 20,
        WARP_STRENGTH: 0.3,
        STRENGTH: 10,
        NORMAL_LOOKUP_SHIFT: 0.01,
        MIN_HEIGHT: -2,
        MAX_HEIGHT: 6
    }
};

export const MODEL = {
    COPPER_ORE: {
        SCALE: 0.075,
        POSITION: { x: -3, y: 0, z: -3 },
        OPACITY: 0.7,
        HIGH_DETAIL: {
            ENV_MAP_INTENSITY: 0.5,
            ROUGHNESS: 0.8,
            METALNESS: 0.2
        },
        LOW_DETAIL: {
            ENV_MAP_INTENSITY: 0.2,
            ROUGHNESS: 0.9,
            METALNESS: 0.1
        }
    },
    DRACO: {
        DECODER_PATH: 'https://www.gstatic.com/draco/versioned/decoders/1.5.6/',
        WORKER_LIMIT: 1
    }
};

export const UI = {
    GRID: {
        SIZE: 30,
        DIVISIONS: 60,
        COLOR_1: 0x888888,
        COLOR_2: 0x444444,
        OPACITY: 0.8
    },
    COMPASS: {
        SIZE: 120,
        POSITION: { bottom: '20px', right: '20px' },
        NEEDLE: {
            WIDTH: 4,
            HEIGHT: 40
        },
        CENTER_DOT: {
            SIZE: 8
        }
    },
    LEGEND: {
        WIDTH: 280,
        POSITION: { top: '50%', left: '20px' }
    }
};

export const PERFORMANCE = {
    FPS_THRESHOLDS: {
        GOOD: 60,
        MODERATE: 30
    },
    FPS_COLORS: {
        GOOD: '#00ff00',
        MODERATE: '#ffff00',
        LOW: '#ff0000'
    },
    UPDATE_INTERVAL: 1000
};

export const SCENE = {
    BACKGROUND_COLOR: 0x201919
};

export const CONTROLS = {
    MAX_POLAR_ANGLE: Math.PI,
    TARGET_Y: -0.5,
    MIN_DISTANCE: 0.1,
    MAX_DISTANCE: 50
};
