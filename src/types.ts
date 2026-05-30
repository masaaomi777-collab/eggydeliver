export type OrderType = 'NORMAL' | 'VARIANT' | 'SPECIAL' | 'EMERGENCY';

export type SpecialGimmickType = 'TRAMPOLINE' | 'PORTAL' | 'CLOUD_WAY';

export type FoodType = 'HAMBURGER' | 'ICECREAM' | 'COOKIES';

export interface FoodItem {
  type: FoodType;
  name: string;
  icon: string;
  color: string;
}

export const FOOD_INFO: Record<FoodType, FoodItem> = {
  HAMBURGER: { type: 'HAMBURGER', name: '蛋仔汉堡', icon: '🍔', color: '#ffac33' },
  ICECREAM: { type: 'ICECREAM', name: '彩虹雪糕', icon: '🍦', color: '#ff66b2' },
  COOKIES: { type: 'COOKIES', name: '星星饼干', icon: '🍪', color: '#ffd700' },
};

export type NPCType = 'MINI' | 'STANDARD' | 'TYCOON' | 'HUNGRY' | 'PICKY';

export type NPCPersonality = 'TALKATIVE' | 'SOCIAL_PHOBIA' | 'RICHER' | 'FOODIE' | 'CRITICAL';

export interface NPCOrderDemand {
  foodType: FoodType;
  requiredAmount: number;
}

// 目标NPC定义
export interface CustomerNPC {
  id: string;
  name: string;
  type: NPCType;
  personality: NPCPersonality;
  position: [number, number, number]; // 3D世界的坐标
  demands: NPCOrderDemand[];
  hasDelivered: boolean;
  bubbleVisible: boolean;
}

// 当前跑单任务
export interface ActiveOrder {
  id: string;
  type: OrderType;
  gimmickType?: SpecialGimmickType;
  customerName: string;
  timeLimit: number; // 倒计时，秒
  maxTimeLimit: number; // 初始时间限制
  earningsMultiplier: number; // 奖赏倍率上限
  
  // 交付目标列表
  customers: CustomerNPC[];
  
  // 取货阶段：'TAKE_FROM_DEPOT' (去指定餐馆取) 或 'PICK_FROM_STREET' (十万火急单在路面捡)
  pickupMode: 'TAKE_FROM_DEPOT' | 'PICK_FROM_STREET';
  depotPosition?: [number, number, number];
  depotName?: string;
  isGoodsPicked: boolean; // 是否已到餐馆取完餐了
}

// 玩家技能
export interface ActiveSkill {
  id: string;
  name: string;
  icon: string;
  unlockedLevel: number;
  currentCD: number;
  maxCD: number; // 秒
  description: string;
}

// QTE挑战类型
export type QTEType = 'TRAMPOLINE' | 'WALL_RUN' | 'NONE';

export interface QTEState {
  type: QTEType;
  targetClicks: number;
  currentClicks: number;
  timeLeft: number; // 倒计时，秒
  maxTime: number;
  isActive: boolean;
  successCallback?: () => void;
  failCallback?: () => void;
}

// 随机事件
export interface RandomEvent {
  id: string;
  name: string;
  type: 'LUCKY' | 'OBSTACLE' | 'HELP' | 'WEATHER';
  description: string;
  timeLeft: number;
  effect: string;
}

export interface PlayerStats {
  level: number;
  exp: number;
  totalToken: number; // 外卖代币
  totalCoins: number; // 累计赚得蛋城币
  currentSessionCoins: number; // 本轮跑单赚得蛋城币
}

export function isBuildingAt(r: number, c: number): boolean {
  if (r >= 3 && r <= 4 && c >= 3 && c <= 4) {
    return false;
  }
  // 确定性的伪随机数，30%的概率跳过，保持街区多样性但保证生成逻辑100%可信
  const pseudoRand = (Math.abs(Math.sin(r * 12.9898 + c * 78.233) * 43758.5453) % 1);
  return pseudoRand >= 0.3;
}

export function isPositionOnStreet(x: number, z: number, padding = 2.0): boolean {
  if (Math.abs(x) > 158 || Math.abs(z) > 158) return false;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (!isBuildingAt(r, c)) continue;

      const bx = -140 + c * 40;
      const bz = -140 + r * 40;
      const bw = 27;
      const bd = 27;

      const halfW = bw / 2 + padding;
      const halfD = bd / 2 + padding;

      if (Math.abs(x - bx) < halfW && Math.abs(z - bz) < halfD) {
        return false; // 落在建筑中
      }
    }
  }
  return true; // 落在街道上
}

