import * as THREE from 'three/webgpu';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { UI } from './constants.js';

export class UIManager {
    constructor() {
        this.compass = null;
        this.compassElement = null;
        this.legendElement = null;
        this.gui = null;
        this.params = {
            terrainOffset: 2.0,
            showCopperOre: true,
            lodDistance: 12.0,
            enableLOD: true,
            showCompass: true,
            showLegend: true
        };
    }

    init(terrainManager, modelManager) {
        this.createGUI(terrainManager, modelManager);
        this.createCompass2D();
        this.createColorLegend();
        
        // Set initial terrain position
        terrainManager.setPosition(this.params.terrainOffset);
        
        return this.params;
    }

    createGUI(terrainManager, modelManager) {
        this.gui = new GUI();
        
        this.gui.add(this.params, 'terrainOffset', 0, 5, 0.1)
            .name('Terrain Y')
            .onChange((v) => {
                terrainManager.setPosition(v);
            });
            
        this.gui.add(this.params, 'showCopperOre')
            .name('Show Copper Ore')
            .onChange((show) => {
                modelManager.toggleVisibility(show);
            });
            
        this.gui.add(this.params, 'enableLOD')
            .name('Enable LOD');
            
        this.gui.add(this.params, 'lodDistance', 1, 20, 0.5)
            .name('LOD Distance');
            
        this.gui.add(this.params, 'showCompass')
            .name('Show Compass')
            .onChange((show) => {
                if (this.compassElement) {
                    this.compassElement.style.display = show ? 'flex' : 'none';
                }
            });
            
        this.gui.add(this.params, 'showLegend')
            .name('Show Legend')
            .onChange((show) => {
                if (this.legendElement) {
                    this.legendElement.style.display = show ? 'block' : 'none';
                }
            });
    }

    createCompass2D() {
        // Create compass HTML element
        this.compassElement = document.createElement('div');
        this.compassElement.id = 'compass';
        this.compassElement.style.cssText = `
            position: fixed;
            bottom: ${UI.COMPASS.POSITION.bottom};
            right: ${UI.COMPASS.POSITION.right};
            width: ${UI.COMPASS.SIZE}px;
            height: ${UI.COMPASS.SIZE}px;
            border-radius: 50%;
            background: radial-gradient(circle, #2a2a2a 0%, #1a1a1a 70%, #0a0a0a 100%);
            border: 3px solid #444;
            box-shadow: 0 0 20px rgba(0,0,0,0.8), inset 0 0 10px rgba(255,255,255,0.1);
            z-index: 1000;
            pointer-events: none;
            display: flex;
            align-items: center;
            justify-content: center;
            font-family: Arial, sans-serif;
            font-weight: bold;
            color: #ff0000;
            font-size: 18px;
            text-shadow: 0 0 5px rgba(255,0,0,0.8);
        `;
        
        // Create compass face with cardinal directions
        const compassFace = document.createElement('div');
        compassFace.style.cssText = `
            position: relative;
            width: 100%;
            height: 100%;
            border-radius: 50%;
            overflow: hidden;
        `;
        
        // Create direction markers
        const directions = [
            { name: 'N', angle: 0, color: '#ff0000' },
            { name: 'E', angle: 90, color: '#ffffff' },
            { name: 'S', angle: 180, color: '#ffffff' },
            { name: 'W', angle: 270, color: '#ffffff' }
        ];
        
        directions.forEach(dir => {
            const marker = document.createElement('div');
            marker.textContent = dir.name;
            marker.style.cssText = `
                position: absolute;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%) rotate(${dir.angle}deg) translateY(-45px) rotate(-${dir.angle}deg);
                color: ${dir.color};
                font-size: ${dir.name === 'N' ? '16px' : '12px'};
                font-weight: bold;
                text-shadow: 0 0 3px currentColor;
                pointer-events: none;
            `;
            compassFace.appendChild(marker);
        });
        
        // Create compass needle
        const needle = document.createElement('div');
        needle.style.cssText = `
            position: absolute;
            top: 50%;
            left: 50%;
            width: ${UI.COMPASS.NEEDLE.WIDTH}px;
            height: ${UI.COMPASS.NEEDLE.HEIGHT}px;
            background: linear-gradient(to top, #ff0000, #ff4444);
            transform-origin: bottom center;
            transform: translate(-50%, -100%);
            border-radius: 2px;
            box-shadow: 0 0 5px rgba(255,0,0,0.6);
            z-index: 10;
        `;
        compassFace.appendChild(needle);
        
        // Create center dot
        const centerDot = document.createElement('div');
        centerDot.style.cssText = `
            position: absolute;
            top: 50%;
            left: 50%;
            width: ${UI.COMPASS.CENTER_DOT.SIZE}px;
            height: ${UI.COMPASS.CENTER_DOT.SIZE}px;
            background: #666;
            border-radius: 50%;
            transform: translate(-50%, -50%);
            z-index: 20;
            box-shadow: 0 0 3px rgba(0,0,0,0.8);
        `;
        compassFace.appendChild(centerDot);
        
        this.compassElement.appendChild(compassFace);
        document.body.appendChild(this.compassElement);
        
        this.compass = this.compassElement;
        console.log('2D Compass overlay created');
    }

