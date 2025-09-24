import * as THREE from 'three/webgpu';
import { mx_noise_float, color, cross, float, transformNormalToView, positionLocal, sign, Fn, varying, vec3, Loop, smoothstep } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CAMERA, LIGHTING, TERRAIN, MODEL, UI, PERFORMANCE, CONTROLS } from './constants.js';

let camera, scene, renderer, controls;

// FPS counter variables
let fps = 0;
let frameCount = 0;
let lastTime = performance.now();
let fpsElement;

// Performance monitoring
let frameStartTime = 0;
let renderTime = 0;
let controlsTime = 0;

// LOD variables
let copperOreModel = null;
let copperOreModelHigh = null;
let copperOreModelLow = null;

// Compass variables
let compass = null;
let compassGroup = null;
let compassElement = null;

// Legend variables
let legendElement = null;

// Loading screen variables
let loadingScreen = null;

// GUI parameters - moved to global scope
let params = {
    terrainOffset: 2.0,
    showCopperOre: true,
    lodDistance: 12.0,  // Better default distance
    enableLOD: true,
    showCompass: true,
    showLegend: true
};

init();

function init() {
    // Initialize loading screen
    loadingScreen = document.getElementById('loading-screen');

    camera = new THREE.PerspectiveCamera( CAMERA.FOV, window.innerWidth / window.innerHeight, CAMERA.NEAR, CAMERA.FAR );
    camera.position.set( CAMERA.INITIAL_POSITION.x, CAMERA.INITIAL_POSITION.y, CAMERA.INITIAL_POSITION.z );

    scene = new THREE.Scene();
    scene.background = new THREE.Color( 0x201919 );

    // Setup DRACOLoader and GLTFLoader for compressed models
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath( 'https://www.gstatic.com/draco/versioned/decoders/1.5.6/' );
    dracoLoader.setWorkerLimit( 1 );

    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader( dracoLoader );

    // Load copper ore bodies model - OPTIMIZED with proper LOD
    gltfLoader.load( '../bin/copper_ore_bodies-processed.glb', ( gltf ) => {
        // Create high detail version
        copperOreModelHigh = gltf.scene.clone();
        copperOreModelHigh.position.set( MODEL.COPPER_ORE.POSITION.x, MODEL.COPPER_ORE.POSITION.y, MODEL.COPPER_ORE.POSITION.z );
        copperOreModelHigh.scale.setScalar( MODEL.COPPER_ORE.SCALE );
        copperOreModelHigh.userData.isCopperOre = true;
        copperOreModelHigh.userData.lodLevel = 'high';
        
        // Create low detail version (simplified)
        copperOreModelLow = gltf.scene.clone();
        copperOreModelLow.position.set( MODEL.COPPER_ORE.POSITION.x, MODEL.COPPER_ORE.POSITION.y, MODEL.COPPER_ORE.POSITION.z );
        copperOreModelLow.scale.setScalar( MODEL.COPPER_ORE.SCALE );
        copperOreModelLow.userData.isCopperOre = true;
        copperOreModelLow.userData.lodLevel = 'low';
        
        // Optimize both versions
        [copperOreModelHigh, copperOreModelLow].forEach((model, index) => {
            const isHighDetail = index === 0;
            
            model.traverse( ( child ) => {
                if ( child.isMesh ) {
                    if (child.geometry) {
                        child.geometry.computeBoundingSphere();
                        
                        // Simplify geometry for low detail version
                        if (!isHighDetail) {
                            // Reduce geometry complexity for low LOD
                            const geometry = child.geometry;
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
                    }
                    
                    // Optimize material
                    if (child.material) {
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
                    
                    child.frustumCulled = true;
                }
            } );
        });
        
        // Start with high detail version
        copperOreModel = copperOreModelHigh;
        scene.add( copperOreModel );
        
        console.log( 'Copper ore bodies model loaded with LOD levels' );
        
        // Hide loading screen once model is loaded
        hideLoadingScreen();
    }, undefined, ( error ) => {
        console.error( 'Error loading copper ore bodies model:', error );
        // Hide loading screen even if there's an error
        hideLoadingScreen();
    } );

    // environment - HDR disabled due to file format issues
    
    // Use fallback environment directly
    scene.background = new THREE.Color( 0x201919 );
    scene.environment = null;
    
    // Add ambient lighting for better illumination
    const ambientLight = new THREE.AmbientLight( LIGHTING.AMBIENT.COLOR, LIGHTING.AMBIENT.INTENSITY );
    scene.add( ambientLight );

    // lights

    const directionalLight1 = new THREE.DirectionalLight( LIGHTING.DIRECTIONAL.COLOR, LIGHTING.DIRECTIONAL.INTENSITY );
    directionalLight1.position.set( LIGHTING.DIRECTIONAL.POSITION_1.x, LIGHTING.DIRECTIONAL.POSITION_1.y, LIGHTING.DIRECTIONAL.POSITION_1.z );
	directionalLight1.castShadow = false;
    const directionalLight2 = new THREE.DirectionalLight( LIGHTING.DIRECTIONAL.COLOR, LIGHTING.DIRECTIONAL.INTENSITY );
    directionalLight2.position.set( LIGHTING.DIRECTIONAL.POSITION_2.x, LIGHTING.DIRECTIONAL.POSITION_2.y, LIGHTING.DIRECTIONAL.POSITION_2.z );
	directionalLight2.castShadow = false;
    scene.add( directionalLight1, directionalLight2 );

    // terrain

    const material = new THREE.MeshStandardNodeMaterial( {
        metalness: TERRAIN.MATERIAL.METALNESS,
        roughness: TERRAIN.MATERIAL.ROUGHNESS,
        color: TERRAIN.MATERIAL.COLOR
    } );
	material.side = THREE.DoubleSide;
	material.transparent = true;
	material.opacity = TERRAIN.MATERIAL.OPACITY;

    const noiseIterations = float( TERRAIN.NOISE.ITERATIONS );
    const positionFrequency = float( TERRAIN.NOISE.POSITION_FREQUENCY );
    const warpFrequency = float( TERRAIN.NOISE.WARP_FREQUENCY );
    const warpStrength = float( TERRAIN.NOISE.WARP_STRENGTH );
    const strength = float( TERRAIN.NOISE.STRENGTH );
    const normalLookUpShift = float( TERRAIN.NOISE.NORMAL_LOOKUP_SHIFT );
    const minHeight = float( TERRAIN.NOISE.MIN_HEIGHT );
    const maxHeight = float( TERRAIN.NOISE.MAX_HEIGHT );

    const vNormal = varying( vec3() );
    const vPosition = varying( vec3() );

    const terrainElevation = Fn( ( [ position ] ) => {

        const warpedPosition = position.toVar();
        warpedPosition.addAssign( mx_noise_float( warpedPosition.mul( positionFrequency ).mul( warpFrequency ), 1, 0 ).mul( warpStrength ) );

        const elevation = float( 0 ).toVar();
        Loop( { type: 'float', start: float( 1 ), end: noiseIterations.toFloat(), condition: '<=' }, ( { i } ) => {

            const noiseInput = warpedPosition.mul( positionFrequency ).mul( i.mul( 2 ) ).add( i.mul( 987 ) );
            const noise = mx_noise_float( noiseInput, 1, 0 ).div( i.add( 1 ).mul( 2 ) );
            elevation.addAssign( noise );

        } );

        const elevationSign = sign( elevation );
        elevation.assign( elevation.abs().pow( 2 ).mul( elevationSign ).mul( strength ) );

        return elevation;

    } );

    material.positionNode = Fn( () => {

        // neighbours positions

        const neighbourA = positionLocal.xyz.add( vec3( normalLookUpShift, 0.0, 0.0 ) ).toVar();
        const neighbourB = positionLocal.xyz.add( vec3( 0.0, 0.0, normalLookUpShift.negate() ) ).toVar();

        // elevations

        const position = positionLocal.xyz.toVar();
        const elevation = terrainElevation( positionLocal.xz );
        position.y.addAssign( elevation );

        neighbourA.y.addAssign( terrainElevation( neighbourA.xz ) );
        neighbourB.y.addAssign( terrainElevation( neighbourB.xz ) );

        // compute normal

        const toA = neighbourA.sub( position ).normalize();
        const toB = neighbourB.sub( position ).normalize();
        vNormal.assign( cross( toA, toB ) );

        // varyings

        vPosition.assign( position );

        return position;

    } )();

    material.normalNode = transformNormalToView( vNormal );

    material.colorNode = Fn( () => {

        // Normalize height to 0..1 between minHeight and maxHeight
        const t = vPosition.y.sub( minHeight ).div( maxHeight.sub( minHeight ) ).clamp( 0.0, 1.0 );

        // Multi-stop gradient resembling common elevation ramps
        const c0 = color( '#2c7bb6' ); // blue
        const c1 = color( '#abd9e9' ); // cyan
        const c2 = color( '#ffffbf' ); // yellow
        const c3 = color( '#fdae61' ); // orange
        const c4 = color( '#d7191c' ); // red

        // Progressive mixing with smooth transitions across stops
        const m01 = smoothstep( 0.0, 0.25, t );
        const m12 = smoothstep( 0.25, 0.5, t );
        const m23 = smoothstep( 0.5, 0.75, t );
        const m34 = smoothstep( 0.75, 1.0, t );

        const col01 = m01.mix( c0, c1 );
        const col12 = m12.mix( col01, c2 );
        const col23 = m23.mix( col12, c3 );
        const finalColor = m34.mix( col23, c4 );

        return finalColor;

    } )();

    const geometry = new THREE.PlaneGeometry( TERRAIN.GEOMETRY.WIDTH, TERRAIN.GEOMETRY.HEIGHT, TERRAIN.GEOMETRY.SEGMENTS, TERRAIN.GEOMETRY.SEGMENTS );
    geometry.deleteAttribute( 'uv' );
    geometry.deleteAttribute( 'normal' );
    geometry.rotateX( - Math.PI * 0.5 );

    const terrain = new THREE.Mesh( geometry, material );
	terrain.receiveShadow = false;
	terrain.castShadow = false;
	scene.add( terrain );

	// GUI: user-controlled vertical offset for terrain and copper ore model
	terrain.position.y = params.terrainOffset;
	const gui = new GUI();
	gui.add( params, 'terrainOffset', 0, 5, 0.1 ).name( 'Terrain Y' ).onChange( ( v ) => {
		terrain.position.y = v;
	} );
	gui.add( params, 'showCopperOre' ).name( 'Show Copper Ore' ).onChange( ( show ) => {
		// Find and toggle copper ore model visibility
		scene.traverse( ( child ) => {
			if ( child.userData && child.userData.isCopperOre ) {
				child.visible = show;
			}
		} );
	} );
	gui.add( params, 'enableLOD' ).name( 'Enable LOD' );
	gui.add( params, 'lodDistance', 1, 20, 0.5 ).name( 'LOD Distance' );
	gui.add( params, 'showCompass' ).name( 'Show Compass' ).onChange( ( show ) => {
		if (compassElement) {
			compassElement.style.display = show ? 'flex' : 'none';
		}
	} );
	gui.add( params, 'showLegend' ).name( 'Show Legend' ).onChange( ( show ) => {
		if (legendElement) {
			legendElement.style.display = show ? 'block' : 'none';
		}
	} );

	// grid helper on horizontal XZ plane (y = 0) — moderate size and contrast
	const grid = new THREE.GridHelper( UI.GRID.SIZE, UI.GRID.DIVISIONS, UI.GRID.COLOR_1, UI.GRID.COLOR_2 );
	grid.position.y = 0.0;
	grid.renderOrder = 1;
	const gridMaterials = Array.isArray( grid.material ) ? grid.material : [ grid.material ];
	for ( const material of gridMaterials ) {
		material.depthWrite = false;
		material.depthTest = true;
		material.transparent = true;
		material.opacity = UI.GRID.OPACITY;
	}
	scene.add( grid );

    

    // water removed

    // renderer

    renderer = new THREE.WebGPURenderer( { antialias: false } );
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.shadowMap.enabled = false;
    renderer.setPixelRatio( Math.min(window.devicePixelRatio, 2) );
    renderer.setSize( window.innerWidth, window.innerHeight );
    renderer.setAnimationLoop( animate );
    document.body.appendChild( renderer.domElement );

    // controls

    controls = new OrbitControls( camera, renderer.domElement );
	controls.maxPolarAngle = CONTROLS.MAX_POLAR_ANGLE;
    controls.target.y = CONTROLS.TARGET_Y;
    controls.enableDamping = true;
    controls.minDistance = CONTROLS.MIN_DISTANCE;
    controls.maxDistance = CONTROLS.MAX_DISTANCE;

    window.addEventListener( 'resize', onWindowResize );

    // Initialize FPS counter
    fpsElement = document.getElementById('fps-counter');

    // Create 2D compass overlay
    createCompass2D();
    
    // Create color legend overlay
    createColorLegend();

}

function createCompass2D() {
    // Create compass HTML element
    compassElement = document.createElement('div');
    compassElement.id = 'compass';
    compassElement.style.cssText = `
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
    
    compassElement.appendChild(compassFace);
    document.body.appendChild(compassElement);
    
    compass = compassElement;
    console.log('2D Compass overlay created');
}

function createColorLegend() {
    // Create legend HTML element
    legendElement = document.createElement('div');
    legendElement.id = 'color-legend';
    legendElement.style.cssText = `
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
    
    legendElement.appendChild(legendContent);
    document.body.appendChild(legendElement);
    
    console.log('Color legend overlay created');
}

function hideLoadingScreen() {
    if (loadingScreen) {
        loadingScreen.classList.add('hidden');
        // Remove the loading screen from DOM after animation completes
        setTimeout(() => {
            if (loadingScreen && loadingScreen.parentNode) {
                loadingScreen.parentNode.removeChild(loadingScreen);
            }
        }, 500); // Match the CSS transition duration
    }
}

function onWindowResize() {

    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize( window.innerWidth, window.innerHeight );

}

async function animate() {
    frameStartTime = performance.now();

    const controlsStart = performance.now();
    controls.update();
    controlsTime = performance.now() - controlsStart;

    // LOD: Switch between high and low detail based on distance
    if (copperOreModel && params.enableLOD && copperOreModelHigh && copperOreModelLow) {
        const distance = camera.position.distanceTo(copperOreModel.position);
        const useHighDetail = distance < params.lodDistance;
        const targetModel = useHighDetail ? copperOreModelHigh : copperOreModelLow;
        
        // Switch models if needed
        if (copperOreModel !== targetModel) {
            // Remove current model
            scene.remove(copperOreModel);
            
            // Add target model
            copperOreModel = targetModel;
            scene.add(copperOreModel);
            
            console.log(`LOD: Switched to ${useHighDetail ? 'HIGH' : 'LOW'} detail at distance ${distance.toFixed(1)}`);
        }
    }

    // Update compass rotation based on camera orientation
    if (compass && compassElement) {
        // Get camera's world direction (where it's looking)
        const cameraDirection = new THREE.Vector3();
        camera.getWorldDirection(cameraDirection);
        
        // Calculate the angle the camera is facing (in XZ plane)
        const angle = Math.atan2(cameraDirection.x, cameraDirection.z);
        
        // Convert to degrees and rotate the compass face
        const degrees = angle * (180 / Math.PI);
        
        // Rotate the compass face to show correct orientation
        const compassFace = compassElement.querySelector('div');
        if (compassFace) {
            compassFace.style.transform = `rotate(${degrees}deg)`;
        }
    }

    // Calculate FPS
    frameCount++;
    const currentTime = performance.now();
    const deltaTime = currentTime - lastTime;
    
    if (deltaTime >= PERFORMANCE.UPDATE_INTERVAL) { // Update FPS every second
        fps = Math.round((frameCount * 1000) / deltaTime);
        if (fpsElement) {
            const distance = copperOreModel ? camera.position.distanceTo(copperOreModel.position).toFixed(1) : 'N/A';
            fpsElement.textContent = `FPS: ${fps} | Render: ${renderTime.toFixed(1)}ms | Controls: ${controlsTime.toFixed(1)}ms | Dist: ${distance}`;
            // Color code FPS for quick visual feedback
            if (fps >= PERFORMANCE.FPS_THRESHOLDS.GOOD) {
                fpsElement.style.color = PERFORMANCE.FPS_COLORS.GOOD; // Green for good FPS
            } else if (fps >= PERFORMANCE.FPS_THRESHOLDS.MODERATE) {
                fpsElement.style.color = PERFORMANCE.FPS_COLORS.MODERATE; // Yellow for moderate FPS
            } else {
                fpsElement.style.color = PERFORMANCE.FPS_COLORS.LOW; // Red for low FPS
            }
        }
        frameCount = 0;
        lastTime = currentTime;
    }

    const renderStart = performance.now();
    renderer.render( scene, camera );
    renderTime = performance.now() - renderStart;

}
