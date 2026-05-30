import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CustomerNPC, FoodType, OrderType, QTEType, FOOD_INFO, isBuildingAt, isPositionOnStreet, PICKUP_DEPOTS, getStreetCorrectedPosition, MAP_BUILDINGS } from '../types';
import { arcadeAudio } from '../audio';

interface GameSceneProps {
  playerLevel: number;
  activeOrder: any; // 当前任务
  isRunState: boolean; // 是否处于跑单状态
  nitroLevel: number; // 0, 1, 2, 3
  setNitroLevel: React.Dispatch<React.SetStateAction<number>>;
  onDeliverSuccess: (customer: CustomerNPC, baseReward: number, multiplier: number) => void;
  onCoinCollected: (amount: number) => void;
  onExpGained: (amount: number) => void;
  onTokenGained: (amount: number) => void;
  onTrickTriggered: (trickName: string, desc: string, score: number) => void;
  onCollisionOccurred: (lostPercent: number) => void;
  onFoodPicked: (foodType: FoodType) => void;
  onQTETrigger: (type: QTEType, targetClicks: number, onComplete: (success: boolean) => void) => void;
  skillStates: { [key: string]: { currentCD: number; durationLeft: number } };
  joystickInput: { x: number; y: number } | null;
  triggerSpawnFoodRain: boolean;
  triggerMagneticActive: boolean;
  boostActive: boolean;
  setBoostActive: (b: boolean) => void;
  onSetPlayerPosition: (pos: [number, number, number]) => void;
  foodBag: Record<FoodType, number>;
  onFoodDeducted: (foodType: FoodType, amount: number) => void;
}

