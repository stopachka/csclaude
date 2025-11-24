"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { db } from "@/lib/db";
import { InstaQLEntity } from "@instantdb/react";
import { AppSchema } from "@/instant.schema";

type GameMap = InstaQLEntity<AppSchema, "maps">;


// Player colors (different outfits)
const playerOutfits = [
  { skin: 0xe0ac69, shirt: 0x8b0000, pants: 0x2f2f2f }, // Dark red shirt
  { skin: 0xc68642, shirt: 0x006400, pants: 0x3d3d3d }, // Dark green shirt
  { skin: 0xf1c27d, shirt: 0x00008b, pants: 0x1a1a1a }, // Dark blue shirt
  { skin: 0xffdbac, shirt: 0x4a0080, pants: 0x2d2d2d }, // Purple shirt
  { skin: 0xd2691e, shirt: 0x8b4513, pants: 0x363636 }, // Brown shirt
];

// Chiptune sound generator using Web Audio API
function createAudioContext(): AudioContext | null {
  try {
    return new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  } catch {
    return null;
  }
}

function playShootSound(audioCtx: AudioContext) {
  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();

  oscillator.type = "square";
  oscillator.frequency.setValueAtTime(150, audioCtx.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(30, audioCtx.currentTime + 0.1);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1000, audioCtx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.1);

  gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);

  oscillator.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator.start(audioCtx.currentTime);
  oscillator.stop(audioCtx.currentTime + 0.1);
}

