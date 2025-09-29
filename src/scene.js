import * as THREE from 'three/webgpu';
import { WebGLRenderer } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA, LIGHTING, CONTROLS, SCENE, UI } from './constants.js';

export class SceneManager {
    constructor() {
        this.camera = null;
        this.scene = null;
        this.renderer = null;
        this.controls = null;
    }

    init() {
        console.log('Initializing scene...');
        this.camera = new THREE.PerspectiveCamera(
            CAMERA.FOV, 
            window.innerWidth / window.innerHeight, 
            CAMERA.NEAR, 
            CAMERA.FAR
        );
        this.camera.position.set(
            CAMERA.INITIAL_POSITION.x, 
            CAMERA.INITIAL_POSITION.y, 
            CAMERA.INITIAL_POSITION.z
        );
        console.log('Camera position:', this.camera.position);

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(SCENE.BACKGROUND_COLOR);
        console.log('Scene background color:', this.scene.background);

        this.setupLighting();
        this.setupRenderer();
        this.setupControls();
        this.createGridHelper();

        console.log('Scene initialization complete');
        return {
            camera: this.camera,
            scene: this.scene,
            renderer: this.renderer,
            controls: this.controls
        };
    }

    setupLighting() {
        // Add ambient lighting for better illumination
        const ambientLight = new THREE.AmbientLight(
            LIGHTING.AMBIENT.COLOR, 
            LIGHTING.AMBIENT.INTENSITY
        );
        this.scene.add(ambientLight);

        // Directional lights
        const directionalLight1 = new THREE.DirectionalLight(
            LIGHTING.DIRECTIONAL.COLOR, 
            LIGHTING.DIRECTIONAL.INTENSITY
        );
        directionalLight1.position.set(
            LIGHTING.DIRECTIONAL.POSITION_1.x, 
            LIGHTING.DIRECTIONAL.POSITION_1.y, 
            LIGHTING.DIRECTIONAL.POSITION_1.z
        );
        directionalLight1.castShadow = false;

        const directionalLight2 = new THREE.DirectionalLight(
            LIGHTING.DIRECTIONAL.COLOR, 
            LIGHTING.DIRECTIONAL.INTENSITY
        );
        directionalLight2.position.set(
            LIGHTING.DIRECTIONAL.POSITION_2.x, 
            LIGHTING.DIRECTIONAL.POSITION_2.y, 
            LIGHTING.DIRECTIONAL.POSITION_2.z
        );
        directionalLight2.castShadow = false;

        this.scene.add(directionalLight1, directionalLight2);
    }

    setupRenderer() {
        try {
            console.log('Setting up WebGPU renderer...');
            this.renderer = new THREE.WebGPURenderer({ antialias: false });
            this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
            this.renderer.shadowMap.enabled = false;
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
            this.renderer.setSize(window.innerWidth, window.innerHeight);
            document.body.appendChild(this.renderer.domElement);
            console.log('WebGPU renderer setup complete');
        } catch (error) {
            console.error('WebGPU renderer failed, falling back to WebGL:', error);
            this.renderer = new WebGLRenderer({ antialias: false });
            this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
            this.renderer.shadowMap.enabled = false;
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
            this.renderer.setSize(window.innerWidth, window.innerHeight);
            document.body.appendChild(this.renderer.domElement);
            console.log('WebGL renderer setup complete');
        }
    }

    setupControls() {
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.maxPolarAngle = CONTROLS.MAX_POLAR_ANGLE;
        this.controls.target.y = CONTROLS.TARGET_Y;
        this.controls.enableDamping = true;
        this.controls.minDistance = CONTROLS.MIN_DISTANCE;
        this.controls.maxDistance = CONTROLS.MAX_DISTANCE;
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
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

    update() {
        this.controls.update();
    }

    render() {
        try {
            this.renderer.render(this.scene, this.camera);
        } catch (error) {
            console.error('Render error:', error);
        }
    }
}
