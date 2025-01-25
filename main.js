import * as THREE from 'https://unpkg.com/three@0.152.2/build/three.module.js';
import * as CANNON from 'https://unpkg.com/cannon-es@0.20.0/dist/cannon-es.js';

// Initialize WebsimSocket for multiplayer
const room = new WebsimSocket();

// Initialize Three.js scene, camera, renderer, and lights
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdddddd);

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera.position.set(0, 2, 5);

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('canvas'), antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const ambientLight = new THREE.AmbientLight(0x404040);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
directionalLight.position.set(5, 10, 7.5);
directionalLight.castShadow = true;
scene.add(directionalLight);

// Initialize Cannon.js physics world
const world = new CANNON.World({
  gravity: new CANNON.Vec3(0, -9.82, 0),
});

// Materials
const defaultMaterial = new CANNON.Material('default');
const glassMaterial = new CANNON.Material('glass');
const rubberMaterial = new CANNON.Material('rubber');

// Contact materials
const glassDefaultContact = new CANNON.ContactMaterial(
  glassMaterial, defaultMaterial,
  { friction: 0.1, restitution: 0.9 }
);

const rubberDefaultContact = new CANNON.ContactMaterial(
  rubberMaterial, defaultMaterial,
  { friction: 0.5, restitution: 0.3 }
);

world.addContactMaterial(glassDefaultContact);
world.addContactMaterial(rubberDefaultContact);

// Create ground
const groundBody = new CANNON.Body({
  type: CANNON.Body.STATIC,
  shape: new CANNON.Plane(),
  material: defaultMaterial,
});
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
world.addBody(groundBody);

const groundMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(50, 50),
  new THREE.MeshStandardMaterial({ color: 0x808080 })
);
groundMesh.receiveShadow = true;
groundMesh.rotation.x = -Math.PI / 2;
scene.add(groundMesh);

// Create walls
function createWall(pos, rot) {
  const wallBody = new CANNON.Body({
    type: CANNON.Body.STATIC,
    shape: new CANNON.Plane(),
    material: defaultMaterial,
  });
  wallBody.position.copy(pos);
  wallBody.quaternion.setFromEuler(...rot);
  world.addBody(wallBody);

  const wallGeometry = new THREE.PlaneGeometry(10, 10);
  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x808080 });
  const wallMesh = new THREE.Mesh(wallGeometry, wallMaterial);
  wallMesh.position.copy(pos);
  wallMesh.quaternion.setFromEuler(...rot);
  wallMesh.receiveShadow = true;
  scene.add(wallMesh);
}

createWall(new CANNON.Vec3(0, 0, -25), [0, 0, 0]);
createWall(new CANNON.Vec3(-25, 0, 0), [0, Math.PI / 2, 0]);
createWall(new CANNON.Vec3(25, 0, 0), [0, -Math.PI / 2, 0]);

// Player movement
const moveState = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  velocity: new THREE.Vector3(),
  canJump: false
};

const playerSpeed = 5;
let playerObject;
const playerHeight = 2;
const playerRadius = 0.5;

// Player physics body
const playerShape = new CANNON.Sphere(playerRadius);
const playerBody = new CANNON.Body({
  mass: 5,
  shape: playerShape,
  position: new CANNON.Vec3(0, playerHeight, 0),
  material: defaultMaterial
});
playerBody.linearDamping = 0.9;
world.addBody(playerBody);

// Contact with ground detection
playerBody.addEventListener('collide', (event) => {
  const contact = event.contact;
  const normalDotUp = contact.ni.dot(new CANNON.Vec3(0, 1, 0));
  
  if (normalDotUp > 0.5) { // Check if the collision normal is pointing upward
    moveState.canJump = true;
  }
});

// Initialize camera direction
const cameraDirection = new THREE.Vector3();
let yawObject = new THREE.Object3D();
let pitchObject = new THREE.Object3D();
yawObject.add(pitchObject);
pitchObject.add(camera);

// Player controls
document.addEventListener('keydown', (e) => {
  switch(e.code) {
    case 'KeyW': moveState.forward = true; break;
    case 'KeyS': moveState.backward = true; break;
    case 'KeyA': moveState.left = true; break;
    case 'KeyD': moveState.right = true; break;
    case 'Space': 
      if (moveState.canJump) {
        playerBody.velocity.y = 7;
        moveState.canJump = false;
      }
      break;
  }
});

