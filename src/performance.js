import { PERFORMANCE } from './constants.js';

export class PerformanceMonitor {
    constructor() {
        this.fps = 0;
        this.frameCount = 0;
        this.lastTime = performance.now();
        this.fpsElement = null;
        this.frameStartTime = 0;
        this.renderTime = 0;
        this.controlsTime = 0;
    }

    init() {
        this.fpsElement = document.getElementById('fps-counter');
    }

    startFrame() {
        this.frameStartTime = performance.now();
    }

    updateControls(controlsStart) {
        this.controlsTime = performance.now() - controlsStart;
    }

    updateFPS() {
        this.frameCount++;
        const currentTime = performance.now();
        const deltaTime = currentTime - this.lastTime;
        
        if (deltaTime >= PERFORMANCE.UPDATE_INTERVAL) { // Update FPS every second
            this.fps = Math.round((this.frameCount * 1000) / deltaTime);
            this.frameCount = 0;
            this.lastTime = currentTime;
        }
    }

    updateRenderTime() {
        this.renderTime = performance.now() - this.frameStartTime;
    }

    displayStats(distance) {
        if (this.fpsElement) {
            const distanceText = distance ? distance.toFixed(1) : 'N/A';
            this.fpsElement.textContent = `FPS: ${this.fps} | Render: ${this.renderTime.toFixed(1)}ms | Controls: ${this.controlsTime.toFixed(1)}ms | Dist: ${distanceText}`;
            
            // Color code FPS for quick visual feedback
            if (this.fps >= PERFORMANCE.FPS_THRESHOLDS.GOOD) {
                this.fpsElement.style.color = PERFORMANCE.FPS_COLORS.GOOD; // Green for good FPS
            } else if (this.fps >= PERFORMANCE.FPS_THRESHOLDS.MODERATE) {
                this.fpsElement.style.color = PERFORMANCE.FPS_COLORS.MODERATE; // Yellow for moderate FPS
            } else {
                this.fpsElement.style.color = PERFORMANCE.FPS_COLORS.LOW; // Red for low FPS
            }
        }
    }
}
