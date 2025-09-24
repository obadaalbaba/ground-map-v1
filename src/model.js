import * as THREE from 'three/webgpu';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MODEL } from './constants.js';

export class ModelManager {
    constructor(scene) {
        this.scene = scene;
        this.copperOreModel = null;
        this.copperOreModelHigh = null;
        this.copperOreModelLow = null;
        this.loadingScreen = null;
    }

    init() {
        this.loadingScreen = document.getElementById('loading-screen');
        this.setupLoaders();
    }

    setupLoaders() {
        // Setup DRACOLoader and GLTFLoader for compressed models
        const dracoLoader = new DRACOLoader();
        dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
        dracoLoader.setWorkerLimit(1);

        const gltfLoader = new GLTFLoader();
        gltfLoader.setDRACOLoader(dracoLoader);

        this.loadCopperOreModel(gltfLoader);
    }

    loadCopperOreModel(gltfLoader) {
        gltfLoader.load('../bin/copper_ore_bodies-processed.glb', (gltf) => {
            this.createLODModels(gltf);
            this.hideLoadingScreen();
        }, undefined, (error) => {
            console.error('Error loading copper ore bodies model:', error);
            this.hideLoadingScreen();
        });
    }

    createLODModels(gltf) {
        // Create high detail version
        this.copperOreModelHigh = gltf.scene.clone();
        this.copperOreModelHigh.position.set(
            MODEL.COPPER_ORE.POSITION.x, 
            MODEL.COPPER_ORE.POSITION.y, 
            MODEL.COPPER_ORE.POSITION.z
        );
        this.copperOreModelHigh.scale.setScalar(MODEL.COPPER_ORE.SCALE);
        this.copperOreModelHigh.userData.isCopperOre = true;
        this.copperOreModelHigh.userData.lodLevel = 'high';
        
        // Create low detail version (simplified)
        this.copperOreModelLow = gltf.scene.clone();
        this.copperOreModelLow.position.set(
            MODEL.COPPER_ORE.POSITION.x, 
            MODEL.COPPER_ORE.POSITION.y, 
            MODEL.COPPER_ORE.POSITION.z
        );
        this.copperOreModelLow.scale.setScalar(MODEL.COPPER_ORE.SCALE);
        this.copperOreModelLow.userData.isCopperOre = true;
        this.copperOreModelLow.userData.lodLevel = 'low';
        
        // Optimize both versions
        this.optimizeModels();
        
        // Start with high detail version
        this.copperOreModel = this.copperOreModelHigh;
        this.scene.add(this.copperOreModel);
        
        console.log('Copper ore bodies model loaded with LOD levels');
    }

    optimizeModels() {
        [this.copperOreModelHigh, this.copperOreModelLow].forEach((model, index) => {
            const isHighDetail = index === 0;
            
            model.traverse((child) => {
                if (child.isMesh) {
                    if (child.geometry) {
                        child.geometry.computeBoundingSphere();
                        
                        // Simplify geometry for low detail version
                        if (!isHighDetail) {
                            this.simplifyGeometry(child.geometry);
                        }
                    }
                    
                    // Optimize material
                    if (child.material) {
                        this.optimizeMaterial(child, isHighDetail);
                    }
                    
                    child.frustumCulled = true;
                }
            });
        });
    }

    simplifyGeometry(geometry) {
        if (geometry.attributes.position) {
            const positions = geometry.attributes.position.array;
            const newPositions = new Float32Array(positions.length);
            
            // Decimate geometry by skipping every other vertex
            for (let i = 0; i < positions.length; i += 6) { // Skip every other vertex
                newPositions[i] = positions[i];
                newPositions[i + 1] = positions[i + 1];
                newPositions[i + 2] = positions[i + 2];
                if (i + 3 < positions.length) {
                    newPositions[i + 3] = positions[i + 3];
                    newPositions[i + 4] = positions[i + 4];
                    newPositions[i + 5] = positions[i + 5];
                }
            }
            
            geometry.setAttribute('position', new THREE.BufferAttribute(newPositions, 3));
            geometry.computeVertexNormals();
        }
    }

    optimizeMaterial(child, isHighDetail) {
        child.material.transparent = true;
        child.material.opacity = MODEL.COPPER_ORE.OPACITY;
        
        if (isHighDetail) {
            // High detail material
            child.material.envMapIntensity = MODEL.COPPER_ORE.HIGH_DETAIL.ENV_MAP_INTENSITY;
            child.material.roughness = MODEL.COPPER_ORE.HIGH_DETAIL.ROUGHNESS;
            child.material.metalness = MODEL.COPPER_ORE.HIGH_DETAIL.METALNESS;
        } else {
            // Low detail material (simpler)
            child.material.envMapIntensity = MODEL.COPPER_ORE.LOW_DETAIL.ENV_MAP_INTENSITY;
            child.material.roughness = MODEL.COPPER_ORE.LOW_DETAIL.ROUGHNESS;
            child.material.metalness = MODEL.COPPER_ORE.LOW_DETAIL.METALNESS;
        }
        
        child.castShadow = false;
        child.receiveShadow = false;
    }

    updateLOD(camera, params) {
        if (this.copperOreModel && params.enableLOD && this.copperOreModelHigh && this.copperOreModelLow) {
            const distance = camera.position.distanceTo(this.copperOreModel.position);
            const useHighDetail = distance < params.lodDistance;
            const targetModel = useHighDetail ? this.copperOreModelHigh : this.copperOreModelLow;
            
            // Switch models if needed
            if (this.copperOreModel !== targetModel) {
                // Remove current model
                this.scene.remove(this.copperOreModel);
                
                // Add target model
                this.copperOreModel = targetModel;
                this.scene.add(this.copperOreModel);
                
                console.log(`LOD: Switched to ${useHighDetail ? 'HIGH' : 'LOW'} detail at distance ${distance.toFixed(1)}`);
            }
        }
    }

    toggleVisibility(show) {
        this.scene.traverse((child) => {
            if (child.userData && child.userData.isCopperOre) {
                child.visible = show;
            }
        });
    }

    getDistance(camera) {
        return this.copperOreModel ? camera.position.distanceTo(this.copperOreModel.position) : 0;
    }

    hideLoadingScreen() {
        if (this.loadingScreen) {
            this.loadingScreen.classList.add('hidden');
            // Remove the loading screen from DOM after animation completes
            setTimeout(() => {
                if (this.loadingScreen && this.loadingScreen.parentNode) {
                    this.loadingScreen.parentNode.removeChild(this.loadingScreen);
                }
            }, 500); // Match the CSS transition duration
        }
    }
}
