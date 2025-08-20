import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

const camera = new THREE.PerspectiveCamera( 75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 0, 15);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enableZoom = true;
controls.minDistance = 5;
controls.maxDistance = 100;
controls.zoomSpeed = 1.2;

const axesHelper = new THREE.AxesHelper(100);
scene.add(axesHelper);

renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputEncoding = THREE.sRGBEncoding;

const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();

new RGBELoader()
  .load('rosendal_plains_2_4k.hdr', function (texture) {
    texture.encoding = THREE.sRGBEncoding;
    
    const envMap = pmremGenerator.fromEquirectangular(texture).texture;
    pmremGenerator.dispose();
    
    scene.environment = envMap;
    scene.background = envMap;
    
    scene.traverse(function(child) {
      if (child.isMesh && child.material) {
        child.material.envMap = envMap;
        child.material.envMapIntensity = 1.0;
        child.material.needsUpdate = true;

      }
    });
  });

const stats = document.getElementById("stats");
const params = {
  thrust : 10000,
  angle  : 45,
  mass   : 100,
  gravity: 9.81,
  v0: 0,
  dragCoefficient : 0.5,
  radius   : 0.05,
  length   : 6,
  fuelPct  : 100,
  windX : 0,
  windY : 0,
  windZ : 0,
  timeScale : 1,
  airDensitySeaLevel: 1.225,
  planetRadius: 6371000,
  earthRotationRate: 7.2921150e-5,
  latitude: 45, // Latitude (Coriolis effect)
  start : startSimulation,
  pause : pauseSimulation,
  reset : resetSimulation,
};

