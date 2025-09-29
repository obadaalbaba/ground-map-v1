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

        this.material.colorNode = color(TERRAIN.MATERIAL.COLOR); // Brown color from constants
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

    setPosition(y) {
        if (this.terrain) {
            this.terrain.position.y = y;
            console.log('Terrain position set to y:', y);
        }
    }
}
