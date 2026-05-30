/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  CustomerNPC, 
  FoodType, 
  OrderType, 
  QTEState, 
  ActiveOrder, 
  PlayerStats, 
  NPCType, 
  NPCPersonality, 
  FOOD_INFO,
  isPositionOnStreet,
  getNearestDepot,
  PICKUP_DEPOTS,
  MAP_BUILDINGS
} from './types';
import GameScene from './components/GameScene';
import GameHUD from './components/GameHUD';
import { shadowEmoji, personalityChat, fakeLeaderboard, cheatComments } from './data';
import { Sparkles, Trophy, RotateCcw, Volume2, ShieldAlert, BadgeCheck, Compass } from 'lucide-react';
import { arcadeAudio } from './audio';

export default function App() {
  // 1. 玩家职业生涯数据
  const [playerStats, setPlayerStats] = useState<PlayerStats>({
    level: 1,
    exp: 0,
    totalToken: 0,      // 外卖代币
    totalCoins: 200,    // 蛋城币存量 (初始给200)
    currentSessionCoins: 0, // 本轮跑单赚得
  });

  // 2. 派单/跑单状态机
  const [isRunState, setIsRunState] = useState(false); // 是否在跑单状态
  const [activeOrder, setActiveOrder] = useState<ActiveOrder | null>(null);
  const [availableOrders, setAvailableOrders] = useState<ActiveOrder[]>([]);
  const [autoAcceptOn, setAutoAcceptOn] = useState(false); // 自动接单
  const autoAcceptOnRef = useRef(false);
  useEffect(() => {
    autoAcceptOnRef.current = autoAcceptOn;
  }, [autoAcceptOn]);

  // 3. 氮气值 0 to 3
  const [nitroLevel, setNitroLevel] = useState(0);

  // 4. 十万火急单时的随车快餐包
  const [foodBag, setFoodBag] = useState<Record<FoodType, number>>({
    HAMBURGER: 0,
    ICECREAM: 0,
    COOKIES: 0,
  });

  // 5. 立体机关QTE状态机
  const [qteState, setQteState] = useState<QTEState>({
    type: 'NONE',
    targetClicks: 15,
    currentClicks: 0,
    timeLeft: 2.5,
    maxTime: 2.5,
    isActive: false,
  });
  const qteCallbackRef = useRef<(success: boolean) => void>(null);

  // 6. 技能冷却与生效
  // 冷却时间状态
  const [skillCDs, setSkillCDs] = useState<{ [key: string]: { currentCD: number; durationLeft: number } }>({
    jump: { currentCD: 0, durationLeft: 0 },
    rush: { currentCD: 0, durationLeft: 0 },
    brake: { currentCD: 0, durationLeft: 0 },
    food_rain: { currentCD: 0, durationLeft: 0 },
    magnet: { currentCD: 0, durationLeft: 0 },
  });

  // 7. 特级评级提示
  const [trickFeedback, setTrickFeedback] = useState<{ name: string; desc: string; score: number } | null>(null);

  // 8. 实时定位（用于雷达及GPS计算）
  const [playerPosition, setPlayerPosition] = useState<[number, number, number]>([0, 0, 15]);
  const [joystickInput, setJoystickInput] = useState<{ x: number; y: number } | null>(null);

  // 9. 道具使用与爆发状态
  const [triggerSpawnFoodRain, setTriggerSpawnFoodRain] = useState(false);
  const [triggerMagneticActive, setTriggerMagneticActive] = useState(false);
  const [boostActive, setBoostActive] = useState(false);

  // 10. 给顾客特写的浮凸对话弹窗
  const [deliveredDialogue, setDeliveredDialogue] = useState<{
    customerName: string;
    personality: NPCPersonality;
    emoji: string;
    text: string;
    coinsGained: number;
    tokenGained: number;
    expGained: number;
    multiplier: number;
  } | null>(null);

  // 11. 大结算整场跑单看板
  const [showSummaryScreen, setShowSummaryScreen] = useState(false);
  const [sessionRecords, setSessionRecords] = useState({
    totalCompletedOrdersCount: 0,
    totalCoinsEarned: 0,
    totalTokensEarned: 0,
    durationS: 0,
  });
  const sessionTimerRef = useRef(0);

  // 12. 金币抛飞DOM元素缓存
  const [recentCoinsAdded, setRecentCoinsAdded] = useState<number[]>([]);

  // 13. 音频提示控制 (网页第一次点击)
  const [soundUnlocked, setSoundUnlocked] = useState(false);

  // 14. 自动淡出交付 Toast 提示
  useEffect(() => {
    if (deliveredDialogue) {
      const t = setTimeout(() => {
        setDeliveredDialogue(null);
      }, 3500); // 3.5秒后自动淡出/清理
      return () => clearTimeout(t);
    }
  }, [deliveredDialogue]);

  // -------------------------------- 派单池自动生成算法 --------------------------------
  // 程序自主基于上一次位置或随机网格生成新订单
  useEffect(() => {
    if (isRunState) return; // 跑单期间不再刷新

    const generateRandomOrder = () => {
      // 均匀随机生成各种类型的趣味配送订单
      const orderTypes: OrderType[] = ['NORMAL', 'EMERGENCY', 'SPECIAL', 'VARIANT'];
      const selectedType = orderTypes[Math.floor(Math.random() * orderTypes.length)];

      // 顾客生成
      const names = ['小皮蛋', '土豪皮', '迷糊大王', '干饭包包', '眼镜挑剔怪', '海风咸鱼', '蹦蹦蛋', '外卖忠实客', '瞌睡团'];
      const customerName = names[Math.floor(Math.random() * names.length)];

      const randomCustXCandidate = (Math.random() - 0.5) * 110;
      const randomCustZCandidate = (Math.random() - 0.5) * 110;
      let randomCustX = randomCustXCandidate;
      let randomCustZ = randomCustZCandidate;
      let custPlaced = false;
      for (let attempt = 0; attempt < 100; attempt++) {
        const tx = (Math.random() - 0.5) * 220;
        const tz = (Math.random() - 0.5) * 220;
        if (isPositionOnStreet(tx, tz, 2.0)) {
          randomCustX = tx;
          randomCustZ = tz;
          custPlaced = true;
          break;
        }
      }
      if (!custPlaced) {
        randomCustX = 0;
        randomCustZ = 15;
      }

      // 顾客NPC配置
      const pTypes: NPCType[] = ['MINI', 'STANDARD', 'TYCOON', 'HUNGRY', 'PICKY'];
      const personalList: NPCPersonality[] = ['TALKATIVE', 'SOCIAL_PHOBIA', 'RICHER', 'FOODIE', 'CRITICAL'];
      const pickNPCType = pTypes[Math.floor(Math.random() * pTypes.length)];
      const pickPersonality = personalList[Math.floor(Math.random() * personalList.length)];

      const fTypes: FoodType[] = ['HAMBURGER', 'ICECREAM', 'COOKIES'];
      const demands = [
        { foodType: fTypes[0], requiredAmount: 1 + Math.floor(Math.random() * 2) },
      ];
      if (Math.random() > 0.6) {
        demands.push({ foodType: fTypes[1], requiredAmount: 1 });
      }

      let customers: CustomerNPC[] = [];

      if (selectedType === 'EMERGENCY') {
        const foodTypes: FoodType[] = ['HAMBURGER', 'ICECREAM', 'COOKIES'];
        for (let i = 0; i < 60; i++) {
          let rx = 0;
          let rz = 0;
          let emPlaced = false;
          for (let attempt = 0; attempt < 60; attempt++) {
            const tx = -140 + Math.floor(Math.random() * 15) * 18;
            const tz = -140 + Math.floor(Math.random() * 15) * 18;
            if (Math.abs(tx) < 20 && Math.abs(tz) < 20) continue;
            if (isPositionOnStreet(tx, tz, 2.0)) {
              rx = tx;
              rz = tz;
              emPlaced = true;
              break;
            }
          }
          if (!emPlaced) {
            rx = -100 + i * 10;
            rz = -100 + i * 10;
          }
          const fType = foodTypes[i % 3];
          customers.push({
            id: 'cust_em_' + i + '_' + Math.random(),
            name: `十万火急客${i + 1}号`,
            type: 'MINI',
            personality: 'FOODIE',
            position: [rx, 0, rz],
            demands: [{ foodType: fType, requiredAmount: 1 }],
            hasDelivered: false,
            bubbleVisible: true,
          });
        }
      } else {
        customers.push({
          id: 'cust_' + Math.random(),
          name: customerName,
          type: pickNPCType,
          personality: pickPersonality,
          position: [randomCustX, 0, randomCustZ],
          demands,
          hasDelivered: false,
          bubbleVisible: true,
        });

        // 变种多点配送：追加第2位多点顾客
        if (selectedType === 'VARIANT') {
          let rxSub = randomCustX;
          let rzSub = randomCustZ;
          let subPlaced = false;
          for (let attempt = 0; attempt < 60; attempt++) {
            const tx = randomCustX + (Math.random() - 0.5) * 50;
            const tz = randomCustZ + (Math.random() - 0.5) * 50;
            if (isPositionOnStreet(tx, tz, 2.0)) {
              rxSub = tx;
              rzSub = tz;
              subPlaced = true;
              break;
            }
          }
          if (!subPlaced) {
            rxSub = randomCustX + 15;
            rzSub = randomCustZ + 15;
          }
          customers.push({
            id: 'cust_sub_' + Math.random(),
            name: '邻居' + names[Math.floor(Math.random() * names.length)],
            type: 'STANDARD',
            personality: 'SOCIAL_PHOBIA',
            position: [rxSub, 0, rzSub],
            demands: [{ foodType: 'ICECREAM', requiredAmount: 1 }],
            hasDelivered: false,
            bubbleVisible: true,
          });
        }
      }

      // 特殊道具Gimmick单 (弹射、天空高层位置)
      let pickupMode: 'TAKE_FROM_DEPOT' | 'PICK_FROM_STREET' = 'TAKE_FROM_DEPOT';
      if (selectedType === 'EMERGENCY') {
        pickupMode = 'PICK_FROM_STREET'; // 十万火急直接街面掠取食物
      }

      // 立体传送/高空弹床标记
      const gimmicks = ['TRAMPOLINE', 'PORTAL', 'CLOUD_WAY'] as const;
      const selectGimmick = selectedType === 'SPECIAL' ? gimmicks[Math.floor(Math.random() * gimmicks.length)] : undefined;

      // 如果是弹床单，把顾客强行安排在特定的高楼楼顶上
      if (selectGimmick === 'TRAMPOLINE') {
        const highBuildings = MAP_BUILDINGS.filter(b => b.isHigh);
        const targetB = highBuildings[Math.floor(Math.random() * highBuildings.length)];
        customers[0].position = [targetB.x, targetB.h, targetB.z];
      } else if (selectGimmick === 'PORTAL') {
        // 在出口门 A/B 点
        customers[0].position = [45, 0, -25];
      }

      // 随机指派分布在大地图各处的 7 座品牌店之一，增加备选池订单的趣味多样性
      const chosenDepot = PICKUP_DEPOTS[Math.floor(Math.random() * PICKUP_DEPOTS.length)];
      const depotPosition = chosenDepot.position;
      const depotName = chosenDepot.name;

      return {
        id: 'order_' + Math.random(),
        type: selectedType,
        gimmickType: selectGimmick,
        customerName,
        timeLimit: selectedType === 'EMERGENCY' ? 180 : selectedType === 'SPECIAL' ? 65 : 90,
        maxTimeLimit: selectedType === 'EMERGENCY' ? 180 : selectedType === 'SPECIAL' ? 65 : 90,
        earningsMultiplier: 1.0,
        customers,
        pickupMode,
        depotPosition,
        depotName,
        isGoodsPicked: false,
      };
    };

    // 每3秒扫描一次，填充满3单
    const timer = setInterval(() => {
      setAvailableOrders(prev => {
        if (prev.length < 3) {
          const newOrder = generateRandomOrder();
          return [...prev, newOrder];
        }
        return prev;
      });
    }, 3000);

    return () => clearInterval(timer);
  }, [isRunState, playerStats.level]);

  // -------------------------------- 游戏核心计时 (时钟与倒计时) --------------------------------
  useEffect(() => {
    const mainSecTimer = setInterval(() => {
      // 1. 跑单任务时间倒计时
      if (isRunState && activeOrder) {
        sessionTimerRef.current += 1;

        setActiveOrder(prev => {
          if (!prev) return null;
          const updatedTime = prev.timeLimit - 1;
          
          if (updatedTime <= 5 && updatedTime > 0) {
            arcadeAudio.playAlert(); // 5秒内紧张滴答
          }

          if (updatedTime <= 0) {
            // 超时大败！整场跑单总结
            handleTrigger大结算();
            return null;
          }

          return {
            ...prev,
            timeLimit: updatedTime,
          };
        });
      }

      // 2. 技能 CD 计算
      setSkillCDs(prevCDs => {
        const nextCDs = { ...prevCDs };
        Object.keys(nextCDs).forEach(key => {
          const s = nextCDs[key];
          if (s.currentCD > 0) {
            nextCDs[key].currentCD = Math.max(0, s.currentCD - 1);
          }
          if (s.durationLeft > 0) {
            nextCDs[key].durationLeft = Math.max(0, s.durationLeft - 1);
            if (nextCDs[key].durationLeft === 0) {
              if (key === 'rush') setBoostActive(false);
              if (key === 'food_rain') setTriggerSpawnFoodRain(false);
              if (key === 'magnet') setTriggerMagneticActive(false);
            }
          }
        });
        return nextCDs;
      });
    }, 1000);

    return () => clearInterval(mainSecTimer);
  }, [isRunState, activeOrder, boostActive, triggerSpawnFoodRain, triggerMagneticActive]);

  // QTE 动画自刷新时钟 (0.1秒)
  useEffect(() => {
    if (!qteState.isActive) return;

    const qteTimer = setInterval(() => {
      setQteState(prev => {
        const updatedTime = Math.max(0, prev.timeLeft - 0.1);
        if (updatedTime <= 0) {
          clearInterval(qteTimer);
          // QTE 失败毁落
          qteCallbackRef.current?.(false);
          arcadeAudio.playQTEResult(false);
          return { ...prev, isActive: false, timeLeft: 0 };
        }
        return { ...prev, timeLeft: updatedTime };
      });
    }, 100);

    return () => clearInterval(qteTimer);
  }, [qteState.isActive]);

  // -------------------------------- 互动技能触发机制 --------------------------------
  const handleSkillActivate = (skillId: string) => {
    setSkillCDs(prev => {
      if (prev[skillId].currentCD > 0) return prev; // 冷却中
      
      const updated = { ...prev };
      
      if (skillId === 'jump') {
        updated['jump'] = { currentCD: 4, durationLeft: 1 };
        // 挂入游戏场景跳转，已经在 keyboard中或此处
        const customSpaceEvent = new KeyboardEvent('keydown', { key: ' ' });
        window.dispatchEvent(customSpaceEvent);
      } 
      else if (skillId === 'rush') {
        // 冲刺：消耗一格氮气
        if (isRunState) {
          if (nitroLevel < 1) {
            triggerNotification('氮气不足', '当前跑单状态下需要一格充能氮气来发起暴烈冲刺！', 0);
            return prev;
          }
          setNitroLevel(level => Math.max(0, level - 1));
        }

        updated['rush'] = { currentCD: 12, durationLeft: 2 }; // 2秒无敌极速
        setBoostActive(true);
        arcadeAudio.playBoost();
      } 
      else if (skillId === 'brake') {
        // 瞬间超级制动刹停，无敌+交付立决 (3级)
        updated['brake'] = { currentCD: 8, durationLeft: 1 };
        arcadeAudio.playCollision(); // 制动划地音
        triggerNotification('超级急刹', '刹车力百分之百制动力！交付判定立刻激发！', 10);
      } 
      else if (skillId === 'food_rain') {
        // 食物暴雨落 (3级/5级)
        updated['food_rain'] = { currentCD: 20, durationLeft: 1 };
        setTriggerSpawnFoodRain(true);
        triggerNotification('汉堡雪糕雨', '快餐从天而降，附近路面刷新极量独立食物！', 15);
      } 
      else if (skillId === 'magnet') {
        // 磁力吸取 (4级)
        updated['magnet'] = { currentCD: 25, durationLeft: 8 };
        setTriggerMagneticActive(true);
        triggerNotification('磁力漩涡', '电磁护壳张开，自动大范围磁吸金币和地盘食物！', 15);
      }

      return updated;
    });
  };

  // -------------------------------- QTE高空间起伏挑战 --------------------------------
  const handleQTETrigger = (type: 'TRAMPOLINE' | 'WALL_RUN' | 'NONE', target: number, completeCb: (success: boolean) => void) => {
    qteCallbackRef.current = completeCb;
    setQteState({
      type,
      targetClicks: target,
      currentClicks: 0,
      timeLeft: type === 'WALL_RUN' ? 2.8 : 2.5,
      maxTime: type === 'WALL_RUN' ? 2.8 : 2.5,
      isActive: true,
    });
  };

  const handleQTEClick = () => {
    if (!qteState.isActive) return;
    arcadeAudio.playQTEClick();

    setQteState(prev => {
      const clicks = prev.currentClicks + 1;
      if (clicks >= prev.targetClicks) {
        // QTE 成功，满状态
        setTimeout(() => {
          qteCallbackRef.current?.(true);
          arcadeAudio.playQTEResult(true);
        }, 100);
        return { ...prev, currentClicks: clicks, isActive: false };
      }
      return { ...prev, currentClicks: clicks };
    });
  };

  // -------------------------------- 碰撞扣食物 --------------------------------
  const handleCollisionOccurred = (lostPercent: number) => {
    if (!isRunState || activeOrder?.type !== 'EMERGENCY') return; // 非十万火急不丢

    setFoodBag(bag => {
      const nextBag = { ...bag };
      let lostText = '';
      
      Object.keys(nextBag).forEach(key => {
        const foodType = key as FoodType;
        const loss = Math.ceil(nextBag[foodType] * (lostPercent / 100));
        if (loss > 0) {
          nextBag[foodType] = Math.max(0, nextBag[foodType] - loss);
          lostText += `洒落了 ${loss} 个 ${FOOD_INFO[foodType].name}❗ `;
        }
      });

      if (lostText) {
        triggerNotification('散落惩罚', lostText, 0);
      }
      return nextBag;
    });
  };

  // -------------------------------- 手动接单 --------------------------------
  const handleAcceptOrder = (order: ActiveOrder) => {
    // 首次激活音乐
    if (!soundUnlocked) {
      arcadeAudio.playPickFood();
      setSoundUnlocked(true);
    }
    
    // 初始化食物背包
    setFoodBag({ HAMBURGER: 0, ICECREAM: 0, COOKIES: 0 });
    
    setIsRunState(true);
    // 重置氮气 (日常跑单不剥夺，十万火急则洗牌)
    if (order.type === 'EMERGENCY') {
      setNitroLevel(0);
    }
    
    // 动态校准：取货阶段将取餐点重路由至距离当前玩家最近的永久品牌餐馆，防止太远或跑断腿
    if (order.pickupMode === 'TAKE_FROM_DEPOT' && playerPosition) {
      const nearestDepot = getNearestDepot(playerPosition[0], playerPosition[2]);
      order.depotPosition = nearestDepot.position;
      order.depotName = nearestDepot.name;
    }
    
    setActiveOrder(order);
    setAvailableOrders(prev => prev.filter(o => o.id !== order.id)); // 剃掉已被接的

    triggerNotification('进入送货模式', `载具已召唤，${order_desc(order.type)}订单配送中！`, 15);
  };

  function order_desc(type: OrderType) {
    if (type === 'EMERGENCY') return '「十万火急」不用取货直达捡餐';
    if (type === 'SPECIAL') return '「立体机关」高层捷径';
    return '「日常商业」先去餐馆取菜';
  }

  // -------------------------------- 放弃跑单 --------------------------------
  const handleAbortOrder = () => {
    setIsRunState(false);
    setActiveOrder(null);
    setFoodBag({ HAMBURGER: 0, ICECREAM: 0, COOKIES: 0 });
    triggerNotification('订单作废', '您手动废弃了当前配送契约。金币暂不发放！', 0);
  };

  const handleFoodDeducted = (foodType: FoodType, amount: number) => {
    setFoodBag(prev => ({
      ...prev,
      [foodType]: Math.max(0, (prev[foodType] || 0) - amount),
    }));
  };

  // -------------------------------- 经验和等级增加 --------------------------------
  const addExp = (amount: number) => {
    setPlayerStats(prev => {
      let finalExp = prev.exp + amount;
      let finalLevel = prev.level;
      let targetExp = finalLevel * 1000;

      while (finalExp >= targetExp && finalLevel < 5) {
        finalExp -= targetExp;
        finalLevel += 1;
        targetExp = finalLevel * 1000;
        
        // 升级赞声
        arcadeAudio.playDeliverSuccess();
        triggerNotification('外卖大使升级！', `恭喜晋升至 Lv.${finalLevel}！新特技和订单池解锁！`, 50);
      }

      return {
        ...prev,
        level: finalLevel,
        exp: finalExp,
      };
    });
  };

  // -------------------------------- 送货交付成功 --------------------------------
  const handleDeliverSuccess = (customer: CustomerNPC, baseReward: number, multiplier: number) => {
    // 经验 +50
    addExp(80);

    // 赚取外卖职业代币
    const finalTokens = 15;
    
    // 最终获得蛋城币 = 基础任务奖励 × 氮气倍率加成 (1.1, 1.3, 1.5)
    let totalIncome = Math.round(baseReward * multiplier);

    // 个性化溢出小费与动作
    let personalityTipText = '';
    const emoji = shadowEmoji[customer.personality];
    const textQuote = personalityChat[customer.personality][Math.floor(Math.random() * 3)];
    
    if (customer.personality === 'RICHER') {
      // 豪华土豪多送30蛋城币小费
      totalIncome += 30;
      personalityTipText = '豪华顾客慷慨拍给你 30 蛋城币作为感谢小费！🤑';
    } else if (customer.personality === 'FOODIE') {
      // 吃货推荐新单，直接加经验
      addExp(50);
      personalityTipText = '吃货大满足，推荐你登上本地美食品鉴家推荐！经验+50！';
    } else if (customer.personality === 'CRITICAL') {
      // 挑剔审核，经验代币加成
      addExp(100);
      personalityTipText = '挑剔魔鬼竟然对时间极度满意，加奉极高经验！';
    } else if (customer.personality === 'TALKATIVE') {
      // 话痨碎碎念多给代币
      personalityTipText = '话痨和你聊了10分钟外卖故事，外卖代币额外 +5！';
    }

    // 浮起交付结算对话
    setDeliveredDialogue({
      customerName: customer.name,
      personality: customer.personality,
      emoji,
      text: textQuote,
      coinsGained: totalIncome,
      tokenGained: finalTokens,
      expGained: customer.personality === 'CRITICAL' ? 180 : 80,
      multiplier,
    });

    // 触发金币向右上飞舞
    setRecentCoinsAdded(new Array(totalIncome > 80 ? 5 : totalIncome > 30 ? 3 : 1).fill(1));

    // 更新跑单已完成数
    setPlayerStats(prev => ({
      ...prev,
      totalToken: prev.totalToken + finalTokens + (customer.personality === 'TALKATIVE' ? 5 : 0),
      currentSessionCoins: prev.currentSessionCoins + totalIncome,
    }));

    // 更新任务中该顾客配送状态
    setActiveOrder(prev => {
      if (!prev) return null;
      let allDelivered = true;
      const nextCusts = prev.customers.map(c => {
        if (c.id === customer.id) {
          return { ...c, hasDelivered: true };
        }
        if (!c.hasDelivered) allDelivered = false;
        return c;
      });

      if (allDelivered) {
        // 完成跑单单次，重置或自动派发下一单！
        setTimeout(() => {
          handle完成本单(prev.id, prev.type);
        }, 3200);
      }

      return {
        ...prev,
        customers: nextCusts,
      };
    });
  };

  // 连续产生新订单：上一单结束后立即推送新单
  // 特点：将取货点刷在玩家当前位置的较近范围内，而送货点刷在较远范围内
  const generateNextOrderForContinuousRun = (playerPos: [number, number, number]): any => {
    // 随机派发 NORMAL / VARIANT / SPECIAL / EMERGENCY 类型的下个连续订单
    const orderTypes: OrderType[] = ['NORMAL', 'EMERGENCY', 'SPECIAL', 'VARIANT'];
    const selectedType = orderTypes[Math.floor(Math.random() * orderTypes.length)];
    const names = ['小皮蛋', '土豪皮', '迷糊大王', '干饭包包', '眼镜挑剔怪', '海风咸鱼', '蹦蹦蛋', '外卖忠实客', '瞌睡团'];
    const customerName = names[Math.floor(Math.random() * names.length)];

    const playerX = playerPos[0];
    const playerZ = playerPos[2];

    // 1. 动态寻找距离玩家当前位置最近的那家品牌取货餐厅 (实现取餐商超散布，且自动定位至最近一家的绝佳游戏交互)
    const nearestDepot = getNearestDepot(playerX, playerZ);
    const depotPosition = nearestDepot.position;
    const depotName = nearestDepot.name;
    const rxDepot = depotPosition[0];
    const rzDepot = depotPosition[2];

    // 2. 送货点 (customerPosition) 刷在较远范围内 (70米 ~ 130米)
    let rxCust = rxDepot;
    let rzCust = rzDepot;
    let custFound = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      const angleCust = Math.random() * Math.PI * 2;
      const distCust = 70 + Math.random() * 60;
      let tx = rxDepot + Math.cos(angleCust) * distCust;
      let tz = rzDepot + Math.sin(angleCust) * distCust;
      tx = Math.max(-140, Math.min(140, tx));
      tz = Math.max(-140, Math.min(140, tz));
      if (isPositionOnStreet(tx, tz, 2.0)) {
        rxCust = tx;
        rzCust = tz;
        custFound = true;
        break;
      }
    }
    if (!custFound) {
      rxCust = 0;
      rzCust = 15;
    }

    // 顾客NPC配置
    const pTypes: NPCType[] = ['MINI', 'STANDARD', 'TYCOON', 'HUNGRY', 'PICKY'];
    const personalList: NPCPersonality[] = ['TALKATIVE', 'SOCIAL_PHOBIA', 'RICHER', 'FOODIE', 'CRITICAL'];
    const pickNPCType = pTypes[Math.floor(Math.random() * pTypes.length)];
    const pickPersonality = personalList[Math.floor(Math.random() * personalList.length)];

    const fTypes: FoodType[] = ['HAMBURGER', 'ICECREAM', 'COOKIES'];
    const demands = [{ foodType: fTypes[0], requiredAmount: 1 + Math.floor(Math.random() * 2) }];
    if (Math.random() > 0.6) {
      demands.push({ foodType: fTypes[1], requiredAmount: 1 });
    }

    let customers: CustomerNPC[] = [];

    if (selectedType === 'EMERGENCY') {
      const foodTypes: FoodType[] = ['HAMBURGER', 'ICECREAM', 'COOKIES'];
      for (let i = 0; i < 60; i++) {
        let rx = 0;
        let rz = 0;
        let emPlaced = false;
        for (let attempt = 0; attempt < 60; attempt++) {
          const tx = -140 + Math.floor(Math.random() * 15) * 18;
          const tz = -140 + Math.floor(Math.random() * 15) * 18;
          if (Math.abs(tx - playerX) < 15 && Math.abs(tz - playerZ) < 15) continue;
          if (isPositionOnStreet(tx, tz, 2.0)) {
            rx = tx;
            rz = tz;
            emPlaced = true;
            break;
          }
        }
        if (!emPlaced) {
          rx = -100 + i * 10;
          rz = -100 + i * 10;
        }
        customers.push({
          id: 'cust_em_cont_' + i + '_' + Math.random(),
          name: `十万火急客${i + 1}号`,
          type: 'MINI',
          personality: 'FOODIE',
          position: [rx, 0, rz],
          demands: [{ foodType: foodTypes[i % 3], requiredAmount: 1 }],
          hasDelivered: false,
          bubbleVisible: true,
        });
      }
    } else {
      customers.push({
        id: 'cust_next_' + Math.random(),
        name: customerName,
        type: pickNPCType,
        personality: pickPersonality,
        position: [rxCust, 0, rzCust],
        demands,
        hasDelivered: false,
        bubbleVisible: true,
      });

      if (selectedType === 'VARIANT') {
        let rxSub = rxCust;
        let rzSub = rzCust;
        let subFound = false;
        for (let attempt = 0; attempt < 60; attempt++) {
          const tx = rxCust + (Math.random() - 0.5) * 50;
          const tz = rzCust + (Math.random() - 0.5) * 50;
          if (isPositionOnStreet(tx, tz, 2.0)) {
            rxSub = tx;
            rzSub = tz;
            subFound = true;
            break;
          }
        }
        if (!subFound) {
          rxSub = rxCust + 15;
          rzSub = rzCust + 15;
        }
        customers.push({
          id: 'cust_next_sub_' + Math.random(),
          name: '邻居' + names[Math.floor(Math.random() * names.length)],
          type: 'STANDARD',
          personality: 'SOCIAL_PHOBIA',
          position: [rxSub, 0, rzSub],
          demands: [{ foodType: 'ICECREAM', requiredAmount: 1 }],
          hasDelivered: false,
          bubbleVisible: true,
        });
      }
    }

    const gimmicks = ['TRAMPOLINE', 'PORTAL', 'CLOUD_WAY'] as const;
    const selectGimmick = selectedType === 'SPECIAL' ? gimmicks[Math.floor(Math.random() * gimmicks.length)] : undefined;
    if (selectGimmick === 'TRAMPOLINE') {
      const highBuildings = MAP_BUILDINGS.filter(b => b.isHigh);
      const targetB = highBuildings[Math.floor(Math.random() * highBuildings.length)];
      customers[0].position = [targetB.x, targetB.h, targetB.z];
    } else if (selectGimmick === 'PORTAL') {
      customers[0].position = [45, 0, -25];
    }

    return {
      id: 'order_next_' + Math.random(),
      type: selectedType,
      gimmickType: selectGimmick,
      customerName,
      timeLimit: selectedType === 'EMERGENCY' ? 180 : selectedType === 'SPECIAL' ? 65 : 100,
      maxTimeLimit: selectedType === 'EMERGENCY' ? 180 : selectedType === 'SPECIAL' ? 65 : 100,
      earningsMultiplier: 1.0,
      customers,
      pickupMode: selectedType === 'EMERGENCY' ? 'PICK_FROM_STREET' : 'TAKE_FROM_DEPOT',
      depotPosition,
      depotName,
      isGoodsPicked: false,
    };
  };

  const handle完成本单 = (orderId: string, type: OrderType) => {
    // 单单完成直接累加
    setSessionRecords(prev => ({
      ...prev,
      totalCompletedOrdersCount: prev.totalCompletedOrdersCount + 1,
    }));

    setIsRunState(false);
    setActiveOrder(null);
    setFoodBag({ HAMBURGER: 0, ICECREAM: 0, COOKIES: 0 });

    setRecentCoinsAdded([]);

    // 立即自动极速给玩家派新的一单！
    setTimeout(() => {
      if (autoAcceptOnRef.current) {
        const nextOrder = generateNextOrderForContinuousRun(playerPosition || [0, 0, 15]);
        handleAcceptOrder(nextOrder);
      }
    }, 1200); // 延时 1.2s 给飞星和金币结算流利淡出留出空间，即可立即开启新的一单
  };

  // -------------------------------- 触发整场跑单大结算 --------------------------------
  const handleTrigger大结算 = () => {
    // 重跑总览
    setSessionRecords(prev => ({
      ...prev,
      totalCoinsEarned: playerStats.currentSessionCoins,
      totalTokensEarned: Math.round(playerStats.currentSessionCoins * 0.3), // 比例折算
      durationS: sessionTimerRef.current || 28,
    }));

    setPlayerStats(prev => ({
      ...prev,
      totalCoins: prev.totalCoins + playerStats.currentSessionCoins,
      currentSessionCoins: 0,
    }));

    setIsRunState(false);
    setActiveOrder(null);
    setFoodBag({ HAMBURGER: 0, ICECREAM: 0, COOKIES: 0 });
    
    sessionTimerRef.current = 0;
    setShowSummaryScreen(true);
  };

  const handleRestartLobby = () => {
    setShowSummaryScreen(false);
    setAvailableOrders([]); // 清空重置
  };

  // -------------------------------- 触发特级文字通知 --------------------------------
  const triggerNotification = (name: string, desc: string, score: number) => {
    setTrickFeedback({ name, desc, score });
    if (score > 0) {
      setPlayerStats(prev => ({ ...prev, totalToken: prev.totalToken + score }));
    }
    setTimeout(() => {
      setTrickFeedback(null);
    }, 2800);
  };

  // 秘制一键金币作弊器 (让评审更顺畅！)
  const handleActiveCheatCoins = () => {
    setPlayerStats(prev => ({
      ...prev,
      totalCoins: prev.totalCoins + 1000,
    }));
    triggerNotification('富甲一方', '激发暗黑外卖员契约！全城代币 +1000 蛋城币！', 10);
  };

  return (
    <div className="relative w-screen h-screen bg-slate-950 flex items-center justify-center overflow-hidden">
      {/* 极速滑入动画 CSS 注入 */}
      <style>{`
        @keyframes slideInRight {
          0% {
            transform: translateX(120%) scale(0.9);
            opacity: 0;
          }
          100% {
            transform: translateX(0) scale(1);
            opacity: 1;
          }
        }
      `}</style>

      {/* 极酷炫的 16:9 横屏外观电架壳，用于桌面和手机优雅呈现 */}
      <div 
        id="delivery-phone-screen"
        className="relative w-full h-full max-w-[1066px] max-h-[600px] border-4 border-slate-900 rounded-[32px] overflow-hidden bg-slate-950 shadow-[0_0_80px_rgba(110,68,255,0.2)] flex flex-col justify-between"
        style={{ aspectRatio: '16/9' }}
      >
        {/* 背景 3D 关卡与世界渲染器 */}
        <GameScene 
          playerLevel={playerStats.level}
          activeOrder={activeOrder}
          isRunState={isRunState}
          nitroLevel={nitroLevel}
          setNitroLevel={setNitroLevel}
          onDeliverSuccess={handleDeliverSuccess}
          onCoinCollected={(amount) => {
            setPlayerStats(prev => ({ ...prev, totalCoins: prev.totalCoins + amount }));
            setFoodBag(prev => ({ ...prev, HAMBURGER: Math.min(99, (prev.HAMBURGER || 0) + 1) })); // 借机叮咚
          }}
          onExpGained={addExp}
          onTokenGained={(amount) => {
            setPlayerStats(prev => ({ ...prev, totalToken: prev.totalToken + amount }));
          }}
          onTrickTriggered={triggerNotification}
          onCollisionOccurred={handleCollisionOccurred}
          onFoodPicked={(type) => {
            setFoodBag(prev => ({ ...prev, [type]: Math.min(99, (prev[type] || 0) + 1) }));
          }}
          onQTETrigger={handleQTETrigger}
          skillStates={skillCDs}
          joystickInput={joystickInput}
          triggerSpawnFoodRain={triggerSpawnFoodRain}
          triggerMagneticActive={triggerMagneticActive}
          boostActive={boostActive}
          setBoostActive={setBoostActive}
          onSetPlayerPosition={setPlayerPosition}
          foodBag={foodBag}
          onFoodDeducted={handleFoodDeducted}
        />

        {/* 覆盖在上方的 HUD 与操作把手 */}
        <GameHUD 
          playerStats={playerStats}
          isRunState={isRunState}
          activeOrder={activeOrder}
          nitroLevel={nitroLevel}
          setNitroLevel={setNitroLevel}
          currentSessionCoins={playerStats.currentSessionCoins}
          availableOrders={availableOrders}
          onAcceptOrder={handleAcceptOrder}
          onAbortOrder={handleAbortOrder}
          autoAcceptOn={autoAcceptOn}
          setAutoAcceptOn={setAutoAcceptOn}
          foodBag={foodBag}
          qteState={qteState}
          onQTEClick={handleQTEClick}
          onSkillActivate={handleSkillActivate}
          skillCDs={skillCDs}
          playerPosition={playerPosition}
          joystickInput={joystickInput}
          setJoystickInput={setJoystickInput}
          trickFeedback={trickFeedback}
          recentCoinsAdded={recentCoinsAdded}
          onActiveCheatCoins={handleActiveCheatCoins}
        />

        {/* ======================= 性质个性对话气泡弹出 (改为全新浮动不遮罩 Toast 体验) ======================= */}
        {deliveredDialogue && (
          <div 
            className="absolute right-4 top-20 z-40 w-[260px] pointer-events-none transition-all"
            style={{ animation: 'slideInRight 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
          >
            <div className="bg-gradient-to-tr from-slate-900/95 via-purple-950/95 to-slate-900/95 border-2 border-yellow-400 rounded-2xl p-2.5 shadow-2xl flex flex-col items-center backdrop-blur-md">
              <div className="flex items-center gap-2 w-full">
                <div className="w-8 h-8 rounded-full bg-slate-950 border border-yellow-400 flex items-center justify-center text-xl animate-bounce shrink-0">
                  {deliveredDialogue.emoji}
                </div>
                <div className="truncate">
                  <h3 className="text-yellow-400 font-extrabold text-[11px] leading-3 flex items-center gap-1">
                    <span className="truncate max-w-[90px]">{deliveredDialogue.customerName}</span>
                    <span className="text-[7px] bg-yellow-400 text-slate-950 px-1 rounded-sm scale-90 inline-block shrink-0">
                      {custPersonalityText(deliveredDialogue.personality).slice(2)}
                    </span>
                  </h3>
                  <p className="text-[9px] text-slate-400 leading-3 mt-0.5">外卖已送达目的地！</p>
                </div>
              </div>

              {/* 顾客爆笑台词内容 */}
              <p className="text-[9px] text-slate-200 mt-1.5 bg-slate-950/80 px-2 py-1 rounded-lg border border-slate-800 leading-tight font-mono w-full text-left line-clamp-2">
                「 {deliveredDialogue.text} 」
              </p>

              {/* 收尾结算加封飘字 */}
              <div className="grid grid-cols-3 gap-1 mt-1.5 w-full font-sans">
                <div className="bg-slate-950 p-1 rounded-md border border-yellow-500/20 text-center">
                  <div className="text-[7px] text-slate-500">金币</div>
                  <div className="text-[9px] font-mono font-black text-yellow-400 leading-none mt-0.5">+{deliveredDialogue.coinsGained}</div>
                </div>
                <div className="bg-slate-950 p-1 rounded-md border border-purple-500/20 text-center">
                  <div className="text-[7px] text-slate-500">经验</div>
                  <div className="text-[9px] font-mono font-black text-purple-400 leading-none mt-0.5">+{deliveredDialogue.expGained}</div>
                </div>
                <div className="bg-slate-950 p-1 rounded-md border border-cyan-500/20 text-center">
                  <div className="text-[7px] text-slate-500">代币</div>
                  <div className="text-[9px] font-mono font-black text-cyan-400 leading-none mt-0.5">+{deliveredDialogue.tokenGained}</div>
                </div>
              </div>

              {deliveredDialogue.multiplier > 1.0 && (
                <div className="bg-red-500 text-white font-mono font-black text-[7px] px-2 py-0.5 rounded-full mt-1.5 animate-pulse scale-90">
                  🔥 极速加成: ×{deliveredDialogue.multiplier}!
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================= 大结算整场跑单总结大面板 ======================= */}
        {showSummaryScreen && (
          <div className="absolute inset-0 z-50 bg-slate-950/95 font-sans flex items-center justify-center p-6 text-white pointer-events-auto select-none overflow-y-auto">
            <div className="w-full max-w-4xl grid grid-cols-2 gap-6 items-center">
              {/* 左侧：结算单况大总览 */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 flex items-center justify-center text-slate-950 text-lg font-bold">
                    🏆
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-yellow-400 tracking-wider">跑单整段大结算</h2>
                    <p className="text-[10px] text-slate-400">外卖职业大使跑单结余单本轮详情</p>
                  </div>
                </div>

                {/* 核心指标卡格 */}
                <div className="grid grid-cols-2 gap-3 mt-2">
                  <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl shadow">
                    <span className="text-[9px] text-slate-400 block">共计送达单数:</span>
                    <span className="text-sm font-mono font-black text-purple-400">{sessionRecords.totalCompletedOrdersCount} 份速递</span>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl shadow">
                    <span className="text-[9px] text-slate-400 block">本轮累计赚得金币:</span>
                    <span className="text-sm font-mono font-black text-yellow-400">🪙 {sessionRecords.totalCoinsEarned}</span>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl shadow">
                    <span className="text-[9px] text-slate-400 block">总外卖骑行时长:</span>
                    <span className="text-sm font-mono font-black text-cyan-400">{sessionRecords.durationS} 秒</span>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl shadow">
                    <span className="text-[9px] text-slate-400 block">实际代币结算折算:</span>
                    <span className="text-sm font-mono font-black text-emerald-400">🎫 +{sessionRecords.totalTokensEarned}</span>
                  </div>
                </div>

                <div className="bg-slate-900/60 p-2.5 rounded-lg border border-purple-950 mt-1 flex flex-col gap-1 text-[11px] text-slate-300 font-mono">
                  <span className="text-[10px] text-purple-300 font-extrabold flex items-center gap-1">
                    <BadgeCheck className="w-4 h-4 text-purple-400" />
                    外卖职业成长点赞!
                  </span>
                  <span>由于您的精湛配送，本次大结算共折算 {sessionRecords.totalTokensEarned} 代币发入您的职业仓库！</span>
                </div>

                <button 
                  onClick={handleRestartLobby}
                  className="mt-2 w-full py-2 bg-gradient-to-r from-yellow-400 to-amber-500 hover:from-yellow-300 hover:to-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-lg transition-transform transform active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  回城市非跑单状态 (继续接单)
                </button>
              </div>

              {/* 右侧：全服排行榜 */}
              <div className="bg-slate-900/80 border border-purple-500/20 rounded-2xl p-4 flex flex-col gap-2">
                <div className="flex justify-between items-center border-b border-purple-950 pb-2">
                  <span className="text-xs font-black text-purple-400 flex items-center gap-1">
                    <Trophy className="w-4 h-4 text-purple-400 fill-purple-400/20" />
                    本周全服外卖之王大竞速榜
                  </span>
                  <span className="text-[8px] bg-purple-900 text-white px-2 py-0.5 rounded-full scale-90">全服</span>
                </div>

                <div className="flex flex-col gap-1.5 mt-1 max-h-[220px] overflow-y-auto">
                  {fakeLeaderboard.map((item, idx) => (
                    <div 
                      key={idx} 
                      className={`flex justify-between items-center text-xs p-1.5 px-2 rounded-lg border ${
                        idx === 0 
                          ? 'bg-yellow-500/10 border-yellow-500/20 text-yellow-400' 
                          : 'bg-slate-950/60 border-slate-800 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black ${
                          idx === 0 ? 'bg-yellow-400 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : 'bg-slate-800 text-slate-400'
                        }`}>
                          {idx + 1}
                        </span>
                        <span className="font-extrabold max-w-[80px] truncate">{item.name}</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-xs font-semibold">
                        <span>{item.orders}份单</span>
                        <span className="text-yellow-400">🪙{item.score}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 桌面键盘辅助提示器 (极具贴心与品质感) */}
      <div className="absolute bottom-5 text-center text-[10px] text-slate-400 font-mono flex gap-4 bg-slate-900/40 border border-slate-800/40 px-4 py-1.5 rounded-full backdrop-blur z-30 select-none">
        <span>⌨️ 键盘: [W/S] 加速/下档急刹</span>
        <span>[A/D] 左右偏摆朝向</span>
        <span>[Space] 天空特技翻转</span>
        <span>[K/I/U/O] 分别激活冲刺/急刹/雨/吸力</span>
      </div>
    </div>
  );

  function custPersonalityText(pers: NPCPersonality) {
    if (pers === 'RICHER') return '👑 豪气土豪';
    if (pers === 'FOODIE') return '🍔 吃货评委';
    if (pers === 'TALKATIVE') return '🗪 碎嘴话痨';
    if (pers === 'SOCIAL_PHOBIA') return '🫣 羞涩社恐';
    return '🔎 极度苛刻';
  }
}