function saveParams () {
  const {
    thrust, angle, mass,
    dragCoefficient, airDensity,
    windX, windY, windZ,
    timeScale
  } = params;

}
function setupLighting() {
  const hemisphereLight = new THREE.HemisphereLight(0x443333, 0x111122, 0.6);
  scene.add(hemisphereLight);

  const sunLight = new THREE.DirectionalLight(0xffffff, 0.8);
  sunLight.position.set(100, 100, 50);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 500;
  sunLight.shadow.camera.left = -50;
  sunLight.shadow.camera.right = 50;
  sunLight.shadow.camera.top = 50;
  sunLight.shadow.camera.bottom = -50;
  scene.add(sunLight);
  
  const exhaustLight = new THREE.PointLight(0xff6600, 2, 50);
  exhaustLight.position.set(0, -1, 0);
  rocket.group.add(exhaustLight);
  
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

class Rocket {
  constructor() {
    this.group = new THREE.Group();
    scene.add(this.group);

  const loader = new GLTFLoader();
  loader.load(
    '/rocket/scene.gltf',
    (gltf) => {
      this.model = gltf.scene;
      
      this.model.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          
          if (child.material) {
            child.material.envMap = scene.environment;
            child.material.envMapIntensity = params.environmentIntensity;
            child.material.needsUpdate = true;
            
            if (child.material.name.toLowerCase().includes('metal')) {
              child.material.metalness = 0.9;
              child.material.roughness = 0.1;
            }
          }
        }
      });
      
      this.model.scale.set(0.5, 0.5, 0.5);
      this.model.position.set(0, 0, 0);
      this.group.add(this.model);
  }
);

    this.position = new THREE.Vector3(0, 0, 0);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.acceleration = new THREE.Vector3(0, 0, 0);
    this.mass = params.mass;
    this.thrust = new THREE.Vector3(0, 0, 0);
    this.dragAndWind = new THREE.Vector3();
    this.totalForce = new THREE.Vector3();
    this.fuel = params.fuelPct;
    this.radius = params.radius;
    this.length = params.length;
    this.areaFront = Math.PI * this.radius ** 2;
    this.areaLateral = this.length * this.radius * 2;
    this.setInitialVelocity();
    const angleRad = THREE.MathUtils.degToRad(params.angle);
    this.group.rotation.z = -angleRad;

  }


  getAirDensity(altitude) {
    const scaleHeight = 8500; 
    return params.airDensitySeaLevel * Math.exp(-altitude / scaleHeight);
  }
  
  getGravity(altitude) {
    return params.gravity * Math.pow(params.planetRadius / (params.planetRadius + altitude), 2);
  }
  
  applyCoriolisEffect() {
    const latitudeRad = THREE.MathUtils.degToRad(params.latitude);
    const omega = params.earthRotationRate;
    
    const coriolisX = 2 * omega * (
      this.velocity.z * Math.sin(latitudeRad) - 
      this.velocity.y * Math.cos(latitudeRad)
    );
    
    const coriolisY = 2 * omega * this.velocity.x * Math.cos(latitudeRad);
    const coriolisZ = -2 * omega * this.velocity.x * Math.sin(latitudeRad);
    
    return new THREE.Vector3(coriolisX, coriolisY, coriolisZ).multiplyScalar(this.mass);
  }
  updatePhysics(deltaTime) {
    if (!simulationStarted || rocket.position.y < 0) return;
    
    const fuelConsumptionRate = 0.1; // kg/s
    if (this.fuel > 0 && params.thrust > 0) {
      this.mass -= fuelConsumptionRate * deltaTime;
      this.fuel -= (fuelConsumptionRate * deltaTime * 100) / 100;
      if (this.fuel < 0) this.fuel = 0;
    }
    
    const altitude = this.position.y;
    const currentAirDensity = params.airDensitySeaLevel * Math.exp(-altitude / 8500);
    const currentGravity = params.gravity * Math.pow(params.planetRadius / (params.planetRadius + altitude), 2);
    
    const weight = new THREE.Vector3(0, -currentGravity * this.mass, 0);

    if (this.fuel > 0) {
      const thrustDirection = new THREE.Vector3(0, 1, 0).applyQuaternion(
        this.group.quaternion
      );
      this.thrust.copy(thrustDirection.multiplyScalar(params.thrust));
    } else {
      this.thrust.set(0, 0, 0);
    }

    const windVel = new THREE.Vector3(params.windX, params.windY, params.windZ);
    const relVelocity = this.velocity.clone().sub(windVel);

    this.dragAndWind.x = -0.5 * params.dragCoefficient * currentAirDensity *
             this.areaFront * relVelocity.x * Math.abs(relVelocity.x);

    this.dragAndWind.y = -0.5 * params.dragCoefficient * currentAirDensity *
             this.areaLateral * relVelocity.y * Math.abs(relVelocity.y);

    this.dragAndWind.z = -0.5 * params.dragCoefficient * currentAirDensity *
             this.areaLateral * relVelocity.z * Math.abs(relVelocity.z);
             
    const latitudeRad = THREE.MathUtils.degToRad(params.latitude);
    const omega = params.earthRotationRate;
    
    const coriolisX = 2 * omega * (
      this.velocity.z * Math.sin(latitudeRad) - 
      this.velocity.y * Math.cos(latitudeRad)
    );
    
    const coriolisY = 2 * omega * this.velocity.x * Math.cos(latitudeRad);
    const coriolisZ = -2 * omega * this.velocity.x * Math.sin(latitudeRad);
    
    const coriolisForce = new THREE.Vector3(coriolisX, coriolisY, coriolisZ).multiplyScalar(this.mass);

    this.totalForce
      .add(this.thrust)
      .add(weight)
      .add(this.dragAndWind)
      .add(coriolisForce);

    this.acceleration.copy(this.totalForce.divideScalar(this.mass));

    this.velocity.add(this.acceleration.clone().multiplyScalar(deltaTime));

    this.position.add(this.velocity.clone().multiplyScalar(deltaTime));
    if(this.position.y < 0)
        this.position.y = -0.00001;

    this.group.position.copy(this.position);

    if (this.velocity.length() > 0.1) {
      const direction = this.velocity.clone().normalize();
      const axis = new THREE.Vector3(0, 1, 0);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(
        axis,
        direction
      );
      this.group.quaternion.slerp(quaternion, 0.1);
    }
    
    this.currentAirDensity = currentAirDensity;
    this.currentGravity = currentGravity;
  }

  setInitialVelocity() {    
    const angleRad = THREE.MathUtils.degToRad(params.angle);
    this.velocity.x = params.v0 * Math.cos(angleRad) * Math.cos(angleRad);
    this.velocity.y = params.v0 * Math.sin(angleRad);
    this.velocity.z = params.v0 * Math.cos(angleRad) * Math.sin(angleRad);
  }
}