document.addEventListener('keyup', (e) => {
  switch(e.code) {
    case 'KeyW': moveState.forward = false; break;
    case 'KeyS': moveState.backward = false; break;
    case 'KeyA': moveState.left = false; break;
    case 'KeyD': moveState.right = false; break;
  }
});

// Mouse look controls
const PI_2 = Math.PI / 2;
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === renderer.domElement) {
    yawObject.rotation.y -= e.movementX * 0.002;
    pitchObject.rotation.x -= e.movementY * 0.002;
    pitchObject.rotation.x = Math.max(-PI_2, Math.min(PI_2, pitchObject.rotation.x));
  }
});

renderer.domElement.addEventListener('click', () => {
  renderer.domElement.requestPointerLock();
});

function createPlayerAvatar(username, avatarUrl) {
  const texture = new THREE.TextureLoader().load(avatarUrl);
  const material = new THREE.MeshBasicMaterial({ map: texture });
  const geometry = new THREE.SphereGeometry(playerRadius, 32, 32);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  scene.add(mesh);
  return mesh;
}

playerObject = createPlayerAvatar("Player", "https://example.com/avatar.png");

function updatePlayerPosition() {
  // Get camera direction
  const cameraDirection = new THREE.Vector3();
  camera.getWorldDirection(cameraDirection);
  cameraDirection.y = 0; // Keep movement on XZ plane
  cameraDirection.normalize();

  // Calculate right vector
  const rightVector = new THREE.Vector3();
  rightVector.crossVectors(cameraDirection, new THREE.Vector3(0, 1, 0));

  // Reset velocity
  const velocity = new THREE.Vector3();

  // Add movement based on key states
  if (moveState.forward) {
    velocity.add(cameraDirection);
  }
  if (moveState.backward) {
    velocity.sub(cameraDirection);
  }
  if (moveState.right) {
    velocity.add(rightVector);
  }
  if (moveState.left) {
    velocity.sub(rightVector);
  }

  // Normalize and scale velocity
  if (velocity.length() > 0) {
    velocity.normalize();
    velocity.multiplyScalar(playerSpeed);
  }

  // Apply velocity to physics body
  playerBody.velocity.x = velocity.x;
  playerBody.velocity.z = velocity.z;

  // Update camera position to follow player
  yawObject.position.copy(playerBody.position);
  yawObject.position.y += playerHeight;

  // Update player mesh position
  if (playerObject) {
    playerObject.position.copy(playerBody.position);
  }

  // Broadcast player position
  room.send({
    type: 'playerMove',
    position: playerBody.position.toArray(),
    rotation: yawObject.rotation.y
  });
}

// Object creation functions
function createSphere(radius, position, material = defaultMaterial) {
  const sphereGeometry = new THREE.SphereGeometry(radius);
  const sphereMaterial = new THREE.MeshStandardMaterial({ 
    color: material === glassMaterial ? 0x88ccff : 0xff0000,
    metalness: material === glassMaterial ? 0.9 : 0.1,
    roughness: material === glassMaterial ? 0.1 : 0.8,
  });
  const sphereMesh = new THREE.Mesh(sphereGeometry, sphereMaterial);
  sphereMesh.castShadow = true;
  scene.add(sphereMesh);

  const sphereShape = new CANNON.Sphere(radius);
  const sphereBody = new CANNON.Body({
    mass: 1,
    shape: sphereShape,
    position,
    material,
  });
  world.addBody(sphereBody);

  return { mesh: sphereMesh, body: sphereBody };
}

function createBox(size, position, material = defaultMaterial) {
  const boxGeometry = new THREE.BoxGeometry(size.x, size.y, size.z);
  const boxMaterial = new THREE.MeshStandardMaterial({ 
    color: material === rubberMaterial ? 0x333333 : 0xff0000 
  });
  const boxMesh = new THREE.Mesh(boxGeometry, boxMaterial);
  boxMesh.castShadow = true;
  scene.add(boxMesh);

  const boxShape = new CANNON.Box(new CANNON.Vec3(size.x / 2, size.y / 2, size.z / 2));
  const boxBody = new CANNON.Body({
    mass: 1,
    shape: boxShape,
    position,
    material,
  });
  world.addBody(boxBody);

  return { mesh: boxMesh, body: boxBody };
}

