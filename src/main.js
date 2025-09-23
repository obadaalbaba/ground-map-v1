import * as THREE from 'three/webgpu';
import { mx_noise_float, color, cross, dot, float, transformNormalToView, positionLocal, sign, step, Fn, uniform, varying, vec2, vec3, Loop, smoothstep } from 'three/tsl';
import { GUI } from 'lil-gui';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

let camera, scene, renderer, controls;

init();

function init() {

    camera = new THREE.PerspectiveCamera( 35, window.innerWidth / window.innerHeight, 0.1, 100 );
    camera.position.set( - 10, 8, - 2.2 );

    scene = new THREE.Scene();
    scene.background = new THREE.Color( 0x201919 );

    const gui = new GUI();

    // environment

    const hdrLoader = new HDRLoader();
    hdrLoader.load( './pedestrian_overpass_1k.hdr', ( environmentMap ) => {

        environmentMap.mapping = THREE.EquirectangularReflectionMapping;

        scene.background = environmentMap;
        scene.backgroundBlurriness = 0.5;
        scene.environment = environmentMap;

    } );

    // lights

    const directionalLight = new THREE.DirectionalLight( '#ffffff', 2 );
    directionalLight.position.set( 6.25, 3, 4 );
	directionalLight.castShadow = false;
    directionalLight.shadow.mapSize.set( 1024, 1024 );
    directionalLight.shadow.camera.near = 0.1;
    directionalLight.shadow.camera.far = 30;
    directionalLight.shadow.camera.top = 8;
    directionalLight.shadow.camera.right = 8;
    directionalLight.shadow.camera.bottom = - 8;
    directionalLight.shadow.camera.left = - 8;
    directionalLight.shadow.normalBias = 0.05;
    directionalLight.shadow.bias = 0;
    scene.add( directionalLight );

    // terrain

    const material = new THREE.MeshStandardNodeMaterial( {
        metalness: 0,
        roughness: 0.5,
        color: '#85d534'
    } );
	material.side = THREE.DoubleSide;

    const noiseIterations = uniform( 2 );
    const positionFrequency = uniform( 0.1 );
    const warpFrequency = uniform( 20 );
    const warpStrength = uniform( 0.3 );
    const strength = uniform( 10 );
    const offset = uniform( vec2( 0, 0 ) );
    const normalLookUpShift = uniform( 0.01 );
    const colorLow = uniform( color( '#0077ff' ) );
    const colorHigh = uniform( color( '#ff0044' ) );
    const minHeight = uniform( - 2 );
    const maxHeight = uniform( 6 );

    const vNormal = varying( vec3() );
    const vPosition = varying( vec3() );

    const terrainElevation = Fn( ( [ position ] ) => {

        const warpedPosition = position.add( offset ).toVar();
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

        vPosition.assign( position.add( vec3( offset.x, 0, offset.y ) ) );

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

    // debug

    const terrainGui = gui.addFolder( '🏔️ terrain' );

    terrainGui.add( noiseIterations, 'value', 0, 10, 1 ).name( 'noiseIterations' );
    terrainGui.add( positionFrequency, 'value', 0, 1, 0.001 ).name( 'positionFrequency' );
    terrainGui.add( strength, 'value', 0, 20, 0.001 ).name( 'strength' );
    terrainGui.add( warpFrequency, 'value', 0, 20, 0.001 ).name( 'warpFrequency' );
    terrainGui.add( warpStrength, 'value', 0, 2, 0.001 ).name( 'warpStrength' );

    terrainGui.add( minHeight, 'value', - 20, 0, 0.01 ).name( 'minHeight' );
    terrainGui.add( maxHeight, 'value', 0, 20, 0.01 ).name( 'maxHeight' );
    terrainGui.addColor( { color: colorLow.value.getHexString( THREE.SRGBColorSpace ) }, 'color' ).name( 'lowColor' ).onChange( value => colorLow.value.set( value ) );
    terrainGui.addColor( { color: colorHigh.value.getHexString( THREE.SRGBColorSpace ) }, 'color' ).name( 'highColor' ).onChange( value => colorHigh.value.set( value ) );

    // water removed

    // renderer

    renderer = new THREE.WebGPURenderer( { antialias: true } );
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.shadowMap.enabled = false;
    renderer.setPixelRatio( window.devicePixelRatio );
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

}

function onWindowResize() {

    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize( window.innerWidth, window.innerHeight );

}

async function animate() {

    controls.update();

    

    renderer.render( scene, camera );

}