let simulationStarted = false;
let rocket;
let initialOffset, lastRocketPosition;

rocket = new Rocket();
setupLighting();

initialOffset = camera.position.clone().sub(rocket.position);
lastRocketPosition = rocket.position.clone();
controls.target.copy(rocket.position);

const gui = new dat.GUI();

function setupGUI() {
  gui.add(params, "thrust", 0, 20000).name("Thrust (N)").onChange(saveParams);
  gui
    .add(params, "angle", 0, 90)
    .name("Launch Angle (°)")
    .onChange(updateLaunchAngle);
  gui
    .add(params, "mass", 5, 300)
    .name("Mass (kg)")
    .onChange(function (value) {
      rocket.mass = value;
      this.mass = value;
      saveParams();
    });
  gui.add(params, "fuelPct", 0, 100).name("Fuel (%)").onChange(v => { rocket.fuel = v; });
  gui.add(params, "radius", 0.01, 1).name("Radius (m)").onChange(v => {
    rocket.radius = v;
    rocket.areaFront = Math.PI * v * v;
    rocket.areaLateral = rocket.length * v * 2;
    rocket.group.scale.set(v / 0.5, rocket.length / 6, v / 0.5);
  });
  gui.add(params, "length", 1, 20).name("Length (m)").onChange(v => {
    rocket.length = v;
    rocket.areaLateral = v * rocket.radius * 2;
    rocket.group.scale.set(rocket.radius / 0.5, v / 6, rocket.radius / 0.5);
  });
  gui.add(params, "v0", 0, 10000).name("Initial Speed (m/s)").onChange(updateV0);
  gui.add(params, "latitude", -90, 90).name("Latitude (°)").onChange(saveParams);
  gui.add(params, "windX", -100, 100).name("Wind speed on X (m/s)").onChange(saveParams);
  gui.add(params, 'windY', -100, 100).name('Wind speed on Y (m/s)').onChange(saveParams);
  gui.add(params, "windZ", -100, 100).name("Wind speed on Z (m/s)").onChange(saveParams);
  gui.add(params, "timeScale", 0, 10).name("Time Scale").onChange(saveParams);
  gui.add(params, "start").name("Start Simulation");
  gui.add(params, "reset").name("Reset Simulation");
  gui.add(params, "pause").name("Pause Simulation");
}

function updateLaunchAngle() {
  const angleRad = THREE.MathUtils.degToRad(params.angle);
  rocket.group.rotation.z = -angleRad;
  saveParams();
}
updateLaunchAngle();
let simulationStartTime = 0;
let simulationP = false;
function updateV0() {
  saveParams();
  rocket.setInitialVelocity();
}
function startSimulation() {
  simulationStarted = true;
  const engineSound = document.getElementById("rocketEngine");
  const launchSound = document.getElementById("rocketLaunch");

  engineSound.pause();
  engineSound.currentTime = 0;
  launchSound.pause();
  launchSound.currentTime = 0;

  if(!simulationP)
   launchSound.play();

  launchSound.onended = () => {   
    engineSound.play();
  };
  engineSound.onended = () => {   
    engineSound.currentTime = 0;
    engineSound.play();
  };

  simulationStartTime = performance.now();
  gui.__controllers.forEach(
    (controller) => (controller.domElement.disabled = false)
  );
}
function pauseSimulation() {
  simulationStarted = false;
  simulationP = true;
  document.getElementById("rocketEngine").pause();

}

