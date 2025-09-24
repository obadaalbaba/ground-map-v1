import { SceneManager } from './scene.js';
import { TerrainManager } from './terrain.js';
import { ModelManager } from './model.js';
import { UIManager } from './ui.js';
import { PerformanceMonitor } from './performance.js';

class GroundMapApp {
    constructor() {
        this.sceneManager = new SceneManager();
        this.terrainManager = null;
        this.modelManager = null;
        this.uiManager = new UIManager();
        this.performanceMonitor = new PerformanceMonitor();
        this.params = null;
    }

    async init() {
        try {
            console.log('Initializing GroundMapApp...');
            
            // Initialize scene
            const { camera, scene, renderer, controls } = this.sceneManager.init();
            console.log('Scene initialized:', { camera, scene, renderer, controls });
            
            // Initialize terrain
            this.terrainManager = new TerrainManager(scene);
            this.terrainManager.create();
            console.log('Terrain created');
            
            // Initialize model manager
            this.modelManager = new ModelManager(scene);
            this.modelManager.init();
            console.log('Model manager initialized');
            
            // Initialize UI
            this.params = this.uiManager.init(this.terrainManager, this.modelManager);
            console.log('UI initialized with params:', this.params);
            
            // Initialize performance monitoring
            this.performanceMonitor.init();
            console.log('Performance monitor initialized');
            
            // Set up event listeners
            window.addEventListener('resize', () => this.sceneManager.onWindowResize());
            
            // Start animation loop
            console.log('Starting animation loop...');
            this.animate();
        } catch (error) {
            console.error('Error during initialization:', error);
        }
    }

    animate() {
        try {
            this.performanceMonitor.startFrame();
            
            const controlsStart = performance.now();
            this.sceneManager.update();
            this.performanceMonitor.updateControls(controlsStart);

            // Update LOD
            if (this.modelManager) {
                this.modelManager.updateLOD(this.sceneManager.camera, this.params);
            }

            // Update compass
            if (this.uiManager) {
                this.uiManager.updateCompass(this.sceneManager.camera);
            }

            // Update performance stats
            this.performanceMonitor.updateFPS();
            this.performanceMonitor.updateRenderTime();
            
            const distance = this.modelManager ? this.modelManager.getDistance(this.sceneManager.camera) : 0;
            this.performanceMonitor.displayStats(distance);

            // Render
            this.sceneManager.render();

            // Continue animation loop
            this.sceneManager.renderer.setAnimationLoop(() => this.animate());
        } catch (error) {
            console.error('Error in animate loop:', error);
        }
    }
}

// Initialize the application
const app = new GroundMapApp();
app.init();