function playHitSound(audioCtx: AudioContext) {
  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  oscillator.type = "square";
  oscillator.frequency.setValueAtTime(440, audioCtx.currentTime);
  oscillator.frequency.setValueAtTime(220, audioCtx.currentTime + 0.05);

  gainNode.gain.setValueAtTime(0.15, audioCtx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator.start(audioCtx.currentTime);
  oscillator.stop(audioCtx.currentTime + 0.1);
}

function playDeathSound(audioCtx: AudioContext) {
  const oscillator1 = audioCtx.createOscillator();
  const oscillator2 = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();

  oscillator1.type = "square";
  oscillator1.frequency.setValueAtTime(400, audioCtx.currentTime);
  oscillator1.frequency.exponentialRampToValueAtTime(50, audioCtx.currentTime + 0.3);

  oscillator2.type = "sawtooth";
  oscillator2.frequency.setValueAtTime(200, audioCtx.currentTime);
  oscillator2.frequency.exponentialRampToValueAtTime(25, audioCtx.currentTime + 0.3);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(2000, audioCtx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(200, audioCtx.currentTime + 0.3);

  gainNode.gain.setValueAtTime(0.25, audioCtx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);

  oscillator1.connect(filter);
  oscillator2.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator1.start(audioCtx.currentTime);
  oscillator2.start(audioCtx.currentTime);
  oscillator1.stop(audioCtx.currentTime + 0.3);
  oscillator2.stop(audioCtx.currentTime + 0.3);
}

interface PlayerMesh extends THREE.Group {
  hpBarFill?: THREE.Mesh;
  hpBarBg?: THREE.Mesh;
}

function createHumanoid(skinColor: number, shirtColor: number, pantsColor: number): PlayerMesh {
  const group = new THREE.Group() as PlayerMesh;

  const skinMaterial = new THREE.MeshLambertMaterial({ color: skinColor });
  const shirtMaterial = new THREE.MeshLambertMaterial({ color: shirtColor });
  const pantsMaterial = new THREE.MeshLambertMaterial({ color: pantsColor });
  const gunMaterial = new THREE.MeshLambertMaterial({ color: 0x333333 });

  const headGeom = new THREE.BoxGeometry(0.35, 0.4, 0.35);
  const head = new THREE.Mesh(headGeom, skinMaterial);
  head.position.set(0, 1.65, 0);
  group.add(head);

  const torsoGeom = new THREE.BoxGeometry(0.5, 0.6, 0.25);
  const torso = new THREE.Mesh(torsoGeom, shirtMaterial);
  torso.position.set(0, 1.15, 0);
  group.add(torso);

  const armGeom = new THREE.BoxGeometry(0.15, 0.55, 0.15);
  const leftArm = new THREE.Mesh(armGeom, shirtMaterial);
  leftArm.position.set(-0.35, 1.15, 0);
  group.add(leftArm);

  const rightArm = new THREE.Mesh(armGeom, shirtMaterial);
  rightArm.position.set(0.35, 1.15, -0.1);
  rightArm.rotation.x = -0.3;
  group.add(rightArm);

  const handGeom = new THREE.BoxGeometry(0.12, 0.15, 0.12);
  const rightHand = new THREE.Mesh(handGeom, skinMaterial);
  rightHand.position.set(0.35, 0.85, -0.2);
  group.add(rightHand);

  const gunBodyGeom = new THREE.BoxGeometry(0.08, 0.12, 0.35);
  const gunBody = new THREE.Mesh(gunBodyGeom, gunMaterial);
  gunBody.position.set(0.35, 0.85, -0.4);
  group.add(gunBody);

  const gunHandleGeom = new THREE.BoxGeometry(0.06, 0.15, 0.08);
  const gunHandle = new THREE.Mesh(gunHandleGeom, gunMaterial);
  gunHandle.position.set(0.35, 0.77, -0.28);
  group.add(gunHandle);

  const legGeom = new THREE.BoxGeometry(0.18, 0.7, 0.18);
  const leftLeg = new THREE.Mesh(legGeom, pantsMaterial);
  leftLeg.position.set(-0.12, 0.35, 0);
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeom, pantsMaterial);
  rightLeg.position.set(0.12, 0.35, 0);
  group.add(rightLeg);

  const footGeom = new THREE.BoxGeometry(0.18, 0.1, 0.25);
  const shoesMaterial = new THREE.MeshLambertMaterial({ color: 0x222222 });
  const leftFoot = new THREE.Mesh(footGeom, shoesMaterial);
  leftFoot.position.set(-0.12, 0.05, 0.03);
  group.add(leftFoot);

  const rightFoot = new THREE.Mesh(footGeom, shoesMaterial);
  rightFoot.position.set(0.12, 0.05, 0.03);
  group.add(rightFoot);

  // HP Bar background (dark)
  const hpBarBgGeom = new THREE.BoxGeometry(0.8, 0.1, 0.05);
  const hpBarBgMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
  const hpBarBg = new THREE.Mesh(hpBarBgGeom, hpBarBgMat);
  hpBarBg.position.set(0, 2.1, 0);
  group.add(hpBarBg);
  group.hpBarBg = hpBarBg;

  // HP Bar fill (green)
  const hpBarFillGeom = new THREE.BoxGeometry(0.75, 0.08, 0.06);
  const hpBarFillMat = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
  const hpBarFill = new THREE.Mesh(hpBarFillGeom, hpBarFillMat);
  hpBarFill.position.set(0, 2.1, 0);
  group.add(hpBarFill);
  group.hpBarFill = hpBarFill;

  return group;
}

// Map Selection Component
function MapSelection({ onSelectMap }: { onSelectMap: (map: GameMap) => void }) {
  const { data, isLoading, error } = db.useQuery({ maps: {} });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-orange-500 font-mono text-2xl animate-pulse">
          LOADING...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-red-500 font-mono text-xl">
          Error loading maps: {error.message}
        </div>
      </div>
    );
  }

  const maps = data?.maps || [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 overflow-hidden">
      {/* Polygon background decorations */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-20 -left-20 w-96 h-96 bg-orange-500/5 rotate-45 transform" />
        <div className="absolute top-1/4 -right-32 w-64 h-64 bg-orange-500/5 rotate-12 transform" />
        <div className="absolute bottom-20 left-1/4 w-80 h-80 bg-orange-500/5 -rotate-12 transform" />
        <div className="absolute -bottom-10 right-1/3 w-48 h-48 bg-orange-500/5 rotate-45 transform" />
        {/* Grid lines */}
        <div className="absolute inset-0 opacity-5">
          <div className="h-full w-full" style={{
            backgroundImage: `
              linear-gradient(rgba(255,165,0,0.3) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255,165,0,0.3) 1px, transparent 1px)
            `,
            backgroundSize: '50px 50px'
          }} />
        </div>
      </div>

      {/* Header */}
      <header className="relative z-10 pt-8 pb-4 px-8">
        <div className="max-w-6xl mx-auto">
          <div className="relative">
            {/* Angled background */}
            <div className="absolute inset-0 bg-gradient-to-r from-orange-600 to-orange-500 transform -skew-x-3" />
            <div className="relative px-8 py-4">
              <h1 className="text-4xl font-bold tracking-wider text-white font-mono uppercase">
                COUNTER-STRIKE
              </h1>
              <p className="text-orange-200 font-mono text-sm mt-1 tracking-wide">
                SELECT MAP
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Map Grid */}
      <main className="relative z-10 px-8 py-8">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {maps.map((map) => (
              <button
                key={map.id}
                onClick={() => onSelectMap(map)}
                className="group relative overflow-hidden bg-slate-800/80 border-2 border-slate-700 hover:border-orange-500 transition-all duration-200 text-left"
                style={{
                  clipPath: 'polygon(0 0, calc(100% - 20px) 0, 100% 20px, 100% 100%, 20px 100%, 0 calc(100% - 20px))'
                }}
              >
                {/* Map preview placeholder with polygon pattern */}
                <div className="h-40 bg-gradient-to-br from-slate-700 to-slate-800 relative overflow-hidden">
                  {/* Polygon decoration */}
                  <div className="absolute inset-0">
                    <svg className="w-full h-full opacity-20" viewBox="0 0 200 100" preserveAspectRatio="none">
                      <polygon points="0,100 50,60 100,80 150,40 200,70 200,100" fill="currentColor" className="text-orange-500" />
                      <polygon points="0,100 30,70 80,90 130,50 180,80 200,60 200,100" fill="currentColor" className="text-slate-600" />
                    </svg>
                  </div>
                  {/* Map icon */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-20 h-20 border-4 border-slate-600 group-hover:border-orange-500/50 transition-colors relative">
                      <div className="absolute top-2 left-2 w-6 h-6 bg-slate-600 group-hover:bg-orange-500/50 transition-colors" />
                      <div className="absolute bottom-2 right-2 w-8 h-4 bg-slate-600 group-hover:bg-orange-500/50 transition-colors" />
                      <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-3 h-3 bg-orange-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  </div>
                  {/* Corner accent */}
                  <div className="absolute top-0 right-0 w-0 h-0 border-l-[40px] border-l-transparent border-t-[40px] border-t-orange-500/20 group-hover:border-t-orange-500/40 transition-colors" />
                </div>

                {/* Map info */}
                <div className="p-4 bg-slate-900/50">
                  <h3 className="text-xl font-mono font-bold text-white group-hover:text-orange-400 transition-colors uppercase tracking-wide">
                    {map.name}
                  </h3>
                  <div className="flex items-center gap-2 mt-2">
                    <div className="h-1 flex-1 bg-slate-700 group-hover:bg-orange-500/30 transition-colors" />
                    <span className="text-xs font-mono text-slate-500 group-hover:text-orange-400 transition-colors">
                      CLICK TO JOIN
                    </span>
                    <div className="h-1 flex-1 bg-slate-700 group-hover:bg-orange-500/30 transition-colors" />
                  </div>
                </div>

                {/* Hover glow */}
                <div className="absolute inset-0 bg-orange-500/0 group-hover:bg-orange-500/5 transition-colors pointer-events-none" />
              </button>
            ))}
          </div>

          {maps.length === 0 && (
            <div className="text-center py-20">
              <div className="text-slate-500 font-mono text-xl">NO MAPS AVAILABLE</div>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 fixed bottom-0 left-0 right-0 px-8 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="text-slate-600 font-mono text-sm">
            {maps.length} MAPS LOADED
          </div>
          <div className="flex items-center gap-4">
            <div className="h-2 w-2 bg-green-500 animate-pulse" />
            <span className="text-slate-500 font-mono text-sm">ONLINE</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

// Game Component - takes a mapId
function Game({ mapId, mapName, onExit }: { mapId: string; mapName: string; onExit: () => void }) {
  // Room for presence and topics - uses mapId as room id (memoized for hook stability)
  const room = useMemo(() => db.room("arena", mapId), [mapId]);
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const [playerCount, setPlayerCount] = useState(1);
  const [hp, setHp] = useState(100);
  const [kills, setKills] = useState(0);

  // Player's own color (randomly assigned on mount)
  const [myColor] = useState(() => playerOutfits[Math.floor(Math.random() * playerOutfits.length)]);

  // Player position state
  const positionRef = useRef({ x: 0, y: 1.6, z: 0, rotationY: 0 });
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  // Audio context
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Use Instant presence
  const { user, peers, publishPresence } = room.usePresence({
    initialPresence: {
      x: (Math.random() - 0.5) * 30,
      y: 1.6,
      z: (Math.random() - 0.5) * 30,
      rotationY: 0,
      hp: 100,
      color: myColor,
    },
  });

  // Publish shot topic
  const publishShot = room.usePublishTopic("shot");

  // Store refs for use in callbacks
  const publishPresenceRef = useRef(publishPresence);
  const publishShotRef = useRef(publishShot);
  const hpRef = useRef(hp);

  useEffect(() => {
    publishPresenceRef.current = publishPresence;
  }, [publishPresence]);

  useEffect(() => {
    publishShotRef.current = publishShot;
  }, [publishShot]);

  useEffect(() => {
    hpRef.current = hp;
  }, [hp]);

  // Listen for incoming shots
  room.useTopicEffect("shot", (event) => {
    // Check if we're NOT the target
    if (!user?.peerId || user.peerId !== event.targetId) {
      return; // Not for us
    }

    // Initialize audio on first interaction
    if (!audioCtxRef.current) {
      audioCtxRef.current = createAudioContext();
    }

    // We got hit!
    const newHp = Math.max(0, hpRef.current - event.damage);
    setHp(newHp);

    if (audioCtxRef.current) {
      if (newHp <= 0) {
        playDeathSound(audioCtxRef.current);
      } else {
        playHitSound(audioCtxRef.current);
      }
    }

    // Respawn if dead
    if (newHp <= 0) {
      const newX = (Math.random() - 0.5) * 30;
      const newZ = (Math.random() - 0.5) * 30;

      // Reset HP
      setTimeout(() => {
        setHp(100);
        // Move camera to new position
        if (cameraRef.current) {
          cameraRef.current.position.set(newX, 1.6, newZ);
          positionRef.current = { x: newX, y: 1.6, z: newZ, rotationY: 0 };
        }
        // Publish new position
        publishPresenceRef.current({
          x: newX,
          y: 1.6,
          z: newZ,
          rotationY: 0,
          hp: 100,
          color: myColor,
        });
      }, 500);
    } else {
      // Update presence with new HP
      publishPresenceRef.current({
        ...positionRef.current,
        hp: newHp,
        color: myColor,
      });
    }
  });

  // Update player count
  useEffect(() => {
    setPlayerCount(1 + Object.keys(peers).length);
  }, [peers]);

  // Refs to track Three.js objects for other players
  const peerMeshesRef = useRef<Map<string, PlayerMesh>>(new Map());
  const sceneRef = useRef<THREE.Scene | null>(null);

  // Store peers in a ref so the animation loop can access them
  const peersRef = useRef(peers);
  // Update ref immediately (not in useEffect) for faster updates
  peersRef.current = peers;

  useEffect(() => {
    if (!containerRef.current) return;

    // Clear any existing canvases (handles StrictMode double-mount)
    while (containerRef.current.firstChild) {
      containerRef.current.removeChild(containerRef.current.firstChild);
    }

    // Initialize audio context
    audioCtxRef.current = createAudioContext();

    // Scene setup
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x87ceeb);

    // Camera setup
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    cameraRef.current = camera;

    // Set initial position
    const startX = (Math.random() - 0.5) * 30;
    const startZ = (Math.random() - 0.5) * 30;
    camera.position.set(startX, 1.6, startZ);
    positionRef.current = { x: startX, y: 1.6, z: startZ, rotationY: 0 };

    // First-person gun
    const gunGroup = new THREE.Group();
    const gunMaterial = new THREE.MeshLambertMaterial({ color: 0x2a2a2a });
    const handMaterial = new THREE.MeshLambertMaterial({ color: myColor.skin });

    const handGeom = new THREE.BoxGeometry(0.12, 0.15, 0.2);
    const hand = new THREE.Mesh(handGeom, handMaterial);
    hand.position.set(0, -0.08, -0.15);
    gunGroup.add(hand);

    const gunBodyGeom = new THREE.BoxGeometry(0.06, 0.08, 0.35);
    const gunBody = new THREE.Mesh(gunBodyGeom, gunMaterial);
    gunBody.position.set(0, 0, -0.25);
    gunGroup.add(gunBody);

    const gunSlideGeom = new THREE.BoxGeometry(0.055, 0.06, 0.28);
    const gunSlide = new THREE.Mesh(gunSlideGeom, new THREE.MeshLambertMaterial({ color: 0x1a1a1a }));
    gunSlide.position.set(0, 0.05, -0.22);
    gunGroup.add(gunSlide);

    const gunHandleGeom = new THREE.BoxGeometry(0.05, 0.14, 0.1);
    const gunHandle = new THREE.Mesh(gunHandleGeom, gunMaterial);
    gunHandle.position.set(0, -0.1, -0.12);
    gunHandle.rotation.x = 0.2;
    gunGroup.add(gunHandle);

    const frontSightGeom = new THREE.BoxGeometry(0.015, 0.025, 0.015);
    const frontSight = new THREE.Mesh(frontSightGeom, new THREE.MeshLambertMaterial({ color: 0x111111 }));
    frontSight.position.set(0, 0.09, -0.4);
    gunGroup.add(frontSight);

    // Gun recoil state
    const gunRestPosition = new THREE.Vector3(0.25, -0.22, -0.4);
    const gunRestRotation = new THREE.Euler(0, -0.1, 0);
    gunGroup.position.copy(gunRestPosition);
    gunGroup.rotation.copy(gunRestRotation);
    camera.add(gunGroup);
    scene.add(camera);

    let recoilTime = 0;
    const recoilDuration = 100;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    rendererRef.current = renderer;
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    containerRef.current.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 20, 10);
    scene.add(directionalLight);

    // Ground
    const groundGeometry = new THREE.BoxGeometry(100, 0.5, 100);
    const groundMaterial = new THREE.MeshLambertMaterial({ color: 0x228b22 });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.position.y = -0.25;
    scene.add(ground);

    // Walls
    const wallMaterial = new THREE.MeshLambertMaterial({ color: 0x808080 });
    const wallHeight = 5;
    const arenaSize = 40;

    const walls = [
      { pos: [0, wallHeight / 2, -arenaSize / 2], size: [arenaSize, wallHeight, 1] },
      { pos: [0, wallHeight / 2, arenaSize / 2], size: [arenaSize, wallHeight, 1] },
      { pos: [-arenaSize / 2, wallHeight / 2, 0], size: [1, wallHeight, arenaSize] },
      { pos: [arenaSize / 2, wallHeight / 2, 0], size: [1, wallHeight, arenaSize] },
    ];

    walls.forEach(({ pos, size }) => {
      const wallGeometry = new THREE.BoxGeometry(size[0], size[1], size[2]);
      const wall = new THREE.Mesh(wallGeometry, wallMaterial);
      wall.position.set(pos[0], pos[1], pos[2]);
      scene.add(wall);
    });

    // Obstacles
    const obstacleMaterial = new THREE.MeshLambertMaterial({ color: 0x654321 });
    for (let i = 0; i < 10; i++) {
      const size = 1 + Math.random() * 3;
      const obstacleGeometry = new THREE.BoxGeometry(size, size, size);
      const obstacle = new THREE.Mesh(obstacleGeometry, obstacleMaterial);
      obstacle.position.set(
        (Math.random() - 0.5) * (arenaSize - 10),
        size / 2,
        (Math.random() - 0.5) * (arenaSize - 10)
      );
      scene.add(obstacle);
    }

    // Movement state
    const moveState = { forward: false, backward: false, left: false, right: false };

    // Mouse look
    let yaw = 0;
    let pitch = 0;
    const mouseSensitivity = 0.002;

    // Raycaster for shooting
    const raycaster = new THREE.Raycaster();
    const screenCenter = new THREE.Vector2(0, 0);

    // Shooting handler
    const onShoot = (event: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement) return;
      if (event.button !== 0) return;

      // Trigger recoil
      recoilTime = recoilDuration;

      // Play shoot sound
      if (audioCtxRef.current) {
        playShootSound(audioCtxRef.current);
      }

      // Raycast to check for hits
      raycaster.setFromCamera(screenCenter, camera);

      // Get all peer meshes
      const peerMeshes: THREE.Object3D[] = [];
      const meshToPeerId = new Map<THREE.Object3D, string>();

      peerMeshesRef.current.forEach((mesh, odlPeerId) => {
        mesh.traverse((child) => {
          peerMeshes.push(child);
          meshToPeerId.set(child, odlPeerId);
        });
      });

      const intersects = raycaster.intersectObjects(peerMeshes, false);

      if (intersects.length > 0) {
        // Find which peer we hit
        let hitPeerId: string | null = null;
        for (const intersect of intersects) {
          let obj: THREE.Object3D | null = intersect.object;
          while (obj) {
            const pid = meshToPeerId.get(obj);
            if (pid) {
              hitPeerId = pid;
              break;
            }
            obj = obj.parent;
          }
          if (hitPeerId) break;
        }

        if (hitPeerId) {
          // Publish shot event
          publishShotRef.current({
            targetId: hitPeerId,
            damage: 34,
          });

          // Check if this kills the target
          const targetPeer = peersRef.current[hitPeerId];
          if (targetPeer) {
            const targetHp = (targetPeer.hp as number) || 100;
            if (targetHp - 34 <= 0) {
              setKills((k) => k + 1);
            }
          }

          // Play hit confirmation sound
          if (audioCtxRef.current) {
            playHitSound(audioCtxRef.current);
          }
        }
      }
    };

    document.addEventListener("mousedown", onShoot);

    // Pointer lock
    renderer.domElement.addEventListener("click", () => {
      if (document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock();
      }
    });

    // Mouse move
    const onMouseMove = (event: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement) return;
      yaw -= event.movementX * mouseSensitivity;
      pitch -= event.movementY * mouseSensitivity;
      pitch = Math.max(-Math.PI / 2 + 0.1, Math.min(Math.PI / 2 - 0.1, pitch));
      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
    };

    document.addEventListener("mousemove", onMouseMove);

    // Keyboard
    const onKeyDown = (event: KeyboardEvent) => {
      switch (event.code) {
        case "KeyW": case "ArrowUp": moveState.forward = true; break;
        case "KeyS": case "ArrowDown": moveState.backward = true; break;
        case "KeyA": case "ArrowLeft": moveState.left = true; break;
        case "KeyD": case "ArrowRight": moveState.right = true; break;
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      switch (event.code) {
        case "KeyW": case "ArrowUp": moveState.forward = false; break;
        case "KeyS": case "ArrowDown": moveState.backward = false; break;
        case "KeyA": case "ArrowLeft": moveState.left = false; break;
        case "KeyD": case "ArrowRight": moveState.right = false; break;
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);

    // Movement speed
    const moveSpeed = 0.15;

    // Presence update throttle
    let lastPresenceUpdate = 0;
    const presenceUpdateInterval = 50;
    let lastTime = performance.now();

    // Animation loop
    const animate = () => {
      const currentTime = performance.now();
      const deltaTime = currentTime - lastTime;
      lastTime = currentTime;

      // Gun recoil animation
      if (recoilTime > 0) {
        recoilTime -= deltaTime;
        const recoilProgress = recoilTime / recoilDuration;
        const kickAmount = Math.sin(recoilProgress * Math.PI) * 0.08;
        gunGroup.position.z = gunRestPosition.z + kickAmount;
        gunGroup.position.y = gunRestPosition.y + kickAmount * 0.5;
        gunGroup.rotation.x = gunRestRotation.x - kickAmount * 2;
      } else {
        gunGroup.position.copy(gunRestPosition);
        gunGroup.rotation.copy(gunRestRotation);
      }

      // Movement
      const direction = new THREE.Vector3();
      camera.getWorldDirection(direction);
      direction.y = 0;
      direction.normalize();

      const right = new THREE.Vector3();
      right.crossVectors(direction, new THREE.Vector3(0, 1, 0));

      if (moveState.forward) camera.position.addScaledVector(direction, moveSpeed);
      if (moveState.backward) camera.position.addScaledVector(direction, -moveSpeed);
      if (moveState.left) camera.position.addScaledVector(right, -moveSpeed);
      if (moveState.right) camera.position.addScaledVector(right, moveSpeed);

      // Keep in bounds
      const bound = arenaSize / 2 - 1;
      camera.position.x = Math.max(-bound, Math.min(bound, camera.position.x));
      camera.position.z = Math.max(-bound, Math.min(bound, camera.position.z));

      // Publish presence
      const now = performance.now();
      if (now - lastPresenceUpdate > presenceUpdateInterval) {
        const newPos = { x: camera.position.x, y: camera.position.y, z: camera.position.z, rotationY: yaw };
        const posChanged =
          Math.abs(newPos.x - positionRef.current.x) > 0.01 ||
          Math.abs(newPos.z - positionRef.current.z) > 0.01 ||
          Math.abs(newPos.rotationY - positionRef.current.rotationY) > 0.01;

        if (posChanged) {
          console.log("Publishing presence - pos changed:",
            "dx:", (newPos.x - positionRef.current.x).toFixed(4),
            "dz:", (newPos.z - positionRef.current.z).toFixed(4),
            "drot:", (newPos.rotationY - positionRef.current.rotationY).toFixed(4)
          );
          positionRef.current = newPos;
          publishPresenceRef.current({
            x: newPos.x,
            y: newPos.y,
            z: newPos.z,
            rotationY: newPos.rotationY,
            hp: hpRef.current,
            color: myColor,
          });
        }
        lastPresenceUpdate = now;
      }

      // Update peer meshes
      const currentPeers = peersRef.current;
      const currentPeerIds = new Set(Object.keys(currentPeers));
      const existingPeerIds = new Set(peerMeshesRef.current.keys());

      existingPeerIds.forEach((odlPeerId) => {
        if (!currentPeerIds.has(odlPeerId)) {
          const mesh = peerMeshesRef.current.get(odlPeerId);
          if (mesh) {
            scene.remove(mesh);
            peerMeshesRef.current.delete(odlPeerId);
          }
        }
      });

      Object.entries(currentPeers).forEach(([peerId, peer]) => {
        const peerX = peer.x as number | undefined;
        const peerZ = peer.z as number | undefined;
        const peerRotationY = (peer.rotationY as number | undefined) || 0;
        const peerHp = (peer.hp as number | undefined) ?? 100;
        const peerColor = peer.color as { skin: number; shirt: number; pants: number } | undefined;

        if (typeof peerX !== "number" || typeof peerZ !== "number") {
          console.log("Invalid peer data:", peerId, { peerX, peerZ });
          return;
        }

        let peerMesh = peerMeshesRef.current.get(peerId);

        if (!peerMesh) {
          const color = peerColor || playerOutfits[0];
          console.log("Creating mesh for peer:", peerId, "at", peerX.toFixed(2), peerZ.toFixed(2), "color:", color);
          peerMesh = createHumanoid(color.skin, color.shirt, color.pants);
          peerMesh.position.set(peerX, 0, peerZ);
          scene.add(peerMesh);
          peerMeshesRef.current.set(peerId, peerMesh);
          console.log("Mesh created, scene children:", scene.children.length);
        }

        // Log mesh updates occasionally
        if (Math.random() < 0.005) {
          console.log("Updating peer mesh:", peerId.slice(0, 8), "pos:", peerX.toFixed(1), peerZ.toFixed(1), "hp:", peerHp, "visible:", peerMesh.visible);
        }

        // Hide dead players
        if (peerHp <= 0) {
          peerMesh.visible = false;
          return;
        }
        peerMesh.visible = true;

        peerMesh.position.lerp(new THREE.Vector3(peerX, 0, peerZ), 0.3);

        let rotationDiff = peerRotationY - peerMesh.rotation.y;
        if (rotationDiff > Math.PI) rotationDiff -= Math.PI * 2;
        if (rotationDiff < -Math.PI) rotationDiff += Math.PI * 2;
        peerMesh.rotation.y += rotationDiff * 0.3;

        // Update HP bar
        if (peerMesh.hpBarFill) {
          const hpPercent = Math.max(0, peerHp / 100);
          peerMesh.hpBarFill.scale.x = hpPercent;
          peerMesh.hpBarFill.position.x = -0.375 * (1 - hpPercent);

          // Update HP bar color based on health
          const mat = peerMesh.hpBarFill.material as THREE.MeshBasicMaterial;
          if (peerHp <= 33) {
            mat.color.setHex(0xff0000); // Red
          } else if (peerHp <= 66) {
            mat.color.setHex(0xffff00); // Yellow
          } else {
            mat.color.setHex(0x00ff00); // Green
          }
        }

        // Make HP bar face the camera
        if (peerMesh.hpBarBg && peerMesh.hpBarFill) {
          peerMesh.hpBarBg.lookAt(camera.position);
          peerMesh.hpBarFill.lookAt(camera.position);
        }
      });

      renderer.render(scene, camera);
      animationFrameId = requestAnimationFrame(animate);
    };

    let animationFrameId = requestAnimationFrame(animate);

    // Resize handler
    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener("resize", onResize);

    // Cleanup
    return () => {
      cancelAnimationFrame(animationFrameId);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("mousedown", onShoot);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      rendererRef.current = null;
      if (containerRef.current && renderer.domElement.parentNode === containerRef.current) {
        containerRef.current.removeChild(renderer.domElement);
      }
    };
  }, [myColor]);

  return (
    <div className="relative w-full h-screen overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />

      {/* Crosshair */}
      <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 pointer-events-none">
        <div className="relative w-6 h-6">
          <div className="absolute top-1/2 left-0 w-full h-0.5 bg-white transform -translate-y-1/2 shadow-[0_0_2px_black]" />
          <div className="absolute left-1/2 top-0 h-full w-0.5 bg-white transform -translate-x-1/2 shadow-[0_0_2px_black]" />
        </div>
      </div>

      {/* HUD */}
      <div className="absolute top-4 left-4 text-white font-mono text-lg space-y-2">
        <div className="bg-black/70 px-3 py-2 border-l-4 border-orange-500">
          <span className="text-orange-400 text-sm">MAP:</span> {mapName}
        </div>
        <div className="bg-black/50 px-3 py-2 rounded">
          HP: <span className={hp <= 33 ? "text-red-500" : hp <= 66 ? "text-yellow-500" : "text-green-500"}>{hp}</span>
        </div>
        <div className="bg-black/50 px-3 py-2 rounded">
          Kills: {kills}
        </div>
        <div className="bg-black/50 px-3 py-2 rounded">
          Players: {playerCount}
        </div>
      </div>

      {/* Exit button */}
      <button
        onClick={onExit}
        className="absolute top-4 right-4 bg-slate-800/80 hover:bg-slate-700 border-2 border-slate-600 hover:border-orange-500 text-white font-mono px-4 py-2 transition-colors"
        style={{
          clipPath: 'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))'
        }}
      >
        EXIT
      </button>

      {/* Death screen */}
      {hp <= 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-red-900/50 pointer-events-none">
          <div className="text-white text-center font-mono">
            <h1 className="text-6xl mb-4">YOU DIED</h1>
            <p className="text-xl">Respawning...</p>
          </div>
        </div>
      )}
    </div>
  );
}

// Main Page Component
export default function Page() {
  const [selectedMap, setSelectedMap] = useState<GameMap | null>(null);

  if (selectedMap) {
    return (
      <Game
        mapId={selectedMap.id}
        mapName={selectedMap.name}
        onExit={() => setSelectedMap(null)}
      />
    );
  }

  return <MapSelection onSelectMap={setSelectedMap} />;
}
