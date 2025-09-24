import * as THREE from 'three/webgpu';
import { mx_noise_float, color, cross, float, transformNormalToView, positionLocal, sign, Fn, varying, vec3, Loop, smoothstep } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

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

init();

function init() {

    camera = new THREE.PerspectiveCamera( 35, window.innerWidth / window.innerHeight, 0.1, 100 );
    camera.position.set( - 10, 8, - 2.2 );

    scene = new THREE.Scene();
    scene.background = new THREE.Color( 0x201919 );

    // Setup DRACOLoader and GLTFLoader for compressed models
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath( 'https://www.gstatic.com/draco/versioned/decoders/1.5.6/' );
    dracoLoader.setWorkerLimit( 1 );

    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader( dracoLoader );

    // Load copper ore bodies model - OPTIMIZED
    gltfLoader.load( '../bin/copper_ore_bodies-processed.glb', ( gltf ) => {
        const copperOreModel = gltf.scene;
        
        // Position and scale the model
        copperOreModel.position.set( -3, 0, -3 );
        copperOreModel.scale.setScalar( 0.075 );
        
        // Optimize the model for performance
        copperOreModel.traverse( ( child ) => {
            if ( child.isMesh ) {
                // Simplify geometry if possible
                if (child.geometry) {
                    child.geometry.computeBoundingSphere();
                }
                
                // Optimize material
                if (child.material) {
                    child.material.transparent = true;
                    child.material.opacity = 0.7;
                    
                    // Disable expensive features
                    child.material.envMapIntensity = 0.5;
                    child.material.roughness = 0.8;
                    child.material.metalness = 0.2;
                    
                    // Disable shadows for performance
                    child.castShadow = false;
                    child.receiveShadow = false;
                }
                
                // Add frustum culling optimization
                child.frustumCulled = true;
            }
        } );
        
        // Mark for GUI control
        copperOreModel.userData.isCopperOre = true;
        
        // Add to scene
        scene.add( copperOreModel );
        
        console.log( 'Copper ore bodies model loaded and optimized successfully' );
    }, undefined, ( error ) => {
        console.error( 'Error loading copper ore bodies model:', error );
    } );

    // environment

    const hdrLoader = new HDRLoader();
    hdrLoader.load( './pedestrian_overpass_1k.hdr', ( environmentMap ) => {

        environmentMap.mapping = THREE.EquirectangularReflectionMapping;

        scene.background = environmentMap;
        scene.backgroundBlurriness = 0.5;
        scene.environment = environmentMap;

    } );

    // lights

    const directionalLight1 = new THREE.DirectionalLight( '#ffffff', 2 );
    directionalLight1.position.set( 6.25, 3, 4 );
	directionalLight1.castShadow = false;
    const directionalLight2 = new THREE.DirectionalLight( '#ffffff', 2 );
    directionalLight2.position.set( -6.25, -3, -4 );
	directionalLight2.castShadow = false;
    scene.add( directionalLight1, directionalLight2 );

    // terrain

    const material = new THREE.MeshStandardNodeMaterial( {
        metalness: 0,
        roughness: 0.5,
        color: '#85d534'
    } );
	material.side = THREE.DoubleSide;
	material.transparent = true;
	material.opacity = 0.75;

    const noiseIterations = float( 2 );
    const positionFrequency = float( 0.1 );
    const warpFrequency = float( 20 );
    const warpStrength = float( 0.3 );
    const strength = float( 10 );
    const normalLookUpShift = float( 0.01 );
    const minHeight = float( - 2 );
    const maxHeight = float( 6 );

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

    const geometry = new THREE.PlaneGeometry( 10, 10, 500, 500 );
    geometry.deleteAttribute( 'uv' );
    geometry.deleteAttribute( 'normal' );
    geometry.rotateX( - Math.PI * 0.5 );

    const terrain = new THREE.Mesh( geometry, material );
	terrain.receiveShadow = false;
	terrain.castShadow = false;
	scene.add( terrain );

	// GUI: user-controlled vertical offset for terrain and copper ore model
	const params = { 
		terrainOffset: 2.0,
		showCopperOre: true
	};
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

	// grid helper on horizontal XZ plane (y = 0) — moderate size and contrast
	const grid = new THREE.GridHelper( 30, 60, 0x888888, 0x444444 );
	grid.position.y = 0.0;
	grid.renderOrder = 1;
	const gridMaterials = Array.isArray( grid.material ) ? grid.material : [ grid.material ];
	for ( const material of gridMaterials ) {
		material.depthWrite = false;
		material.depthTest = true;
		material.transparent = true;
		material.opacity = 0.8;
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
	controls.maxPolarAngle = Math.PI;
    controls.target.y = - 0.5;
    controls.enableDamping = true;
    controls.minDistance = 0.1;
    controls.maxDistance = 50;

    window.addEventListener( 'resize', onWindowResize );

    // Initialize FPS counter
    fpsElement = document.getElementById('fps-counter');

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

    // Calculate FPS
    frameCount++;
    const currentTime = performance.now();
    const deltaTime = currentTime - lastTime;
    
    if (deltaTime >= 1000) { // Update FPS every second
        fps = Math.round((frameCount * 1000) / deltaTime);
        if (fpsElement) {
            fpsElement.textContent = `FPS: ${fps} | Render: ${renderTime.toFixed(1)}ms | Controls: ${controlsTime.toFixed(1)}ms`;
            // Color code FPS for quick visual feedback
            if (fps >= 60) {
                fpsElement.style.color = '#00ff00'; // Green for good FPS
            } else if (fps >= 30) {
                fpsElement.style.color = '#ffff00'; // Yellow for moderate FPS
            } else {
                fpsElement.style.color = '#ff0000'; // Red for low FPS
            }
        }
        frameCount = 0;
        lastTime = currentTime;
    }

    const renderStart = performance.now();
    renderer.render( scene, camera );
    renderTime = performance.now() - renderStart;

}


