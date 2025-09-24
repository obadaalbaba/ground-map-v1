import * as THREE from 'three/webgpu';
import { 
    mx_noise_float, 
    color, 
    cross, 
    float, 
    transformNormalToView, 
    positionLocal, 
    sign, 
    Fn, 
    varying, 
    vec3, 
    Loop, 
    smoothstep 
} from 'three/tsl';
import { TERRAIN, UI } from './constants.js';

export class TerrainManager {
    constructor(scene) {
        this.scene = scene;
        this.terrain = null;
        this.material = null;
    }

    create() {
        console.log('Creating terrain...');
        this.material = new THREE.MeshStandardNodeMaterial({
            metalness: TERRAIN.MATERIAL.METALNESS,
            roughness: TERRAIN.MATERIAL.ROUGHNESS,
            color: TERRAIN.MATERIAL.COLOR
        });
        this.material.side = THREE.DoubleSide;
        this.material.transparent = true;
        this.material.opacity = TERRAIN.MATERIAL.OPACITY;

        console.log('Setting up terrain material...');
        this.setupTerrainMaterial();
        console.log('Creating terrain geometry...');
        this.createTerrainGeometry();
        console.log('Creating grid helper...');
        this.createGridHelper();
        console.log('Terrain created successfully');

        return this.terrain;
    }

    setupTerrainMaterial() {
        const noiseIterations = float(TERRAIN.NOISE.ITERATIONS);
        const positionFrequency = float(TERRAIN.NOISE.POSITION_FREQUENCY);
        const warpFrequency = float(TERRAIN.NOISE.WARP_FREQUENCY);
        const warpStrength = float(TERRAIN.NOISE.WARP_STRENGTH);
        const strength = float(TERRAIN.NOISE.STRENGTH);
        const normalLookUpShift = float(TERRAIN.NOISE.NORMAL_LOOKUP_SHIFT);
        const minHeight = float(TERRAIN.NOISE.MIN_HEIGHT);
        const maxHeight = float(TERRAIN.NOISE.MAX_HEIGHT);

        const vNormal = varying(vec3());
        const vPosition = varying(vec3());

        const terrainElevation = Fn(([position]) => {
            const warpedPosition = position.toVar();
            warpedPosition.addAssign(
                mx_noise_float(
                    warpedPosition.mul(positionFrequency).mul(warpFrequency), 
                    1, 
                    0
                ).mul(warpStrength)
            );

            const elevation = float(0).toVar();
            Loop(
                { type: 'float', start: float(1), end: noiseIterations.toFloat(), condition: '<=' }, 
                ({ i }) => {
                    const noiseInput = warpedPosition
                        .mul(positionFrequency)
                        .mul(i.mul(2))
                        .add(i.mul(987));
                    const noise = mx_noise_float(noiseInput, 1, 0)
                        .div(i.add(1).mul(2));
                    elevation.addAssign(noise);
                }
            );

            const elevationSign = sign(elevation);
            elevation.assign(
                elevation.abs()
                    .pow(2)
                    .mul(elevationSign)
                    .mul(strength)
            );

            return elevation;
        });

        this.material.positionNode = Fn(() => {
            // neighbours positions
            const neighbourA = positionLocal.xyz
                .add(vec3(normalLookUpShift, 0.0, 0.0))
                .toVar();
            const neighbourB = positionLocal.xyz
                .add(vec3(0.0, 0.0, normalLookUpShift.negate()))
                .toVar();

            // elevations
            const position = positionLocal.xyz.toVar();
            const elevation = terrainElevation(positionLocal.xz);
            position.y.addAssign(elevation);

            neighbourA.y.addAssign(terrainElevation(neighbourA.xz));
            neighbourB.y.addAssign(terrainElevation(neighbourB.xz));

            // compute normal
            const toA = neighbourA.sub(position).normalize();
            const toB = neighbourB.sub(position).normalize();
            vNormal.assign(cross(toA, toB));

            // varyings
            vPosition.assign(position);

            return position;
        })();

        this.material.normalNode = transformNormalToView(vNormal);

        this.material.colorNode = Fn(() => {
            // Normalize height to 0..1 between minHeight and maxHeight
            const t = vPosition.y
                .sub(minHeight)
                .div(maxHeight.sub(minHeight))
                .clamp(0.0, 1.0);

            // Multi-stop gradient resembling common elevation ramps
            const c0 = color('#2c7bb6'); // blue
            const c1 = color('#abd9e9'); // cyan
            const c2 = color('#ffffbf'); // yellow
            const c3 = color('#fdae61'); // orange
            const c4 = color('#d7191c'); // red

            // Progressive mixing with smooth transitions across stops
            const m01 = smoothstep(0.0, 0.25, t);
            const m12 = smoothstep(0.25, 0.5, t);
            const m23 = smoothstep(0.5, 0.75, t);
            const m34 = smoothstep(0.75, 1.0, t);

            const col01 = m01.mix(c0, c1);
            const col12 = m12.mix(col01, c2);
            const col23 = m23.mix(col12, c3);
            const finalColor = m34.mix(col23, c4);

            return finalColor;
        })();
    }

    createTerrainGeometry() {
        console.log('Creating terrain geometry with dimensions:', TERRAIN.GEOMETRY.WIDTH, TERRAIN.GEOMETRY.HEIGHT);
        const geometry = new THREE.PlaneGeometry(
            TERRAIN.GEOMETRY.WIDTH, 
            TERRAIN.GEOMETRY.HEIGHT, 
            TERRAIN.GEOMETRY.SEGMENTS, 
            TERRAIN.GEOMETRY.SEGMENTS
        );
        geometry.deleteAttribute('uv');
        geometry.deleteAttribute('normal');
        geometry.rotateX(-Math.PI * 0.5);

        this.terrain = new THREE.Mesh(geometry, this.material);
        this.terrain.receiveShadow = false;
        this.terrain.castShadow = false;
        this.scene.add(this.terrain);
        console.log('Terrain mesh added to scene:', this.terrain);
    }

    createGridHelper() {
        // Grid helper on horizontal XZ plane (y = 0) — moderate size and contrast
        const grid = new THREE.GridHelper(
            UI.GRID.SIZE, 
            UI.GRID.DIVISIONS, 
            UI.GRID.COLOR_1, 
            UI.GRID.COLOR_2
        );
        grid.position.y = 0.0;
        grid.renderOrder = 1;
        
        const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
        for (const material of gridMaterials) {
            material.depthWrite = false;
            material.depthTest = true;
            material.transparent = true;
            material.opacity = UI.GRID.OPACITY;
        }
        
        this.scene.add(grid);
    }

    setPosition(y) {
        if (this.terrain) {
            this.terrain.position.y = y;
            console.log('Terrain position set to y:', y);
        }
    }
}