function createCylinder(radius, height, position) {
  const cylinderGeometry = new THREE.CylinderGeometry(radius, radius, height);
  const cylinderMaterial = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
  const cylinderMesh = new THREE.Mesh(cylinderGeometry, cylinderMaterial);
  cylinderMesh.castShadow = true;
  scene.add(cylinderMesh);

  const cylinderShape = new CANNON.Cylinder(radius, radius, height, 16);
  const cylinderBody = new CANNON.Body({
    mass: 1,
    shape: cylinderShape,
    position,
  });
  world.addBody(cylinderBody);

  return { mesh: cylinderMesh, body: cylinderBody };
}

// Multiplayer object management
const objects = new Map(); 
let nextObjectId = 0;
let isHost = false;
let initialized = false;

// Connected players management
const connectedPlayers = new Map();

// Determine if this client is the host (first to connect)
room.party.subscribe((peers) => {
  if (!initialized) {
    const sortedPeers = Object.entries(peers)
      .sort((a, b) => a[1].connectedAt - b[1].connectedAt);
    isHost = sortedPeers[0][0] === room.party.client.id;
    
    if (isHost) {
      console.log('I am the host');
      createInitialObjects();
    } else {
      console.log('I am a client');
      // Request initial state from host
      room.send({
        type: 'requestInitialState',
        clientId: room.party.client.id
      });
    }
    initialized = true;
  }

  // Remove disconnected players
  for (const [clientId, player] of connectedPlayers) {
    if (!peers[clientId]) {
      scene.remove(player.mesh);
      connectedPlayers.delete(clientId);
    }
  }

  // Add new players
  for (const clientId in peers) {
    if (!connectedPlayers.has(clientId) && clientId !== room.party.client.id) {
      const { username, avatarUrl } = peers[clientId];
      const playerMesh = createPlayerAvatar(username, avatarUrl);
      connectedPlayers.set(clientId, { mesh: playerMesh });
    }
  }

  updatePlayersList();
});

// Function to create a new physics object and broadcast it
function createNetworkedObject(type, params, position, material, velocity, fromSync = false) {
  // Only allow object creation from the host or if it's being synced
  if (!isHost && !fromSync) return;

  const objectId = `${room.party.client.id}_${nextObjectId++}`;
  
  let object;
  switch (type) {
    case 'sphere':
      object = createSphere(params.radius, position, material);
      break;
    case 'box':
      object = createBox(params, position, material);
      break;
    case 'cylinder':
      object = createCylinder(params.radius, params.height, position);
      break;
  }

  if (velocity) {
    object.body.velocity.copy(velocity);
  }

  objects.set(objectId, object);

  // Only broadcast if we're the host and it's not from a sync
  if (isHost && !fromSync) {
    room.send({
      type: 'createObject',
      objectId,
      objectType: type,
      params,
      position: position.toArray(),
      materialType: material?.name || 'default',
      velocity: velocity?.toArray(),
      username: room.party.client.username
    });
  }

  return object;
}

function createInitialObjects() {
  // Only host creates initial objects
  if (!isHost) return;
  
  createNetworkedObject('sphere', { radius: 0.5 }, new CANNON.Vec3(2, 10, 0), glassMaterial);
  createNetworkedObject('sphere', { radius: 0.5 }, new CANNON.Vec3(-2, 8, 1), glassMaterial);
  createNetworkedObject('box', { x: 1, y: 1, z: 1 }, new CANNON.Vec3(0, 6, 0), rubberMaterial);
  createNetworkedObject('cylinder', { radius: 0.5, height: 2 }, new CANNON.Vec3(1, 4, 2));
}