export function getStreetCorrectedPosition(x: number, z: number, padding = 2.2): [number, number, number] {
  if (isPositionOnStreet(x, z, padding)) {
    return [x, 1.1, z];
  }
  for (let r = 2; r < 40; r += 2) {
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
      const tx = x + Math.cos(angle) * r;
      const tz = z + Math.sin(angle) * r;
      if (isPositionOnStreet(tx, tz, padding)) {
        return [tx, 1.1, tz];
      }
    }
  }
  return [x, 1.1, z]; // 备用
}

export interface BuildingParam {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: number;
  isHigh: boolean;
}

export function generateBuildings(): BuildingParam[] {
  const params: BuildingParam[] = [];
  const palette = [0x4d26b2, 0x266eb2, 0xbf30bf, 0xff007f, 0x00d4ff, 0x00ff8c, 0x9b59b6, 0x1abc9c, 0xe74c3c, 0xf1c40f];
  
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (!isBuildingAt(r, c)) continue;

      const bx = -140 + c * 40;
      const bz = -140 + r * 40;
      const bw = 27;
      const bd = 27;

      // Deterministic PRNG based on coordinate for height and color
      const pseudoH = (Math.abs(Math.sin(r * 23.4 + c * 41.2) * 54321.123)) % 1;
      let bh = 10;
      let isHigh = false;
      if (pseudoH < 0.45) {
        bh = 12 + Math.floor((pseudoH * 100) % 8); // 矮
      } else if (pseudoH < 0.8) {
        bh = 22 + Math.floor((pseudoH * 100) % 12); // 中
      } else {
        bh = 40 + Math.floor((pseudoH * 100) % 18); // 超高
        isHigh = true;
      }

      const colorIdx = Math.floor((Math.abs(Math.sin(r * 11.1 + c * 22.2) * 12345.67)) % palette.length);
      const color = palette[colorIdx];

      params.push({ x: bx, z: bz, w: bw, h: bh, d: bd, color, isHigh });
    }
  }
  return params;
}

export const MAP_BUILDINGS = generateBuildings();

export interface PickupDepot {
  name: string;
  position: [number, number, number];
  color: number;
  emissive: number;
  foodType: FoodType;
  icon: string;
}

export const PICKUP_DEPOTS: PickupDepot[] = [
  { id: 'depot_plaza', name: '蛋仔广场汉堡王', position: [0, 1.1, 0], color: 0xff4500, emissive: 0xff1100, foodType: 'HAMBURGER', icon: '🍔' },
  { id: 'depot_north', name: '极速先锋雪糕屋', position: [-80, 1.1, -80], color: 0xff33cc, emissive: 0xff0088, foodType: 'ICECREAM', icon: '🍦' },
  { id: 'depot_south', name: '香脆熔岩曲奇坊', position: [80, 1.1, 80], color: 0xffa500, emissive: 0xcc6600, foodType: 'COOKIES', icon: '🍪' },
  { id: 'depot_east', name: '至尊芝士九寸烤披萨', position: [90, 1.1, -90], color: 0xff2244, emissive: 0xaa1122, foodType: 'HAMBURGER', icon: '🍕' },
  { id: 'depot_west', name: '疯狂香酥炸鸡店', position: [-95, 1.1, 95], color: 0xffee00, emissive: 0xdd9900, foodType: 'COOKIES', icon: '🍗' },
  { id: 'depot_mid_left', name: '元气啵啵奶茶铺', position: [-40, 1.1, -40], color: 0x00ffcc, emissive: 0x00aa77, foodType: 'ICECREAM', icon: '🥤' },
  { id: 'depot_mid_right', name: '深夜食堂章鱼烧', position: [45, 1.1, 45], color: 0xff5533, emissive: 0xcc2200, foodType: 'HAMBURGER', icon: '🥟' },
];

export function getNearestDepot(playerX: number, playerZ: number): PickupDepot {
  let nearest = PICKUP_DEPOTS[0];
  let minDist = Infinity;
  for (const d of PICKUP_DEPOTS) {
    const corrected = getStreetCorrectedPosition(d.position[0], d.position[2], 2.2);
    d.position[0] = corrected[0];
    d.position[2] = corrected[2];

    const dx = playerX - d.position[0];
    const dz = playerZ - d.position[2];
    const dist = dx * dx + dz * dz;
    if (dist < minDist) {
      minDist = dist;
      nearest = d;
    }
  }
  return nearest;
}