    createColorLegend() {
        // Create legend HTML element
        this.legendElement = document.createElement('div');
        this.legendElement.id = 'color-legend';
        this.legendElement.style.cssText = `
            position: fixed;
            top: ${UI.LEGEND.POSITION.top};
            left: ${UI.LEGEND.POSITION.left};
            transform: translateY(-50%);
            width: ${UI.LEGEND.WIDTH}px;
            background: rgba(20, 20, 20, 0.9);
            border: 2px solid #444;
            border-radius: 8px;
            padding: 15px;
            z-index: 1000;
            font-family: Arial, sans-serif;
            color: #fff;
            box-shadow: 0 4px 20px rgba(0,0,0,0.6);
            backdrop-filter: blur(10px);
        `;
        
        // Create legend content
        const legendContent = document.createElement('div');
        legendContent.innerHTML = `
            <div style="margin-bottom: 10px;">
                <h3 style="margin: 0 0 15px 0; color: #fff; font-size: 18px; text-align: center; font-weight: bold;">COPPER GRADE</h3>
                <div style="display: flex; flex-direction: column; gap: 6px;">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <div style="width: 18px; height: 18px; background: #ff0000; border: 1px solid #666; border-radius: 2px;"></div>
                        <div style="display: flex; flex-direction: column;">
                            <span style="font-size: 13px; font-weight: bold; color: #fff;">>2% Cu</span>
                            <span style="font-size: 11px; color: #ccc;">Very Rich</span>
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <div style="width: 18px; height: 18px; background: #ff8800; border: 1px solid #666; border-radius: 2px;"></div>
                        <div style="display: flex; flex-direction: column;">
                            <span style="font-size: 13px; font-weight: bold; color: #fff;">1.5-2%</span>
                            <span style="font-size: 11px; color: #ccc;">Rich Ore</span>
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <div style="width: 18px; height: 18px; background: #ffff00; border: 1px solid #666; border-radius: 2px;"></div>
                        <div style="display: flex; flex-direction: column;">
                            <span style="font-size: 13px; font-weight: bold; color: #fff;">1-1.5%</span>
                            <span style="font-size: 11px; color: #ccc;">Economic</span>
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <div style="width: 18px; height: 18px; background: #00ff00; border: 1px solid #666; border-radius: 2px;"></div>
                        <div style="display: flex; flex-direction: column;">
                            <span style="font-size: 13px; font-weight: bold; color: #fff;">0.5-1%</span>
                            <span style="font-size: 11px; color: #ccc;">Marginal</span>
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <div style="width: 18px; height: 18px; background: #0088ff; border: 1px solid #666; border-radius: 2px;"></div>
                        <div style="display: flex; flex-direction: column;">
                            <span style="font-size: 13px; font-weight: bold; color: #fff;"><0.5%</span>
                            <span style="font-size: 11px; color: #ccc;">Waste</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        this.legendElement.appendChild(legendContent);
        document.body.appendChild(this.legendElement);
        
        console.log('Color legend overlay created');
    }

    updateCompass(camera) {
        if (this.compass && this.compassElement) {
            // Get camera's world direction (where it's looking)
            const cameraDirection = new THREE.Vector3();
            camera.getWorldDirection(cameraDirection);
            
            // Calculate the angle the camera is facing (in XZ plane)
            const angle = Math.atan2(cameraDirection.x, cameraDirection.z);
            
            // Convert to degrees and rotate the compass face
            const degrees = angle * (180 / Math.PI);
            
            // Rotate the compass face to show correct orientation
            const compassFace = this.compassElement.querySelector('div');
            if (compassFace) {
                compassFace.style.transform = `rotate(${degrees}deg)`;
            }
        }
    }
}