// Handle incoming messages
room.onmessage = (event) => {
  const data = event.data;
  
  switch (data.type) {
    case 'requestInitialState':
      if (isHost) {
        // Send current state to new client
        const stateObjects = Array.from(objects.entries()).map(([id, obj]) => ({
          objectId: id,
          objectType: obj.mesh.geometry.type.includes('Sphere') ? 'sphere' :
                     obj.mesh.geometry.type.includes('Box') ? 'box' : 'cylinder',
          params: obj.mesh.geometry.type.includes('Sphere') ? 
                 { radius: obj.mesh.geometry.parameters.radius } :
                 obj.mesh.geometry.type.includes('Box') ?
                 { x: obj.mesh.geometry.parameters.width,
                   y: obj.mesh.geometry.parameters.height,
                   z: obj.mesh.geometry.parameters.depth } :
                 { radius: obj.mesh.geometry.parameters.radiusTop,
                   height: obj.mesh.geometry.parameters.height },
          position: obj.body.position.toArray(),
          materialType: obj.body.material?.name || 'default',
          velocity: obj.body.velocity.toArray()
        }));

        room.send({
          type: 'initialState',
          objects: stateObjects,
          targetClientId: data.clientId
        });
      }
      break;

    case 'initialState':
      if (data.targetClientId === room.party.client.id) {
        // Clear any existing objects
        objects.forEach(obj => {
          scene.remove(obj.mesh);
          world.removeBody(obj.body);
        });
        objects.clear();

        // Create all objects from initial state
        data.objects.forEach(obj => {
          const position = new CANNON.Vec3(...obj.position);
          const velocity = new CANNON.Vec3(...obj.velocity);
          let material;
          
          switch (obj.materialType) {
            case 'glass': material = glassMaterial; break;
            case 'rubber': material = rubberMaterial; break;
            default: material = defaultMaterial;
          }

          createNetworkedObject(
            obj.objectType,
            obj.params,
            position,
            material,
            velocity,
            true // fromSync = true
          );
        });
      }
      break;

    case 'createObject':
      if (data.clientId !== room.party.client.id) {
        const position = new CANNON.Vec3(...data.position);
        const velocity = data.velocity ? new CANNON.Vec3(...data.velocity) : null;
        let material;
        
        switch (data.materialType) {
          case 'glass': material = glassMaterial; break;
          case 'rubber': material = rubberMaterial; break;
          default: material = defaultMaterial;
        }

        createNetworkedObject(
          data.objectType,
          data.params,
          position,
          material,
          velocity,
          true // fromSync = true
        );
      }
      break;

    case 'playerMove':
      if (data.clientId !== room.party.client.id) {
        const player = connectedPlayers.get(data.clientId);
        if (player) {
          player.mesh.position.copy(new THREE.Vector3(...data.position));
          player.mesh.rotation.y = data.rotation;
        }
      }
      break;
  }
};

// Click handler to launch spheres
let raycaster = new THREE.Raycaster();
let mouse = new THREE.Vector2();

window.addEventListener('click', (event) => {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);
  const launchVelocity = raycaster.ray.direction.multiplyScalar(20);
  
  const position = new CANNON.Vec3(camera.position.x, camera.position.y, camera.position.z);
  createNetworkedObject(
    'sphere',
    { radius: 0.3 },
    position,
    defaultMaterial,
    new CANNON.Vec3(launchVelocity.x, launchVelocity.y, launchVelocity.z)
  );
});

// Update players list
function updatePlayersList() {
  const playersDiv = document.getElementById('players');
  playersDiv.innerHTML = '';
  
  for (const clientId in room.party.peers) {
    const { username, avatarUrl } = room.party.peers[clientId];
    const playerDiv = document.createElement('div');
    playerDiv.className = 'player';
    playerDiv.innerHTML = `
      <img src="${avatarUrl}" alt="${username}'s avatar">
      <span>${username}</span>
    `;
    playersDiv.appendChild(playerDiv);
  }
}

// Modified animation loop
function animate() {
  requestAnimationFrame(animate);
  
  world.step(1/60);
  
  // Update player movement
  updatePlayerPosition();
  
  // Update physics objects
  objects.forEach(({ mesh, body }) => {
    mesh.position.copy(body.position);
    mesh.quaternion.copy(body.quaternion);
  });
  
  renderer.render(scene, camera);
}

animate();

// Handle window resize
window.addEventListener('resize', onWindowResize, false);
function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}