function resetSimulation() {
  simulationStartTime = 0;
  const engineSound = document.getElementById("rocketEngine");
  const launchSound = document.getElementById("rocketLaunch");

  engineSound.pause();
  engineSound.currentTime = 0;
  launchSound.pause();
  launchSound.currentTime = 0;
   scene.remove(rocket.group);
  rocket = new Rocket();
  setupLighting();
  simulationStarted = false;
  trailIndex = 0;

  trailGeometry.setDrawRange(0, 0);
  for (let i = 0; i < trailGeometry.attributes.position.count; i++) {
    trailGeometry.attributes.position.array[i * 3] = 0;
    trailGeometry.attributes.position.array[i * 3 + 1] = 0;
    trailGeometry.attributes.position.array[i * 3 + 2] = 0;
  }
  trailGeometry.attributes.position.needsUpdate = true;

  camera.position.copy(rocket.position.clone().add(initialOffset));
  lastRocketPosition.copy(rocket.position);
  controls.target.copy(rocket.position);
  controls.update();
}

setupGUI();

gui.__controllers.forEach((controller) => {
  if (controller.property !== "start" && controller.property !== "reset") {
    controller.domElement.disabled = true;
  }
});

gui.__controllers
  .find((controller) => controller.property === "start")
  .onFinishChange(startSimulation);

const trailGeometry = new THREE.BufferGeometry();
const positions = new Float32Array(20000*3);
trailGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
const trailMaterial = new THREE.LineDashedMaterial({
  color: 0xffaa00,
  dashSize: 1,
  gapSize: 0.5,
});
const trail = new THREE.Line(trailGeometry, trailMaterial);
trail.computeLineDistances();
trail.frustumCulled = false;
scene.add(trail);
let trailIndex = 0;

window.addEventListener("resize", onWindowResize, false);
function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

let previousTime = performance.now();
function animate() {
  requestAnimationFrame(animate);

  const currentTime = performance.now();
  let deltaTime = (currentTime - previousTime) / 1000; // in seconds
  previousTime = currentTime;

  rocket.updatePhysics(deltaTime);

  trailGeometry.attributes.position.array[trailIndex * 3] = rocket.position.x;
  trailGeometry.attributes.position.array[trailIndex * 3 + 1] = rocket.position.y;
  trailGeometry.attributes.position.array[trailIndex * 3 + 2] = rocket.position.z;
  trailIndex++;
  trailGeometry.setDrawRange(0, trailIndex);
  trailGeometry.attributes.position.needsUpdate = true;
  trail.computeLineDistances();
  trailGeometry.computeBoundingSphere();

  const speed = rocket.velocity.length().toFixed(0);
  const accel = rocket.acceleration.length().toFixed(2);
  const thrustMag = rocket.thrust.length().toFixed(2);
  let time = 0;
  if(simulationStarted)
    time = currentTime.toFixed(0)/100-simulationStartTime.toFixed(0)/100;
  stats.innerText =
    `Speed: ${speed} m/s \n`+    
    `Fuel: ${rocket.fuel.toFixed(1)} %\n` +
    `Axics: ${rocket.position.x.toFixed(2)}, ${rocket.position.y.toFixed(2)}, ${rocket.position.z.toFixed(2)} \n` +
    `Accel: ${accel} m/s²\n` +
    `Thrust: ${thrustMag}, ${rocket.thrust.x.toFixed(2)}, ${rocket.thrust.y.toFixed(2)}, ${rocket.thrust.z.toFixed(2)} \n` +
    `Drag: ${rocket.dragAndWind.length().toFixed(0)}, ${rocket.dragAndWind.x.toFixed(2)}, ${rocket.dragAndWind.y.toFixed(2)}, ${rocket.dragAndWind.z.toFixed(2)} N\n` +
    `Mass: ${rocket.mass.toFixed(1)} kg\n` +
    `Altitude: ${Math.max(0, rocket.position.y).toFixed(2)} m\n` +
    `Air Density: ${rocket.getAirDensity(Math.max(0, rocket.position.y)).toFixed(4)} kg/m³\n` +
    `Gravity: ${rocket.getGravity(Math.max(0, rocket.position.y)).toFixed(2)} m/s²\n` +
    `Time: ${time.toFixed(0)}`;

  const delta = rocket.position.clone().sub(lastRocketPosition);
  camera.position.add(delta);
  controls.target.add(delta);
  lastRocketPosition.copy(rocket.position);
  controls.update();
  renderer.render(scene, camera);
}

animate();