export default function GameScene({
  playerLevel,
  activeOrder,
  isRunState,
  nitroLevel,
  setNitroLevel,
  onDeliverSuccess,
  onCoinCollected,
  onExpGained,
  onTokenGained,
  onTrickTriggered,
  onCollisionOccurred,
  onFoodPicked,
  onQTETrigger,
  skillStates,
  joystickInput,
  triggerSpawnFoodRain,
  triggerMagneticActive,
  boostActive,
  setBoostActive,
  onSetPlayerPosition,
  foodBag,
  onFoodDeducted,
}: GameSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  
  // 物理与状态引用（保存在 ref 中避免重新渲染，获得 60fps 的超速动画表现）
  const stateRef = useRef({
    player: {
      x: 0,
      y: 0,
      z: 15,
      vx: 0,
      vz: 0,
      vy: 0,
      angle: -Math.PI / 2,
      onGround: true,
      maxSpeed: 14 + (playerLevel - 1) * 2, // 随等级变化
    },
    // 跳跃交替
    jumpCount: 0,
    jumpRotation: { type: 'NONE', progress: 0 },
    // 键盘
    keys: { w: false, s: false, a: false, d: false, space: false },
    // 氮气加成
    nitroAccumulation: 0, // 0 到 100 表示积累
    // 贴墙时间计数
    wallRideTimer: 0,
    wallRideActive: false,
    // 高速行驶时间计数
    highSpeedTimer: 0,
    // 是否正在播放电影级“刹车特写”镜头
    cinematicDelivery: {
      isActive: false,
      npcId: '',
      elapsed: 0,
      targetPos: new THREE.Vector3(),
      npcPos: new THREE.Vector3(),
      duration: 1.0,
    },
    // 磁力距离与时间
    magneticRange: 0,
    magneticTimer: 0,
    lastFoodAlertTime: 0,
    isSuperBrakeActive: false,
    bananaSlip: {
      isActive: false,
      elapsed: 0,
    },
    cameraOrbit: {
      yaw: Math.PI / 2, // 初始置于主角（-PI/2）尾部 180 度也即 PI/2 方向
      pitch: 0.35,      // 仰角（弧度）
      distance: 7.5,    // 距主角距离
      isDragging: false,
    },
  });

  const [physicsDebug, setPhysicsDebug] = useState({ speed: 0, height: 0 });

  useEffect(() => {
    stateRef.current.player.maxSpeed = 14 + (playerLevel - 1) * 2;
  }, [playerLevel]);

  // 使用一个 refs 包裹所有传入 props，供长生命周期 Three.js 循环中在不触发组件实例完全重建的前提下，读取到最新反应式的状态
  const propsRef = useRef({
    playerLevel,
    activeOrder,
    isRunState,
    nitroLevel,
    setNitroLevel,
    onDeliverSuccess,
    onCoinCollected,
    onExpGained,
    onTokenGained,
    onTrickTriggered,
    onCollisionOccurred,
    onFoodPicked,
    onQTETrigger,
    skillStates,
    joystickInput,
    triggerSpawnFoodRain,
    triggerMagneticActive,
    boostActive,
    setBoostActive,
    onSetPlayerPosition,
    foodBag,
    onFoodDeducted,
  });

  useEffect(() => {
    propsRef.current = {
      playerLevel,
      activeOrder,
      isRunState,
      nitroLevel,
      setNitroLevel,
      onDeliverSuccess,
      onCoinCollected,
      onExpGained,
      onTokenGained,
      onTrickTriggered,
      onCollisionOccurred,
      onFoodPicked,
      onQTETrigger,
      skillStates,
      joystickInput,
      triggerSpawnFoodRain,
      triggerMagneticActive,
      boostActive,
      setBoostActive,
      onSetPlayerPosition,
      foodBag,
      onFoodDeducted,
    };
  }, [
    playerLevel,
    activeOrder,
    isRunState,
    nitroLevel,
    setNitroLevel,
    onDeliverSuccess,
    onCoinCollected,
    onExpGained,
    onTokenGained,
    onTrickTriggered,
    onCollisionOccurred,
    onFoodPicked,
    onQTETrigger,
    skillStates,
    joystickInput,
    triggerSpawnFoodRain,
    triggerMagneticActive,
    boostActive,
    setBoostActive,
    onSetPlayerPosition,
    foodBag,
    onFoodDeducted,
  ]);

  // 处理键盘操作
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') stateRef.current.keys.w = true;
      if (k === 's' || e.key === 'ArrowDown') stateRef.current.keys.s = true;
      if (k === 'a' || e.key === 'ArrowLeft') stateRef.current.keys.a = true;
      if (k === 'd' || e.key === 'ArrowRight') stateRef.current.keys.d = true;
      if (e.key === ' ' || k === 'space') {
        stateRef.current.keys.space = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') stateRef.current.keys.w = false;
      if (k === 's' || e.key === 'ArrowDown') stateRef.current.keys.s = false;
      if (k === 'a' || e.key === 'ArrowLeft') stateRef.current.keys.a = false;
      if (k === 'd' || e.key === 'ArrowRight') stateRef.current.keys.d = false;
      if (e.key === ' ' || k === 'space') {
        stateRef.current.keys.space = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    // 顺便开启声音引擎
    arcadeAudio.startEngine();

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      arcadeAudio.stopEngine();
    };
  }, []);

  // 监听食物雨事件
  const foodRainCount = useRef(0);
  const extraFoods = useRef<{ x: number; z: number; type: FoodType; mesh: THREE.Mesh }[]>([]);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const jumpInitiated = useRef(false);

  useEffect(() => {
    if (triggerSpawnFoodRain && sceneRef.current) {
      // 触发食物雨！在主角周围30单位半径内落下8个食物
      const fTypes: FoodType[] = ['HAMBURGER', 'ICECREAM', 'COOKIES'];
      const px = stateRef.current.player.x;
      const pz = stateRef.current.player.z;
      
      for (let i = 0; i < 8; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 5 + Math.random() * 15;
        const fx = px + Math.sin(angle) * radius;
        const fz = pz + Math.cos(angle) * radius;
        const type = fTypes[Math.floor(Math.random() * fTypes.length)];

        // 创建食物模型
        const color = type === 'HAMBURGER' ? 0xffaa00 : type === 'ICECREAM' ? 0xff80ee : 0xffdd00;
        const geom = new THREE.DodecahedronGeometry(0.8, 1);
        const mat = new THREE.MeshPhongMaterial({ color, emissive: color, emissiveIntensity: 0.3 });
        const mesh = new THREE.Mesh(geom, mat);
        
        mesh.position.set(fx, 15 + Math.random() * 5, fz); // 从天而降
        sceneRef.current.add(mesh);
        
        extraFoods.current.push({ x: fx, z: fz, type, mesh });
      }
      arcadeAudio.playBoost(); // 炫彩下落声音
    }
  }, [triggerSpawnFoodRain]);

  // 监听磁铁激活
  useEffect(() => {
    if (triggerMagneticActive) {
      stateRef.current.magneticRange = 10 + (playerLevel >= 5 ? 2 : 0); // 10级磁铁半径
      stateRef.current.magneticTimer = 5 + (playerLevel >= 4 ? 2 : 0) + (playerLevel === 5 ? 3 : 0); // 秒数
    }
  }, [triggerMagneticActive, playerLevel]);

  // Main Effect for ThreeJS init
  useEffect(() => {
    if (!mountRef.current) return;

    const width = mountRef.current.clientWidth;
    const height = mountRef.current.clientHeight;

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x0c0914); // 深沉迷人的霓虹夜
    scene.fog = new THREE.FogExp2(0x0c0914, 0.015);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    mountRef.current.appendChild(renderer.domElement);

    // 阻止右键默认上下文菜单，支持按住右键拖拽相机
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    let isRightDragging = false;
    let prevMouseX = 0;
    let prevMouseY = 0;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button === 2) {
        isRightDragging = true;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;
        stateRef.current.cameraOrbit.isDragging = true;
        if (mountRef.current) {
          mountRef.current.setPointerCapture(e.pointerId);
        }
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (isRightDragging) {
        const deltaX = e.clientX - prevMouseX;
        const deltaY = e.clientY - prevMouseY;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;

        const sensitivity = 0.007;
        stateRef.current.cameraOrbit.yaw -= deltaX * sensitivity;
        stateRef.current.cameraOrbit.pitch = Math.max(
          -0.1,
          Math.min(1.4, stateRef.current.cameraOrbit.pitch + deltaY * sensitivity)
        );
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.button === 2) {
        isRightDragging = false;
        stateRef.current.cameraOrbit.isDragging = false;
        if (mountRef.current) {
          try {
            mountRef.current.releasePointerCapture(e.pointerId);
          } catch (err) {}
        }
      }
    };

    const element = mountRef.current;
    if (element) {
      element.addEventListener('contextmenu', handleContextMenu);
      element.addEventListener('pointerdown', handlePointerDown);
      element.addEventListener('pointermove', handlePointerMove);
      element.addEventListener('pointerup', handlePointerUp);
    }

    // 霓虹光线
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xff99dd, 0.8);
    dirLight.position.set(30, 80, 20);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const floorLight = new THREE.DirectionalLight(0x4488ff, 0.5);
    floorLight.position.set(-30, 80, -20);
    scene.add(floorLight);

    // 建立城市街道（网格）
    const gridHelper = new THREE.GridHelper(400, 80, 0xff00d4, 0x4d227f);
    gridHelper.position.y = 0.02; // 稍微高于地面，避免被地面 Plane 完全遮挡，提供极佳的速度/移动感知底网
    scene.add(gridHelper);

    // 柏油地面
    const floorGeo = new THREE.PlaneGeometry(500, 500);
    const floorMat = new THREE.MeshPhongMaterial({ color: 0x110c1c, shininess: 30 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // 商家取货点：蛋仔餐厅 (将其设为隐藏或小标志，主要靠 7 个散落在全图的永久品牌地标实体展现)
    const depotGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1); // 尺寸设为极小隐藏，避开与永久实体发生重叠剪裁，同时保持计算一致性
    const depotMat = new THREE.MeshPhongMaterial({ color: 0xff4500, transparent: true, opacity: 0 });
    const depot = new THREE.Mesh(depotGeo, depotMat);
    depot.position.set(0, 1.1, 0);
    scene.add(depot);
    
    // 渲染地图上永久存在、且散布各处的 7 座精美品牌商铺实体 (蛋仔美食街系列)
    PICKUP_DEPOTS.forEach(d => {
      const corrected = getStreetCorrectedPosition(d.position[0], d.position[2], 2.2);
      const px = corrected[0];
      const pz = corrected[2];

      // 1. 餐厅主体店面
      const bGeo = new THREE.BoxGeometry(2.4, 2.8, 2.4);
      const bMat = new THREE.MeshPhongMaterial({ color: d.color, emissive: d.emissive, emissiveIntensity: 0.1, shininess: 50 });
      const shopBase = new THREE.Mesh(bGeo, bMat);
      shopBase.position.set(px, 1.4, pz);
      scene.add(shopBase);

      // 2. 双重遮沿屋顶
      const rGeo = new THREE.BoxGeometry(2.8, 0.4, 2.8);
      const rMat = new THREE.MeshPhongMaterial({ color: 0x221c2c, shininess: 30 });
      const shopRoof = new THREE.Mesh(rGeo, rMat);
      shopRoof.position.set(px, 2.9, pz);
      scene.add(shopRoof);

      // 3. 霓虹招牌支架及发光吊球
      const beamGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.6, 8);
      const beamMat = new THREE.MeshPhongMaterial({ color: 0x333333 });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(px - 0.8, 2.5, pz + 1.3);
      beam.rotation.x = Math.PI / 2;
      scene.add(beam);

      const bulbGeo = new THREE.SphereGeometry(0.25, 12, 12);
      const bulbMat = new THREE.MeshBasicMaterial({ color: d.color });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(px - 0.8, 2.3, pz + 1.5);
      scene.add(bulb);

      // 4. 屋顶标志性巨型 3D 萌化食物雕塑 (让玩家离很远一望便知这里是什么店面)
      let sculpture: THREE.Mesh;
      if (d.foodType === 'HAMBURGER') {
        const sGeo = new THREE.CylinderGeometry(0.8, 0.8, 0.8, 12);
        const sMat = new THREE.MeshPhongMaterial({ color: 0xffaa22, emissive: 0x884400, emissiveIntensity: 0.2 });
        sculpture = new THREE.Mesh(sGeo, sMat);
        sculpture.position.set(px, 3.5, pz);
      } else if (d.foodType === 'ICECREAM') {
        const sGeo = new THREE.ConeGeometry(0.6, 1.2, 12);
        const sMat = new THREE.MeshPhongMaterial({ color: 0xff66b2, emissive: 0xcc0066, emissiveIntensity: 0.2 });
        sculpture = new THREE.Mesh(sGeo, sMat);
        sculpture.position.set(px, 3.6, pz);
      } else {
        const sGeo = new THREE.TorusGeometry(0.5, 0.24, 8, 24);
        const sMat = new THREE.MeshPhongMaterial({ color: 0xffd700, emissive: 0x997700, emissiveIntensity: 0.2 });
        sculpture = new THREE.Mesh(sGeo, sMat);
        sculpture.rotation.x = Math.PI / 2;
        sculpture.position.set(px, 3.5, pz);
      }
      scene.add(sculpture);
    });

    // 取货光环 (适配小尺寸，和送货环一致)
    const ringGeo = new THREE.RingGeometry(1.6, 1.8, 30);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff5500, side: THREE.DoubleSide });
    const depotRing = new THREE.Mesh(ringGeo, ringMat);
    depotRing.rotation.x = -Math.PI / 2;
    depotRing.position.set(0, 0.05, 0);
    scene.add(depotRing);

    // 餐厅小型店招
    const signboardGeo = new THREE.BoxGeometry(2.0, 0.6, 0.2);
    const signboardMat = new THREE.MeshPhongMaterial({ color: 0xffcc00, emissive: 0xff9900, emissiveIntensity: 0.6 });
    const signboard = new THREE.Mesh(signboardGeo, signboardMat);
    signboard.position.set(0, 2.6, 0.8);
    scene.add(signboard);

    // Visual Cargo at Depot (取餐点悬浮货物，被玩家拾取后消失)
    const cargoGroup = new THREE.Group();
    const cargoBoxExt = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.6, 0.8),
      new THREE.MeshPhongMaterial({ color: 0xffcc00, emissive: 0xff9900, emissiveIntensity: 0.3 })
    );
    cargoBoxExt.position.y = 0.3;
    cargoGroup.add(cargoBoxExt);
    const cargoRibbon = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.1, 0.85),
      new THREE.MeshPhongMaterial({ color: 0xff0044 })
    );
    cargoRibbon.position.y = 0.3;
    cargoGroup.add(cargoRibbon);
    scene.add(cargoGroup);

    // 地图主要大楼与障碍物
    const buildings: THREE.Mesh[] = [];
    const buildingParams = MAP_BUILDINGS;

    buildingParams.forEach(p => {
      const geo = new THREE.BoxGeometry(p.w, p.h, p.d);
      const mat = new THREE.MeshPhongMaterial({ color: p.color, transparent: true, opacity: 0.95 });
      const bObj = new THREE.Mesh(geo, mat);
      bObj.position.set(p.x, p.h / 2, p.z);
      scene.add(bObj);
      buildings.push(bObj);

      // 云道线与屋顶，如果需要
      const edge = new THREE.BoxHelper(bObj, 0x00ffff);
      scene.add(edge);
    });

    // 随机蛋城金币（正向拾得，在马路上生成）
    const coins: { mesh: THREE.Mesh; collected: boolean }[] = [];
    for (let c = 0; c < 30; c++) {
      const cGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.15, 12);
      const cMat = new THREE.MeshPhongMaterial({ color: 0xffea00, emissive: 0xffea00, emissiveIntensity: 0.5 });
      const cMesh = new THREE.Mesh(cGeo, cMat);
      
      let cx = 0, cz = 0;
      let placed = false;
      for (let attempt = 0; attempt < 50; attempt++) {
        cx = (Math.random() - 0.5) * 280;
        cz = (Math.random() - 0.5) * 280;
        if (isPositionOnStreet(cx, cz, 1.2) && (Math.abs(cx) > 8 || Math.abs(cz) > 8)) {
          placed = true;
          break;
        }
      }
      if (!placed) {
        cx = (Math.random() - 0.5) * 140;
        cz = (Math.random() - 0.5) * 140;
      }
      cMesh.position.set(cx, 0.6, cz);
      cMesh.rotation.x = Math.PI / 2;
      scene.add(cMesh);
      coins.push({ mesh: cMesh, collected: false });
    }

    // 随机刷新掉落的香蕉皮（在马路上生成）
    const bananaPeels: THREE.Mesh[] = [];
    for (let b = 0; b < 15; b++) {
      const bGeo = new THREE.ConeGeometry(0.4, 0.8, 6);
      const bMat = new THREE.MeshPhongMaterial({ color: 0xffeb3b });
      const pMesh = new THREE.Mesh(bGeo, bMat);
      
      let bx = 0, bz = 0;
      let placed = false;
      for (let attempt = 0; attempt < 50; attempt++) {
        bx = (Math.random() - 0.5) * 280;
        bz = (Math.random() - 0.5) * 280;
        if (isPositionOnStreet(bx, bz, 1.2) && (Math.abs(bx) > 8 || Math.abs(bz) > 8)) {
          placed = true;
          break;
        }
      }
      if (!placed) {
        bx = (Math.random() - 0.5) * 140;
        bz = (Math.random() - 0.5) * 140;
      }
      pMesh.position.set(bx, 0.2, bz);
      scene.add(pMesh);
      bananaPeels.push(pMesh);
    }

    // 道路专属机关
    // 1. 加速带（路政区）
    const boosters: THREE.Mesh[] = [];
    const boosterGeo = new THREE.PlaneGeometry(10, 4); // 长边横跨道路，窄边对齐前进方向
    const boosterMat = new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.7, side: THREE.DoubleSide });
    
    const boost1 = new THREE.Mesh(boosterGeo, boosterMat);
    boost1.rotation.x = -Math.PI / 2;
    boost1.position.set(20, 0.05, 40);
    scene.add(boost1);
    boosters.push(boost1);

    const boost2 = new THREE.Mesh(boosterGeo, boosterMat);
    boost2.rotation.x = -Math.PI / 2;
    boost2.rotation.z = Math.PI / 2;
    boost2.position.set(-40, 0.05, -20);
    scene.add(boost2);
    boosters.push(boost2);

    // 2. 蹦床（TRAMPOLINE）Gimmick 强力垂直弹簧，放置在最高级别建筑旁边的马路上
    const trampolines: THREE.Mesh[] = [];
    const tGeo = new THREE.CylinderGeometry(2, 2, 0.5, 12);
    const tMat = new THREE.MeshPhongMaterial({ color: 0xff0055, emissive: 0xff0055, emissiveIntensity: 0.4 });
    const highBuildings = MAP_BUILDINGS.filter(b => b.isHigh);
    highBuildings.forEach(b => {
      let tx = b.x + 20;
      let tz = b.z;
      if (!isPositionOnStreet(tx, tz, 1.0)) {
        tx = b.x;
        tz = b.z + 20;
      }
      const tramp = new THREE.Mesh(tGeo, tMat);
      tramp.position.set(tx, 0.25, tz);
      scene.add(tramp);
      trampolines.push(tramp);
      
      // 对应的大楼加上特效光圈标示为蹦床楼？可选。
    });

    // 3. 腾空弹射台（3级解锁QTE）
    const launchers: THREE.Mesh[] = [];
    const launcherGeo = new THREE.BoxGeometry(3, 0.5, 3);
    const launcherMat = new THREE.MeshPhongMaterial({ color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 0.3 });
    const launcher1 = new THREE.Mesh(launcherGeo, launcherMat);
    launcher1.position.set(60, 0.25, -20);
    scene.add(launcher1);
    launchers.push(launcher1);

    // 4. 贴墙飞驰台（4级解锁QTE）在大楼侧面
    const wallLaunchers: THREE.Mesh[] = [];
    const wlGeo = new THREE.BoxGeometry(3, 0.5, 3);
    const wlMat = new THREE.MeshPhongMaterial({ color: 0xff00ff, emissive: 0xff00ff, emissiveIntensity: 0.4 });
    
    if (buildingParams.length > 0) {
      const b0 = buildingParams[0];
      const wl1 = new THREE.Mesh(wlGeo, wlMat);
      wl1.position.set(b0.x + b0.w/2 + 1.2, 0.25, b0.z);
      scene.add(wl1);
      wallLaunchers.push(wl1);
    }
    if (buildingParams.length > 5) {
      const b5 = buildingParams[5];
      const wl2 = new THREE.Mesh(wlGeo, wlMat);
      wl2.position.set(b5.x, 0.25, b5.z + b5.d/2 + 1.2);
      scene.add(wl2);
      wallLaunchers.push(wl2);
    }

    // 5. 传送门 Portal 配对 (A 门 紫色 ── B 门 绿色)
    const portalA_Geo = new THREE.TorusGeometry(2, 0.15, 16, 40);
    const portalA_Mat = new THREE.MeshBasicMaterial({ color: 0xa822ff });
    const portalA = new THREE.Mesh(portalA_Geo, portalA_Mat);
    portalA.position.set(-80, 2, -40);
    scene.add(portalA);

    const portalB_Geo = new THREE.TorusGeometry(2, 0.15, 16, 40);
    const portalB_Mat = new THREE.MeshBasicMaterial({ color: 0x22ff88 });
    const portalB = new THREE.Mesh(portalB_Geo, portalB_Mat);
    portalB.position.set(80, 2, 40);
    scene.add(portalB);

    // 双向传送门特效
    const portalRings = [portalA, portalB];

    // AI 循逻巡逻车（可以无敌撞飞它们）
    const aiCars: { mesh: THREE.Group; x: number; z: number; velocity: number; direction: number; rotationAngle: number; isBlownUp: boolean; blownTime: number }[] = [];
    const aiCarParams = [
      { x: -20, z: -20, dir: 1, vel: 6 },
      { x: 20, z: 20, dir: -1, vel: 8 },
    ];
    aiCarParams.forEach(p => {
      const carGroup = new THREE.Group();
      
      const bodyGeo = new THREE.BoxGeometry(2.5, 1.2, 1.5);
      const bodyMat = new THREE.MeshPhongMaterial({ color: 0xff3b30 });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.6;
      carGroup.add(body);
      
      const cabinGeo = new THREE.BoxGeometry(1.2, 0.8, 1.2);
      const cabinMat = new THREE.MeshPhongMaterial({ color: 0x222222 });
      const cabin = new THREE.Mesh(cabinGeo, cabinMat);
      cabin.position.set(-0.2, 1.4, 0);
      carGroup.add(cabin);

      carGroup.position.set(p.x, 0, p.z);
      scene.add(carGroup);
      aiCars.push({
        mesh: carGroup,
        x: p.x,
        z: p.z,
        velocity: p.vel,
        direction: Math.random() * Math.PI * 2,
        rotationAngle: 0,
        isBlownUp: false,
        blownTime: 0,
      });
    });

    // 玩家载具：Q萌蛋仔电动车
    const playerGroup = new THREE.Group();
    const scooterModelGroup = new THREE.Group();
    playerGroup.add(scooterModelGroup);

    // 旋转车体模型，使模型的正前方（车把手）指向行驶的正前方 (+Z)
    scooterModelGroup.rotation.y = -Math.PI / 2;
    
    // 车身主体
    const mainGeo = new THREE.BoxGeometry(2.2, 0.8, 0.6);
    const mainMat = new THREE.MeshPhongMaterial({ color: 0xffd700, shininess: 80 });
    const carBody = new THREE.Mesh(mainGeo, mainMat);
    carBody.position.y = 0.7;
    scooterModelGroup.add(carBody);

    // 前把手
    const handleGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.4);
    const handleMat = new THREE.MeshPhongMaterial({ color: 0x222222 });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(0.9, 1.2, 0);
    handle.rotation.z = -0.2;
    scooterModelGroup.add(handle);

    // 横杆把手
    const crossGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.0);
    const cross = new THREE.Mesh(crossGeo, handleMat);
    cross.position.set(1.0, 1.8, 0);
    cross.rotation.x = Math.PI / 2;
    scooterModelGroup.add(cross);

    // 黄色头盔状前面板
    const helmetGeo = new THREE.SphereGeometry(0.35, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const helmetMat = new THREE.MeshPhongMaterial({ color: 0xffd700 });
    const helmet = new THREE.Mesh(helmetGeo, helmetMat);
    helmet.position.set(1.0, 1.7, 0);
    helmet.rotation.z = -Math.PI / 2;
    scooterModelGroup.add(helmet);

    // 轮子（前后轮）
    const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.25, 20);
    const wheelMat = new THREE.MeshPhongMaterial({ color: 0x111111, shininess: 10 });
    
    const wheelF = new THREE.Mesh(wheelGeo, wheelMat);
    wheelF.position.set(0.9, 0.4, 0);
    wheelF.rotation.x = Math.PI / 2;
    scooterModelGroup.add(wheelF);

    const wheelB = new THREE.Mesh(wheelGeo, wheelMat);
    wheelB.position.set(-0.9, 0.4, 0);
    wheelB.rotation.x = Math.PI / 2;
    scooterModelGroup.add(wheelB);

    // 载具尾座后方的黄色外卖箱（Delivery Box）
    const boxGeo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
    const boxMat = new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0xffdd00, emissiveIntensity: 0.1 });
    const boxMesh = new THREE.Mesh(boxGeo, boxMat);
    boxMesh.position.set(-0.8, 1.2, 0);
    scooterModelGroup.add(boxMesh);

    // 箱子的发光霓虹飘带（让外观十分酷炫）
    const boxStripeGeo = new THREE.BoxGeometry(0.85, 0.1, 0.85);
    const boxStripeMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
    const stripe = new THREE.Mesh(boxStripeGeo, boxStripeMat);
    stripe.position.set(-0.8, 1.2, 0);
    scooterModelGroup.add(stripe);

    // 能量护盾蓝色圈，仅在护盾或无敌激活时显示（如冲刺期间）
    const shieldGeo = new THREE.SphereGeometry(1.6, 20, 20);
    const shieldMat = new THREE.MeshBasicMaterial({ color: 0x00ccff, transparent: true, opacity: 0.35, wireframe: true });
    const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    shieldMesh.position.set(0, 1.0, 0);
    shieldMesh.visible = false;
    playerGroup.add(shieldMesh);

    scene.add(playerGroup);

    // 十万火急单下的路面专属刷新食物（汉堡🍔、雪糕🍦、饼干🍪）
    // 为了使数据统一，在 React 控制十万火急单开启时将此放置
    const defaultFoods: { mesh: THREE.Mesh; type: FoodType; respawnTimer: number; originPos: THREE.Vector3 }[] = [];
    const foodColors: Record<FoodType, number> = {
      HAMBURGER: 0xffcc33,
      ICECREAM: 0xff66b2,
      COOKIES: 0xffea00,
    };
    
    // 摆好20个预制食物点，平时不可见，十万火急单时可见并允许碰撞收集
    for (let f = 0; f < 20; f++) {
      const fType = ['HAMBURGER', 'ICECREAM', 'COOKIES'][f % 3] as FoodType;
      const col = foodColors[fType];
      const geom = new THREE.DodecahedronGeometry(0.6, 1);
      const mat = new THREE.MeshPhongMaterial({ color: col, emissive: col, emissiveIntensity: 0.2 });
      const fMesh = new THREE.Mesh(geom, mat);
      
      let fX = 0;
      let fZ = 0;
      let foodPlaced = false;
      for (let attempt = 0; attempt < 100; attempt++) {
        const fAngle = (f / 20) * Math.PI * 2 + Math.random() * 0.2;
        const fRad = 20 + Math.random() * 85;
        const tx = Math.sin(fAngle) * fRad;
        const tz = Math.cos(fAngle) * fRad;
        if (isPositionOnStreet(tx, tz, 2.0)) {
          fX = tx;
          fZ = tz;
          foodPlaced = true;
          break;
        }
      }
      if (!foodPlaced) {
        fX = (f - 10) * 4;
        fZ = 10;
      }
      fMesh.position.set(fX, 0.8, fZ);
      
      scene.add(fMesh);
      defaultFoods.push({
        mesh: fMesh,
        type: fType,
        respawnTimer: 0,
        originPos: new THREE.Vector3(fX, 0.8, fZ),
      });
    }

    // 渲染顾客NPC：在预配置点位处渲染可爱的3D气柱或蛋仔人
    const spawnedNPCs: { [npcId: string]: THREE.Group } = {};
    const recreateNPCs = () => {
      // 销毁之前的
      Object.keys(spawnedNPCs).forEach(id => {
        scene.remove(spawnedNPCs[id]);
        delete spawnedNPCs[id];
      });

      const currentActiveOrder = propsRef.current.activeOrder;
      if (!currentActiveOrder || !currentActiveOrder.customers) return;
      
      currentActiveOrder.customers.forEach((customer: CustomerNPC) => {
        const npcGroup = new THREE.Group();
        
        // 顾客身体：一个萌萌的胶囊体
        const npcBodyGeo = new THREE.CylinderGeometry(0.7, 0.7, 1.4, 16);
        // 不同性格对应不同主色
        let cCol = 0xffffff;
        if (customer.personality === 'RICHER') cCol = 0xffdf00;
        else if (customer.personality === 'FOODIE') cCol = 0xff66a3;
        else if (customer.personality === 'TALKATIVE') cCol = 0x4dabff;
        else if (customer.personality === 'SOCIAL_PHOBIA') cCol = 0xb380ff;
        else if (customer.personality === 'CRITICAL') cCol = 0xff5c5c;

        const npcBodyMat = new THREE.MeshPhongMaterial({ color: cCol });
        const npcBody = new THREE.Mesh(npcBodyGeo, npcBodyMat);
        npcBody.position.y = 0.7;
        npcGroup.add(npcBody);

        // 头顶配有一杯奶带荧光的交付圈
        const circleGeo = new THREE.RingGeometry(1.6, 1.8, 16);
        // 已经送完用绿色，等待用金色，土豪用粉色
        const ringCol = cxColor(customer);
        const circleMat = new THREE.MeshBasicMaterial({ color: ringCol, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(circleGeo, circleMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05;
        npcGroup.add(ring);

        // 眼睛
        const eyeGeo = new THREE.SphereGeometry(0.12, 8, 8);
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
        const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
        eyeL.position.set(0.3, 1.0, 0.6);
        const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
        eyeR.position.set(-0.3, 1.0, 0.6);
        npcGroup.add(eyeL);
        npcGroup.add(eyeR);

        // 嘴巴（害羞或大笑）
        if (customer.personality === 'FOODIE' || customer.personality === 'TALKATIVE') {
          // 吃货笑口常开
          const mouthGeo = new THREE.TorusGeometry(0.18, 0.05, 4, 8, Math.PI);
          const mouth = new THREE.Mesh(mouthGeo, eyeMat);
          mouth.position.set(0, 0.7, 0.65);
          mouth.rotation.x = Math.PI;
          npcGroup.add(mouth);
        }

        // 把顾客放在对应的 3D 坐标上
        npcGroup.position.set(customer.position[0], customer.position[1], customer.position[2]);
        scene.add(npcGroup);
        spawnedNPCs[customer.id] = npcGroup;
      });
    };

    function cxColor(cust: CustomerNPC) {
      if (cust.hasDelivered) return 0x22ff55; // 绿色交付完毕
      if (cust.type === 'TYCOON') return 0xffcf00; // 金色土豪
      return 0x999999; // 灰色普通
    }

    recreateNPCs();

    // 路线动态关卡生成器：将 5 个金币拱桥、2个加速带和3个香蕉皮动态排布在取餐点与待送餐顾客正中间的直线上
    const repositionPathItems = (customerPos: [number, number, number]) => {
      const activeOrd = propsRef.current.activeOrder;
      const dPos = activeOrd?.depotPosition || [0, 0, 0];
      const start = new THREE.Vector3(dPos[0], dPos[1], dPos[2]); // 动态取餐店中心
      const end = new THREE.Vector3(customerPos[0], customerPos[1], customerPos[2]);
      const dir = end.clone().sub(start);
      const distance = dir.length();
      if (distance < 5.0) return;

      const normDir = dir.clone().normalize();
      const perpDir = new THREE.Vector3(-normDir.z, 0, normDir.x); // XZ平面垂直向量

      // A. 第一组 5 个金币呈完美的抛物线拱圈形式排列
      for (let i = 0; i < 5; i++) {
        const coinObj = coins[i];
        if (coinObj) {
          const t_coin = 0.44 + (i * 0.12) / 4; // 更窄的拱门 (跨度12%)
          const progressArc = i / 4;
          const posXZ = start.clone().lerp(end, t_coin);
          const h = 0.8 + Math.sin(progressArc * Math.PI) * 1.8; // 更低的拱门，中心高约2.6，匹配跳跃高度 (最大跳跃高度~2.3+容差)
          coinObj.mesh.position.set(posXZ.x, h, posXZ.z);
          coinObj.mesh.rotation.set(Math.PI / 2, Math.atan2(normDir.x, normDir.z), 0);
          coinObj.mesh.visible = true;
          coinObj.collected = false;
        }
      }

      // B. 加加速带部署在拱圈入口前，提供冲阻高冲力
      if (boosters[0]) {
        const posBoost1 = start.clone().lerp(end, 0.18);
        boosters[0].position.set(posBoost1.x, 0.05, posBoost1.z);
        // 对齐路线方向：使得长边(沿着 local Y)指向行进方向
        const angle = Math.atan2(normDir.x, normDir.z);
        boosters[0].rotation.set(-Math.PI / 2, 0, -angle + Math.PI);
      }
      if (boosters[1]) {
        const posBoost2 = start.clone().lerp(end, 0.82); // final phase acceleration
        boosters[1].position.set(posBoost2.x, 0.05, posBoost2.z);
        const angle = Math.atan2(normDir.x, normDir.z);
        boosters[1].rotation.set(-Math.PI / 2, 0, -angle + Math.PI);
      }

      // C. 3 块打滑香蕉皮作为趣味物理障碍阻拦在附近
      if (bananaPeels[0]) {
        // 在金币拱图入口偏左
        const posPeel1 = start.clone().lerp(end, 0.28).add(perpDir.clone().multiplyScalar(-2.3));
        bananaPeels[0].position.set(posPeel1.x, 0.2, posPeel1.z);
      }
      if (bananaPeels[1]) {
        // 在金币拱圈正最高处下方 (如果老实开车不腾空，就会中招踩香蕉皮跌速度，趣味横生！)
        const posPeel2 = start.clone().lerp(end, 0.5);
        bananaPeels[1].position.set(posPeel2.x, 0.2, posPeel2.z);
      }
      if (bananaPeels[2]) {
        // 出口稍偏右
        const posPeel3 = start.clone().lerp(end, 0.72).add(perpDir.clone().multiplyScalar(2.3));
        bananaPeels[2].position.set(posPeel3.x, 0.2, posPeel3.z);
      }
    };

    const activeCustomerId = { current: undefined as string | undefined };

    // 导航引导标志（一串流动发光的3D箭头圆锥，支持穿墙X-Ray以便能完美指引送餐与取餐位置）
    const guideCones: THREE.Mesh[] = [];
    const guideConeCount = 18;
    const coneGeo = new THREE.ConeGeometry(0.24, 0.6, 4);
    coneGeo.rotateX(Math.PI / 2); // 调整朝向使其指向其前方 (Z轴)

    for (let i = 0; i < guideConeCount; i++) {
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0x00ffff,
        transparent: true,
        opacity: 0.8,
        depthTest: false, // 穿透大楼阻挡，保持直观方向引导
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.visible = false;
      cone.renderOrder = 999; // 确保在顶层渲染
      scene.add(cone);
      guideCones.push(cone);
    }

    // 粒子特技拖尾以及氮气气流系统
    const boostParticles: THREE.Mesh[] = [];
    for (let p = 0; p < 8; p++) {
      const pGeo = new THREE.SphereGeometry(0.2, 8, 8);
      const pMat = new THREE.MeshBasicMaterial({ color: 0xffbb00, transparent: true, opacity: 0.7 });
      const pm = new THREE.Mesh(pGeo, pMat);
      scene.add(pm);
      boostParticles.push(pm);
    }
    let pIndex = 0;

    // 当 activeOrder 订单变化时重新构建NPC
    const lastOrderId = { current: propsRef.current.activeOrder?.id };
    
    // 起飞跳跃

    // 主游戏循环
    let reqId: number;
    let clock = new THREE.Clock();

    const animate = () => {
      reqId = requestAnimationFrame(animate);

      const delta = Math.min(clock.getDelta(), 0.1); // 防大延迟
      const pState = stateRef.current.player;

      const currentActiveOrder = propsRef.current.activeOrder;

      // 如果任务ID改变，重新创建NPC状态以渲染最新客户
      if (currentActiveOrder?.id !== lastOrderId.current) {
        lastOrderId.current = currentActiveOrder?.id;
        recreateNPCs();
      }

      // 动态移动和显示商家取餐点、店招及可悬浮货物包 (取走后立刻消失)
      if (currentActiveOrder) {
        const dPos = currentActiveOrder.depotPosition || [0, 0, 0];
        depot.position.set(dPos[0], 1.1, dPos[2]);
        depotRing.position.set(dPos[0], 0.05, dPos[2]);
        signboard.position.set(dPos[0], 2.6, dPos[2] + 0.8);
        
        cargoGroup.position.set(dPos[0], 2.0 + Math.sin(clock.getElapsedTime() * 5) * 0.15, dPos[2]);
        cargoGroup.rotation.y += delta * 2.5;

        if (currentActiveOrder.pickupMode === 'TAKE_FROM_DEPOT') {
          depot.visible = true;
          depotRing.visible = !currentActiveOrder.isGoodsPicked;
          signboard.visible = true;
          cargoGroup.visible = !currentActiveOrder.isGoodsPicked; // 货物被玩家拾取后完全消失
        } else {
          depot.visible = false;
          depotRing.visible = false;
          signboard.visible = false;
          cargoGroup.visible = false;
        }
      } else {
        depot.visible = false;
        depotRing.visible = false;
        signboard.visible = false;
        cargoGroup.visible = false;
      }

      // 动态更新和部署订单中金币、道具以及香蕉皮的关卡路线 (支持多点和日常配送自动更新)
      if (currentActiveOrder && currentActiveOrder.customers) {
        const nextTarget = currentActiveOrder.customers.find((c: any) => !c.hasDelivered);
        if (nextTarget && nextTarget.id !== activeCustomerId.current) {
          activeCustomerId.current = nextTarget.id;
          if (nextTarget.position) {
            repositionPathItems(nextTarget.position);
          }
        }
      } else {
        activeCustomerId.current = undefined;
      }

      // 实时更新已有顾客NPC霓虹交付环颜色
      if (currentActiveOrder && currentActiveOrder.customers) {
        currentActiveOrder.customers.forEach((customer: CustomerNPC) => {
          const group = spawnedNPCs[customer.id];
          if (group) {
            // 第2个子元素是交付圈网格
            const mesh = group.children[1] as THREE.Mesh;
            if (mesh && mesh.material) {
               const ringCol = cxColor(customer);
              (mesh.material as THREE.MeshBasicMaterial).color.setHex(ringCol);
            }
          }
        });
      }

      // 天气及特殊效果动画
      portalRings.forEach((p, idx) => {
        p.rotation.z += delta * 1.5;
        // 缓缓放大缩小波动
        const scale = 1.0 + Math.sin(clock.getElapsedTime() * 4 + idx) * 0.08;
        p.scale.set(scale, scale, scale);
      });

      // 1. 特技与状态计算计时器
      if (stateRef.current.magneticTimer > 0) {
        stateRef.current.magneticTimer -= delta;
        if (stateRef.current.magneticTimer <= 0) {
          stateRef.current.magneticRange = 0;
        }
      }

      // 2. 无敌护盾展示
      const jumpDuration = skillStates['jump']?.durationLeft || 0;
      const boostDuration = skillStates['rush']?.durationLeft || 0;
      const shieldIsActive = boostActive || boostDuration > 0 || stateRef.current.cinematicDelivery.isActive;
      shieldMesh.visible = shieldIsActive;
      if (shieldIsActive) {
        shieldMesh.rotation.y += delta * 5;
      }

      // 3. 处理极速特技和贴墙飞驰计时检测
      const currentSpeed = Math.sqrt(pState.vx * pState.vx + pState.vz * pState.vz);
      if (currentSpeed >= pState.maxSpeed - 1 && pState.onGround) {
        stateRef.current.highSpeedTimer += delta;
        if (stateRef.current.highSpeedTimer >= 2.0 && stateRef.current.highSpeedTimer - delta < 2.0) {
          onTrickTriggered('高速行驶', '疾如风雷！保持车辆全速超越极限！', 10);
          arcadeAudio.playPickFood();
        }
      } else {
        stateRef.current.highSpeedTimer = 0;
      }

      // 贴大楼侧面骑行判定 (贴行特技)
      let isNearBuilding = false;
      buildings.forEach(b => {
        const dx = Math.abs(pState.x - b.position.x) - 7.5; // 半宽度
        const dz = Math.abs(pState.z - b.position.z) - 7.5;
        if (dx <= 2 && dz <= 2 && pState.onGround) {
          isNearBuilding = true;
        }
      });
      
      if (isNearBuilding && currentSpeed > 4) {
        stateRef.current.wallRideTimer += delta;
        if (stateRef.current.wallRideTimer >= 1.5 && stateRef.current.wallRideTimer - delta < 1.5) {
          onTrickTriggered('贴行大圣', '飞墙走壁！在建筑边缘挑战骑行死角！', 15);
          arcadeAudio.playPickFood();
        }
      } else {
        stateRef.current.wallRideTimer = 0;
      }

      setPhysicsDebug({ speed: parseFloat(currentSpeed.toFixed(1)), height: parseFloat(pState.y.toFixed(1)) });

      // 4. 下落、收集品、以及十万火急单专属食物控制
      defaultFoods.forEach(food => {
        const isEmergencyOrder = isRunState && activeOrder?.type === 'EMERGENCY';
        food.mesh.visible = isEmergencyOrder && food.respawnTimer <= 0;
        
        if (food.respawnTimer > 0) {
          food.respawnTimer -= delta;
        }

        // 十万火急：捡食物碰撞检测
        if (isEmergencyOrder && food.respawnTimer <= 0) {
          // 自转让路面更好看
          food.mesh.rotation.y += delta * 2;
          food.mesh.rotation.z += delta * 1;
          
          const dx = pState.x - food.mesh.position.x;
          const dy = pState.y - food.mesh.position.y;
          const dz = pState.z - food.mesh.position.z;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          
          // 磁铁自动吸附
          if (stateRef.current.magneticRange > 0 && dist < stateRef.current.magneticRange) {
            // 平滑向主角位移
            food.mesh.position.lerp(new THREE.Vector3(pState.x, pState.y + 0.5, pState.z), delta * 8);
          }

          if (dist < 2.0) {
            // 拾到！
            food.respawnTimer = 10.0; // 10秒后重新生成
            food.mesh.position.copy(food.originPos); // 复位
            onFoodPicked(food.type);
            arcadeAudio.playPickFood();
          }
        }
      });

      // 收集额外食物（来自技能食物雨）
      extraFoods.current.forEach((food, idx) => {
        // 自转及重力降落
        if (food.mesh.position.y > 0.8) {
          food.mesh.position.y -= delta * 14;
        } else {
          food.mesh.position.y = 0.8;
        }
        food.mesh.rotation.x += delta * 1;

        const dx = pState.x - food.mesh.position.x;
        const dy = pState.y - food.mesh.position.y;
        const dz = pState.z - food.mesh.position.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

        // 检测磁铁
        if (stateRef.current.magneticRange > 0 && dist < stateRef.current.magneticRange) {
          food.mesh.position.lerp(new THREE.Vector3(pState.x, pState.y + 0.5, pState.z), delta * 8);
        }

        if (dist < 2.0) {
          scene.remove(food.mesh);
          extraFoods.current.splice(idx, 1);
          onFoodPicked(food.type);
          arcadeAudio.playPickFood();
        }
      });

      // 5. 与正向金币币(蛋城币)的物理计算 (支持弧线拱桥三维立体计算)
      coins.forEach((c, cIdx) => {
        if (c.collected) return;
        
        c.mesh.rotation.y += delta * 3;

        // 动态根据是十万火急单还是普通单将金币临时渲染为汉堡/冰淇淋/饼干样式
        const isEmergency = currentActiveOrder?.type === 'EMERGENCY';
        const mat = c.mesh.material as THREE.MeshPhongMaterial;

        if (isEmergency) {
          const styleIndex = cIdx % 3;
          if (styleIndex === 0) {
            // 🍔 汉堡 - 橙黄色，圆胖
            mat.color.setHex(0xffcc33);
            mat.emissive.setHex(0xffcc33);
            c.mesh.scale.set(1.4, 1.4, 1.4);
          } else if (styleIndex === 1) {
            // 🍦 冰淇淋 - 芭比粉，窄长
            mat.color.setHex(0xff66b2);
            mat.emissive.setHex(0xff66b2);
            c.mesh.scale.set(0.8, 2.0, 0.8);
          } else {
            // 🍪 饼干 - 明黄色，饼状
            mat.color.setHex(0xffaa00);
            mat.emissive.setHex(0xffaa00);
            c.mesh.scale.set(1.5, 0.6, 1.5);
          }
        } else {
          // 恢复正常金币样式
          mat.color.setHex(0xffea00);
          mat.emissive.setHex(0xffea00);
          c.mesh.scale.set(1.0, 1.0, 1.0);
        }

        const dx = pState.x - c.mesh.position.x;
        const dy = (pState.y + 0.6) - c.mesh.position.y;
        const dz = pState.z - c.mesh.position.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

        // 磁力吸金币 (支持3D吸附)
        if (stateRef.current.magneticRange > 0 && dist < stateRef.current.magneticRange) {
          c.mesh.position.lerp(new THREE.Vector3(pState.x, pState.y + 0.6, pState.z), delta * 8);
        }

        if (dist < 2.0) {
          c.collected = true;
          c.mesh.visible = false;

          if (isEmergency) {
            // 十万火急：金币转换为拾得 1 份对应食物
            const foodTypes: FoodType[] = ['HAMBURGER', 'ICECREAM', 'COOKIES'];
            const gainedFood = foodTypes[cIdx % 3];
            propsRef.current.onFoodPicked(gainedFood);
            propsRef.current.onTrickTriggered('搜集食物', `成功在街面收集到 1 份 ${FOOD_INFO[gainedFood].name}！`, 5);
          } else {
            onCoinCollected(10); // 普通代币 +10
          }
          arcadeAudio.playPickFood();
          
          const isPathCoin = coins.indexOf(c) < 5;
          // 重新显示机制 (6秒后自动恢复)
          setTimeout(() => {
            c.collected = false;
            c.mesh.visible = true;
            if (!isPathCoin) {
              // 随机金币重置位置，路径拱桥金币则在原特技点重置
              let nx = (Math.random() - 0.5) * 140;
              let nz = (Math.random() - 0.5) * 140;
              const correctedPos = getStreetCorrectedPosition(nx, nz, 1.5);
              c.mesh.position.set(correctedPos[0], 0.6, correctedPos[2]);
            }
          }, 6000);
        }
      });

      // 6. 香蕉皮打滑碰撞计算
      bananaPeels.forEach(peel => {
        const dx = pState.x - peel.position.x;
        const dz = pState.z - peel.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist < 1.6 && pState.onGround && !shieldIsActive) {
          pState.vx *= 0.5; // 滑行保有一点速度
          pState.vz *= 0.5;
          stateRef.current.bananaSlip.isActive = true;
          stateRef.current.bananaSlip.elapsed = 0;
          arcadeAudio.playCollision(); // 打滑翻车音
          // 香蕉皮随机挪位置
          peel.position.set((Math.random() - 0.5) * 130, 0.2, (Math.random() - 0.5) * 130);
          onCollisionOccurred(5); // 扣除少量
        }
      });

      // 7. 跑路中的电影化电影特写交付处理中
      if (stateRef.current.cinematicDelivery.isActive) {
        const cine = stateRef.current.cinematicDelivery;
        cine.elapsed += delta;

        // 缓动对齐
        const progress = Math.min(cine.elapsed / cine.duration, 1.0);
        
        // 缓动将玩家载具拉向对齐NPC前方的目标位置
        pState.x = THREE.MathUtils.lerp(pState.x, cine.targetPos.x, progress);
        pState.y = THREE.MathUtils.lerp(pState.y, cine.targetPos.y, progress);
        pState.z = THREE.MathUtils.lerp(pState.z, cine.targetPos.z, progress);
        pState.vx = 0;
        pState.vz = 0;

        // 让主角优雅朝向顾客NPC
        const angleToNPC = Math.atan2(cine.npcPos.x - pState.x, cine.npcPos.z - pState.z);
        pState.angle = THREE.MathUtils.lerp(pState.angle, angleToNPC, progress);

        // 电影镜头：绕圈推特写
        const camAngle = angleToNPC + Math.PI + (progress - 0.5) * 1.5;
        const camX = pState.x + Math.sin(camAngle) * 5;
        const camZ = pState.z + Math.cos(camAngle) * 5;
        camera.position.set(camX, pState.y + 1.8, camZ);
        camera.lookAt(cine.npcPos.clone().addScalar(0.5));

        if (progress >= 1.0) {
          // 特写完，成功配送
          stateRef.current.cinematicDelivery.isActive = false;
          // 清除刹车，让车可以重新起步
          stateRef.current.isSuperBrakeActive = false;
        }

        playerGroup.position.set(pState.x, pState.y, pState.z);
        playerGroup.rotation.y = pState.angle;
        renderer.render(scene, camera);
        return;
      }

      // 8. 双向传送门 A↔B
      portalRings.forEach((pRing, idx) => {
        const dx = pState.x - pRing.position.x;
        const dy = pState.y - pRing.position.y;
        const dz = pState.z - pRing.position.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        
        if (dist < 2.5) {
          // 从A传送到B，或者B到A
          const otherRing = portalRings[1 - idx];
          pState.x = otherRing.position.x + Math.sin(pState.angle) * 3; // 往前微推
          pState.z = otherRing.position.z + Math.cos(pState.angle) * 3;
          arcadeAudio.playPortal(); // 传送声
          onTrickTriggered('星门飞逝', '超光速穿梭！穿越量子引力跳跃大捷径！', 10);
        }
      });

      // 9. 专属地图机关判定
      // 9a. 加速带：踩上狂飙
      boosters.forEach(b => {
        const dx = pState.x - b.position.x;
        const dz = pState.z - b.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < 3.5 && pState.onGround) {
          pState.vx = Math.sin(pState.angle) * pState.maxSpeed * 1.5;
          pState.vz = Math.cos(pState.angle) * pState.maxSpeed * 1.5;
          if (pState.angle === 0) pState.angle = Math.PI / 2; // 安全保向
        }
      });

      // 9b. 蹦床（TRAMPOLINE）Gimmick ── 弹向楼顶 (弹床单/弹簧)
      trampolines.forEach(t => {
        const dx = pState.x - t.position.x;
        const dz = pState.z - t.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < 2.5 && pState.onGround) {
          pState.vy = 65; // 高度推上空中！强力弹射
          pState.onGround = false;
          stateRef.current.nitroAccumulation = Math.min(stateRef.current.nitroAccumulation + 15, 100);
          arcadeAudio.playBoost();
          onTrickTriggered('飞越屋顶', '借蹦床垫腾空，一跃冲天飞到大楼屋顶！', 15);
        }
      });

      // 9c. 腾空弹射台（3级QTE触发）
      launchers.forEach(la => {
        const dx = pState.x - la.position.x;
        const dz = pState.z - la.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist < 2.5 && pState.onGround) {
          if (playerLevel < 3) {
            // 提示级别未到
            onTrickTriggered('级别限制', '需要外卖职业 Lv.3 解锁高空垂直腾空弹射！', 0);
            return;
          }

          // 触发特写 // 增加到65能够翻越顶层楼顶
          pState.vy = 65; // 高空
          pState.onGround = false;
          pState.vx *= 0.1; // 滞空降低惯性
          pState.vz *= 0.1;
          
          arcadeAudio.playBoost();
          onTrickTriggered('垂直地狱', '触发高空垂直QTE！双手脱把，准备抓稳！', 5);

          // 触发 QTE
          onQTETrigger('TRAMPOLINE', 15, (success) => {
            if (success) {
              pState.vy = 8; // 滑翔或温柔软化
              stateRef.current.nitroAccumulation = 100; // 直接送满氮气
              setNitroLevel(3); // 满格
              onTrickTriggered('完美归位', 'QTE操作完美！前空翻帅气落回，满状态疾驰！', 100);
              onExpGained(50);
              onTokenGained(20);
            } else {
              // 失败：摔回地面
              pState.y = 0.5;
              pState.onGround = true;
              pState.vx = 0;
              pState.vz = 0;
              stateRef.current.nitroAccumulation = 0;
              setNitroLevel(0);
              arcadeAudio.playCollision();
              onTrickTriggered('脸部着地', '连击挑战失败！帅气的电动车压碎了外卖！', 0);
              onCollisionOccurred(15); // 扣失重重食物
            }
          });
        }
      });

      // 9d. 贴墙飞驰台（4级QTE触发在大楼侧面）
      wallLaunchers.forEach(wl => {
        const dx = pState.x - wl.position.x;
        const dz = pState.z - wl.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist < 2.5 && pState.onGround) {
          if (playerLevel < 4) {
            onTrickTriggered('级别限制', '需要外卖职业 Lv.4 解锁贴大楼贴墙飞驰！', 0);
            return;
          }

          pState.vy = 25; // 弹飞
          pState.onGround = false;
          // 朝大楼位置爬升
          pState.x = 35; pState.z = 25; // 锁定在楼面
          arcadeAudio.playPortal();

          onQTETrigger('WALL_RUN', 18, (success) => {
            if (success) {
              // 直接跃到楼顶
              pState.y = 40; 
              pState.x = 35;
              pState.z = 35; // 降在屋顶上
              pState.onGround = true;
              onTrickTriggered('壁挂之王', 'QTE飞驰成功！直接横跨大楼边缘登上摩天大楼屋顶！', 120);
              onExpGained(80);
              onTokenGained(30);
              onCoinCollected(100);
            } else {
              pState.y = 0.5;
              pState.onGround = true;
              arcadeAudio.playCollision();
              onTrickTriggered('重力回归', '抓地力不足，重摔回柏油马路！', 0);
              onCollisionOccurred(15);
            }
          });
        }
      });

      // 10. AI 巡游车行驶与强力碰撞
      aiCars.forEach(car => {
        if (car.isBlownUp) {
          // 被撞飞中的AI车打转
          car.mesh.position.y += delta * 25;
          car.mesh.rotation.x += delta * 15;
          car.mesh.rotation.y += delta * 25;
          car.mesh.position.x += Math.sin(car.direction) * delta * 20;

          if (car.mesh.position.y > 60) {
            // 打回重置
            car.isBlownUp = false;
            car.mesh.position.set((Math.random() - 0.5) * 80, 0, (Math.random() - 0.5) * 80);
            car.mesh.scale.set(1, 1, 1);
            car.mesh.rotation.set(0, 0, 0);
          }
          return;
        }

        // AI 正常匀速沿着正方形街道转圈行驶
        car.mesh.translateOnAxis(new THREE.Vector3(1, 0, 0), car.velocity * delta);
        
        // 范围自纠偏
        if (Math.abs(car.mesh.position.x) > 60 || Math.abs(car.mesh.position.z) > 60) {
          car.mesh.rotation.y += Math.PI / 2;
          // 控制在合理区域
          car.mesh.position.x = Math.max(-55, Math.min(55, car.mesh.position.x));
          car.mesh.position.z = Math.max(-55, Math.min(55, car.mesh.position.z));
        }

        // 主角与AI巡游车的碰撞检测
        const dx = pState.x - car.mesh.position.x;
        const dz = pState.z - car.mesh.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist < 2.5 && pState.onGround) {
          // 状态判断：如果开启了氮气冲刺无敌、或者是跳跃 CD 爆发状态
          if (shieldIsActive) {
            // 无敌！爆发出撞飞AI车动作！
            car.isBlownUp = true;
            car.direction = pState.angle; // 沿着主角撞的方向
            arcadeAudio.playCollision();
            onTrickTriggered('马路霸王', '大吉大利！一车全无敌撞飞AI障碍车！', 30);
            onExpGained(15);
          } else {
            // 普通碰撞：撞车弹开
            pState.vx = -Math.sin(pState.angle) * 12; // 暴力反冲
            pState.vz = -Math.cos(pState.angle) * 12;
            pState.vy = 2; // 微起飞
            
            pState.onGround = false;
            arcadeAudio.playCollision();

            // 碰撞扣减：如果有氮气则先消耗一格，没有则损失10%的随行食物
            if (nitroLevel > 0) {
              setNitroLevel(prev => Math.max(0, prev - 1));
              onTrickTriggered('气垫护身', '碰撞发生！自动消耗一格氮气作为缓冲，保护了食物！', 5);
            } else {
              onCollisionOccurred(10); // 扣10%
              onTrickTriggered('巨烈碰撞', '猛撞AI车辆！悲剧：背箱内的快餐在空中洒落！', 0);
            }
          }
        }
      });

      // 11. 玩家车辆输入控制(经典 Snappy 3D 追尾驾驶演算)
      let inputX = 0; // 转向
      let inputY = 0; // 油门

      // 香蕉皮打滑控制剥夺
      if (stateRef.current.bananaSlip.isActive) {
        stateRef.current.bananaSlip.elapsed += delta;
        if (stateRef.current.bananaSlip.elapsed > 1.0) {
          stateRef.current.bananaSlip.isActive = false;
          carBody.rotation.y = 0; // 归位
        } else {
          // 打滑转圈 
          carBody.rotation.y = stateRef.current.bananaSlip.elapsed * Math.PI * 8; 
          // 取消所有移动输入
        }
      } else {
        // 键盘输入
        if (stateRef.current.keys.w) inputY = 1.0;
        if (stateRef.current.keys.s) inputY = -1.0;
        if (stateRef.current.keys.a) inputX = -1.0;
        if (stateRef.current.keys.d) inputX = 1.0;

        // 触屏移动摇杆倾斜
        if (joystickInput) {
          inputX = joystickInput.x;
          inputY = joystickInput.y;
        }
      }

      // a. 转向：直接旋转车辆航向角（pState.angle），高速时稳定，低速灵巧
      if (Math.abs(inputX) > 0.05) {
        // 等级越高转向越灵敏弹性
        const turnSpeed = (3.5 + (playerLevel - 1) * 0.4);
        pState.angle -= inputX * turnSpeed * delta;
      }

      // b. 动力计算（油门加速、刹车、滑行摩擦阻力）
      const accel = (boostActive ? 35 : 18) * delta; // 技能在持续生效
      const brake = 42 * delta;
      const friction = 2.5 * delta;

      // 计算当前沿着车头朝向的绝对标量速度 (正值为前进，负值为后退)
      const currentFacingX = Math.sin(pState.angle);
      const currentFacingZ = Math.cos(pState.angle);
      let forwardVal = pState.vx * currentFacingX + pState.vz * currentFacingZ;

      if (Math.abs(inputY) > 0.05) {
        if (inputY > 0) {
          // 前进给油加速
          forwardVal += accel * inputY;
          const speedCap = boostActive ? pState.maxSpeed * 1.8 : pState.maxSpeed;
          if (forwardVal > speedCap) forwardVal = speedCap;
        } else {
          // 后退或备用倒车制动
          forwardVal += brake * inputY; // inputY 为负数
          if (forwardVal < -5.0) forwardVal = -5.0; // 限制最大倒车速度
        }
      } else {
        // 无油门推进时的惯性摩擦阻力
        if (forwardVal > 0) forwardVal = Math.max(0, forwardVal - friction);
        else if (forwardVal < 0) forwardVal = Math.min(0, forwardVal + friction);
      }

      // 键盘 Space 为刹车
      if (stateRef.current.keys.space) {
        if (forwardVal > 0) {
          forwardVal = Math.max(0, forwardVal - brake * 1.8);
        } else {
          forwardVal = Math.min(0, forwardVal + brake * 1.8);
        }
      }

      // 极速/超级刹车（3级额外解锁技能）
      const superBrakeDuration = propsRef.current.skillStates['brake']?.durationLeft || 0;
      if (superBrakeDuration > 0) {
        forwardVal = 0; // 极速立停
        stateRef.current.isSuperBrakeActive = true;
      }

      // 根据当前确立的三维偏航角与标量速度计算分量速度 vx 与 vz 
      pState.vx = Math.sin(pState.angle) * forwardVal;
      pState.vz = Math.cos(pState.angle) * forwardVal;

      // 重力高度计算 (如果已跳跃)
      if (!pState.onGround) {
        pState.vy -= 9.8 * 3.5 * delta; // 猛重力
        pState.y += pState.vy * delta;

        // 特空翻旋转动效：跳跃腾空后让车身有漂亮的特技翻滚！
        if (stateRef.current.jumpRotation.type !== 'NONE') {
          const rot = stateRef.current.jumpRotation;
          rot.progress += delta * 4.5; // 转圈圈速度
          
          if (rot.type === 'PITCH') {
            // 前空翻 围绕 X 轴旋转
            carBody.rotation.x = rot.progress * Math.PI * 2;
          } else {
            // 圆周转 围绕 Z 或 Y 轴
            carBody.rotation.z = rot.progress * Math.PI * 2;
          }

          if (rot.progress >= 1.0) {
            // 归位
            carBody.rotation.set(0, 0, 0);
            rot.type = 'NONE';
          }
        }

        // 顶棚大楼坠落
        // 判断是否落在楼顶（比如大楼高度40，坐标在 buildingParams中）
        let landOnBuildingIndex = -1;
        buildingParams.forEach((b, bIdx) => {
          const dx = Math.abs(pState.x - b.x);
          const dz = Math.abs(pState.z - b.z);
          // 判定降落在其屋顶 [w, d] 内部
          if (dx < b.w / 2 && dz < b.d / 2 && pState.vy <= 0 && pState.y >= b.h - 1 && pState.y <= b.h + 2) {
            landOnBuildingIndex = bIdx;
          }
        });

        if (landOnBuildingIndex !== -1) {
          pState.y = buildingParams[landOnBuildingIndex].h;
          pState.vy = 0;
          pState.onGround = true;
          // 落在楼顶特技 nice
          if (!jumpInitiated.current) {
            jumpInitiated.current = true;
            propsRef.current.onTrickTriggered('大楼天台', '成功降落并平稳行驶于大楼屋顶！金币+50！', 30);
            propsRef.current.onCoinCollected(50); // 屋顶特技产生金币
            stateRef.current.nitroAccumulation = Math.min(stateRef.current.nitroAccumulation + 20, 100);
          }
        } else if (pState.y <= 0) {
          // 落回柏油地面
          pState.y = 0;
          pState.vy = 0;
          pState.onGround = true;
          carBody.rotation.set(0, 0, 0); // 强制矫正

          // 点赞大氮气：如果刚才是有意图地从台阶一越而下，或者是正常落回
          if (jumpInitiated.current) {
            jumpInitiated.current = false;
            // 完美平稳落地，加积分与金币
            propsRef.current.onTrickTriggered('完美落地', '完美特技！车身无摆动优雅落回地面！金币+25！', 15);
            propsRef.current.onExpGained(10);
            propsRef.current.onCoinCollected(25); // 落地产生金币
            
            // 增加氮气
            stateRef.current.nitroAccumulation = Math.min(stateRef.current.nitroAccumulation + 15, 100);
            if (stateRef.current.nitroAccumulation >= 100) {
              propsRef.current.setNitroLevel(prev => Math.min(3, prev + 1));
              stateRef.current.nitroAccumulation = 0;
            }
          }
        }
      } else {
        // 在地面
        jumpInitiated.current = false;
        // 如果是从屋顶走错跌落大楼，进入腾空自由落体
        let isOnBuilding = false;
        buildingParams.forEach(b => {
          const dx = Math.abs(pState.x - b.x);
          const dz = Math.abs(pState.z - b.z);
          if (dx < b.w / 2 && dz < b.d / 2 && pState.y >= b.h - 0.5) {
            isOnBuilding = true;
          }
        });

        if (pState.y > 0.1 && !isOnBuilding) {
          pState.onGround = false; // 屋顶边界直接脱落入重力
        }
      }

      // 主动点击了键盘 SPACE 或者触屏 Space 造成的空中跳跃
      if (stateRef.current.keys.space && pState.onGround && pState.vy === 0) {
        pState.vy = 12.5; // 跳跃垂直初速
        pState.onGround = false;
        stateRef.current.keys.space = false; // 触发完清空防复触
        arcadeAudio.playJump();

        // 翻空交替：1级即可翻身！
        stateRef.current.jumpCount++;
        const isOdd = stateRef.current.jumpCount % 2 === 1;
        stateRef.current.jumpRotation = {
          type: isOdd ? 'PITCH' : 'ROLL',
          progress: 0,
        };
        propsRef.current.onTrickTriggered(isOdd ? '前空翻' : '圆周跳', '极限特技！在半空优雅地完成360度载具回旋！', 20);
        jumpInitiated.current = true;
      }
      // 计算 tentative next position
      let nextX = pState.x + pState.vx * delta;
      let nextZ = pState.z + pState.vz * delta;

      // 曼哈顿大楼 AABB 物理碰撞阻挡 (只在处于地面或低于大楼楼顶时有效，支持顺畅沿墙壁滑动)
      buildingParams.forEach(b => {
        if (pState.y < b.h - 0.2) {
          const halfW = b.w / 2 + 1.2; // 玩家电动车半径缓冲
          const halfD = b.d / 2 + 1.2;
          
          if (Math.abs(nextX - b.x) < halfW && Math.abs(nextZ - b.z) < halfD) {
            // 发生物理碰撞！
            const overlapX = halfW - Math.abs(nextX - b.x);
            const overlapZ = halfD - Math.abs(nextZ - b.z);
            
            if (overlapX < overlapZ) {
              const pushSign = Math.sign(nextX - b.x);
              nextX += overlapX * pushSign;
              pState.vx = -pState.vx * 0.15; // 边缘阻尼
            } else {
              const pushSign = Math.sign(nextZ - b.z);
              nextZ += overlapZ * pushSign;
              pState.vz = -pState.vz * 0.15;
            }
          }
        }
      });

      pState.x = nextX;
      pState.z = nextZ;

      // 12. 蛋仔城世界边界卡位限制 (大平原扩展至 160)
      const borderLimit = 160;
      if (pState.x > borderLimit) { pState.x = borderLimit; pState.vx = 0; }
      if (pState.x < -borderLimit) { pState.x = -borderLimit; pState.vx = 0; }
      if (pState.z > borderLimit) { pState.z = borderLimit; pState.vz = 0; }
      if (pState.z < -borderLimit) { pState.z = -borderLimit; pState.vz = 0; }

      // 让外卖小哥同步进 React 数据显示地图标位
      propsRef.current.onSetPlayerPosition([pState.x, pState.y, pState.z]);

      // 13. 更新引擎轰鸣大小调频
      const normalRatio = Math.min(1.0, forwardVal / pState.maxSpeed);
      arcadeAudio.updateEngine(normalRatio);

      // 14. 极度酷炫的交付条件及交互范围圈检测
      const mainActiveOrder = propsRef.current.activeOrder;
      if (mainActiveOrder && mainActiveOrder.customers) {
        // 取餐馆货物阶段
        if (mainActiveOrder.pickupMode === 'TAKE_FROM_DEPOT' && !mainActiveOrder.isGoodsPicked) {
          const dPos = mainActiveOrder.depotPosition || [0, 0, 0];
          const dx = pState.x - dPos[0];
          const dz = pState.z - dPos[2];
          const distToDepot = Math.sqrt(dx * dx + dz * dz);
          if (distToDepot < 4.0 && pState.onGround) {
            // 已踩中取货，状态机交付到 React 处理
            mainActiveOrder.isGoodsPicked = true;
            propsRef.current.onExpGained(10);
            arcadeAudio.playPickFood();
            propsRef.current.onTrickTriggered('取货成功', '已经提走餐馆订制快餐，快送往饥饿的顾客！', 10);
          }
        } else {
          // 送达NPC货物阶段
          mainActiveOrder.customers.forEach((cust: CustomerNPC) => {
            if (cust.hasDelivered) return;

            const dx = pState.x - cust.position[0];
            const dy = pState.y - cust.position[1];
            const dz = pState.z - cust.position[2];
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

            // 交付触发条件：进入 5 单位范围 + 并且(速度低于阈值 或 持续按住刹车 / 使用超级刹车)
            if (dist < 4.5 && pState.onGround) {
              const isLowSpeed = forwardVal < 3.0; // 约最高速度的30%以下
              const isBraking = stateRef.current.keys.s || stateRef.current.keys.space || stateRef.current.isSuperBrakeActive;

              if (isLowSpeed || isBraking) {
                // 十万火急：检查并扣除所需的食物
                if (mainActiveOrder.type === 'EMERGENCY') {
                  const demand = cust.demands[0];
                  if (demand) {
                    const currentBag = propsRef.current.foodBag;
                    const available = currentBag[demand.foodType] || 0;
                    if (available < demand.requiredAmount) {
                      const now = Date.now();
                      if (now - stateRef.current.lastFoodAlertTime > 2000) {
                        stateRef.current.lastFoodAlertTime = now;
                        propsRef.current.onTrickTriggered('缺少食物', `需要 ${FOOD_INFO[demand.foodType].name}，请在马路上拾取它才能送达！`, 0);
                      }
                      return; // 拦截，无法交付！
                    } else {
                      // 扣除食物袋中的食物
                      propsRef.current.onFoodDeducted(demand.foodType, demand.requiredAmount);
                    }
                  }
                }

                // 完美匹配！进入刹车电影交付特写
                pState.vx = 0;
                pState.vz = 0;
                forwardVal = 0;
                
                stateRef.current.cinematicDelivery = {
                  isActive: true,
                  npcId: cust.id,
                  elapsed: 0,
                  targetPos: new THREE.Vector3(cust.position[0] + 2.5, cust.position[1], cust.position[2] + 2.5),
                  npcPos: new THREE.Vector3(cust.position[0], cust.position[1], cust.position[2]),
                  duration: 1.0,
                };

                // 派送声音
                arcadeAudio.playDeliverSuccess();

                // 抛出成功的订单和获取奖励倍率映射
                let mult = 1.0;
                if (propsRef.current.nitroLevel === 1) mult = 1.1;
                else if (propsRef.current.nitroLevel === 2) mult = 1.3;
                else if (propsRef.current.nitroLevel === 3) mult = 1.5;

                // 额外叠加性格小费
                let rewardPrice = 50; // 基础获得50
                propsRef.current.onDeliverSuccess(cust, rewardPrice, mult);
              }
            }
          });
        }
      }

      // 把车辆定位绑入3D中
      playerGroup.position.set(pState.x, pState.y, pState.z);
      playerGroup.rotation.y = pState.angle;

      // 轮子飞快自转
      wheelF.rotation.z -= forwardVal * delta * 2;
      wheelB.rotation.z -= forwardVal * delta * 2;

      // 跟踪后座粒子烟雾 (如果有加速)
      if (propsRef.current.boostActive && pState.onGround) {
        const pm = boostParticles[pIndex];
        pm.position.set(pState.x - Math.sin(pState.angle) * 1.5, pState.y + 0.4, pState.z - Math.cos(pState.angle) * 1.5);
        pm.scale.set(1.5, 1.5, 1.5);
        pIndex = (pIndex + 1) % boostParticles.length;
      }

      // 缓动推进摄像机 (3D自由环绕与自动追尾融合风格)
      const orbit = stateRef.current.cameraOrbit;
      // 当玩家移动或者日常操作，且未在拖拽视角时，摄像机慢慢回归到载具后上方进行跟随
      if (!orbit.isDragging) {
        let targetYaw = pState.angle + Math.PI;
        // 把 targetYaw 限制和相对于 orbit.yaw 进行最近角插值
        let diff = targetYaw - orbit.yaw;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        
        // 缓慢归位
        orbit.yaw += diff * Math.min(1.0, delta * 3.5);
        // pitch 平稳回复到默认 0.35 仰角
        orbit.pitch += (0.35 - orbit.pitch) * Math.min(1.0, delta * 3.5);
      }

      // 计算球坐标对应的相机希望跟随位置
      // yaw 是环绕旋转角；pitch 是俯仰仰角
      const desiredCamX = pState.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbit.distance;
      const desiredCamZ = pState.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbit.distance;
      const desiredCamY = pState.y + 0.8 + Math.sin(orbit.pitch) * orbit.distance;

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, desiredCamX, delta * 5);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, desiredCamZ, delta * 5);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, desiredCamY, delta * 5);
      camera.lookAt(new THREE.Vector3(pState.x, pState.y + 0.8, pState.z));

      // 15. 流动 GPS 导航指示线 (只在有订单时渲染)
      if (mainActiveOrder) {
        let tx = 0, ty = 0.1, tz = 0;
        let isPicked = mainActiveOrder.isGoodsPicked;

        let nearestCust: CustomerNPC | null = null;
        let minDist = Infinity;
        mainActiveOrder.customers?.forEach(c => {
          if (!c.hasDelivered) {
            const dx = c.position[0] - pState.x;
            const dz = c.position[2] - pState.z;
            const dist = dx * dx + dz * dz;
            if (dist < minDist) {
              minDist = dist;
              nearestCust = c;
            }
          }
        });

        if (!isPicked && mainActiveOrder.pickupMode === 'TAKE_FROM_DEPOT' && mainActiveOrder.depotPosition) {
          // 未取货且需去门店，指向门店
          tx = mainActiveOrder.depotPosition[0];
          ty = mainActiveOrder.depotPosition[1];
          tz = mainActiveOrder.depotPosition[2];
        } else if (nearestCust) {
          // 已取货，或者需要在马路上自由取货(十万火急单)，则指向最近(或唯一)未送达客户
          tx = nearestCust.position[0];
          ty = nearestCust.position[1];
          tz = nearestCust.position[2];
        }

        const px = pState.x;
        const py = pState.y + 0.1;
        const pz = pState.z;

        const dx = tx - px;
        const dy = ty - py;
        const dz = tz - pz;
        const totalDist = Math.sqrt(dx * dx + dy * dy + dz * dz);

        // 漂移流动时间相位
        const timePhase = (Date.now() * 0.003) % 1.0;

        for (let i = 0; i < guideConeCount; i++) {
          const cone = guideCones[i];
          if (cone) {
            // 沿路线自内而外流动从玩家方向直到目标位置
            const t = (i / guideConeCount + timePhase) % 1.0;

            // 插值坐标
            const cx = px + dx * t;
            const cy = py + dy * t + 0.35; // 稍微抬高避免楼宇地板穿插遮盖
            const cz = pz + dz * t;

            cone.position.set(cx, cy, cz);

            // 让锥子指向目标方向
            cone.lookAt(new THREE.Vector3(tx, cy, tz));

            // 首尾渐隐边缘淡化
            const edgeFade = Math.sin(t * Math.PI);
            
            cone.visible = totalDist > 3.0; // 极近距离内不渲染直接展示
            const mat = cone.material as THREE.MeshBasicMaterial;
            if (isPicked) {
              mat.color.setHex(0xffaa00); // 配送中：金色
            } else {
              mat.color.setHex(0x00ffff); // 提餐中：青色霓虹
            }
            mat.opacity = 0.85 * edgeFade;
          }
        }
      } else {
        guideCones.forEach(cone => {
          cone.visible = false;
        });
      }

      // 渲染
      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth;
      const h = mountRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (element) {
        element.removeEventListener('contextmenu', handleContextMenu);
        element.removeEventListener('pointerdown', handlePointerDown);
        element.removeEventListener('pointermove', handlePointerMove);
        element.removeEventListener('pointerup', handlePointerUp);
      }
      cancelAnimationFrame(reqId);
      if (element && renderer.domElement && element.contains(renderer.domElement)) {
        element.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-full select-none cursor-crosshair">
      <div ref={mountRef} className="w-full h-full" id="aistudio-3d-canvas" />

      {/* 极简精致的 debug 指示 */}
      <div className="absolute top-2 left-2 z-10 bg-slate-950/70 border border-purple-500/25 rounded-md px-2 py-1 text-[10px] text-purple-300 font-mono flex gap-2">
        <span>速: {physicsDebug.speed} 单位/秒 (最快{stateRef.current.player.maxSpeed})</span>
        <span>高: {physicsDebug.height} 米</span>
      </div>
    </div>
  );
}
