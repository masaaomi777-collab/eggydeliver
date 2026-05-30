import React, { useState, useEffect, useRef } from 'react';
import { CustomerNPC, FoodType, OrderType, QTEState, ActiveOrder, PlayerStats, FOOD_INFO } from '../types';
import { Sparkles, Zap, MapPin, CheckCircle, Flame, Shield, Compass, Navigation, RefreshCw, Trophy, RotateCcw } from 'lucide-react';
import { arcadeAudio } from '../audio';

interface GameHUDProps {
  playerStats: PlayerStats;
  isRunState: boolean;
  activeOrder: ActiveOrder | null;
  nitroLevel: number;
  setNitroLevel: React.Dispatch<React.SetStateAction<number>>;
  currentSessionCoins: number;
  availableOrders: any[];
  onAcceptOrder: (order: ActiveOrder) => void;
  onAbortOrder: () => void;
  autoAcceptOn: boolean;
  setAutoAcceptOn: (on: boolean) => void;
  foodBag: Record<FoodType, number>;
  qteState: QTEState;
  onQTEClick: () => void;
  onSkillActivate: (skillId: string) => void;
  skillCDs: { [key: string]: { currentCD: number; durationLeft: number } };
  playerPosition: [number, number, number];
  joystickInput: { x: number; y: number } | null;
  setJoystickInput: (input: { x: number; y: number } | null) => void;
  trickFeedback: { name: string; desc: string; score: number } | null;
  recentCoinsAdded: number[];
  onActiveCheatCoins: () => void;
}

export default function GameHUD({
  playerStats,
  isRunState,
  activeOrder,
  nitroLevel,
  setNitroLevel,
  currentSessionCoins,
  availableOrders,
  onAcceptOrder,
  onAbortOrder,
  autoAcceptOn,
  setAutoAcceptOn,
  foodBag,
  qteState,
  onQTEClick,
  onSkillActivate,
  skillCDs,
  playerPosition,
  joystickInput,
  setJoystickInput,
  trickFeedback,
  recentCoinsAdded,
  onActiveCheatCoins,
}: GameHUDProps) {
  // 模拟摇杆逻辑
  const joystickContainerRef = useRef<HTMLDivElement>(null);
  const [joystickPos, setJoystickPos] = useState({ x: 0, y: 0 });
  const [isDraggingJoystick, setIsDraggingJoystick] = useState(false);

  const handleJoystickStart = (e: React.MouseEvent | React.TouchEvent) => {
    setIsDraggingJoystick(true);
    updateJoystick(e);
  };

  const handleJoystickMove = (e: MouseEvent | TouchEvent) => {
    if (!isDraggingJoystick) return;
    updateJoystick(e);
  };

  const handleJoystickEnd = () => {
    setIsDraggingJoystick(false);
    setJoystickPos({ x: 0, y: 0 });
    setJoystickInput(null);
  };

  const updateJoystick = (e: any) => {
    if (!joystickContainerRef.current) return;
    const rect = joystickContainerRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    
    let clientX = 0;
    let clientY = 0;

    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const maxRadius = 40; // 摇杆最大偏移半径

    if (distance === 0) {
      setJoystickPos({ x: 0, y: 0 });
      setJoystickInput({ x: 0, y: 0 });
      return;
    }

    const angle = Math.atan2(dy, dx);
    const clampedDist = Math.min(distance, maxRadius);
    
    const posX = Math.sin(angle) * (clampedDist / maxRadius) * maxRadius;
    const posY = Math.cos(angle) * (clampedDist / maxRadius) * maxRadius;
    
    setJoystickPos({ x: posX, y: -posY }); // Y轴在ThreeJS是前后，摇杆向上是向前(-y)
    
    // 归一化输入 [-1, 1]
    setJoystickInput({
      x: dx / maxRadius,
      y: -dy / maxRadius, // 摇杆向上代表向前推进
    });
  };

  useEffect(() => {
    if (isDraggingJoystick) {
      window.addEventListener('mousemove', handleJoystickMove);
      window.addEventListener('mouseup', handleJoystickEnd);
      window.addEventListener('touchmove', handleJoystickMove);
      window.addEventListener('touchend', handleJoystickEnd);
    }
    return () => {
      window.removeEventListener('mousemove', handleJoystickMove);
      window.removeEventListener('mouseup', handleJoystickEnd);
      window.removeEventListener('touchmove', handleJoystickMove);
      window.removeEventListener('touchend', handleJoystickEnd);
    };
  }, [isDraggingJoystick]);

  // 金币投抛动画
  const [coinAnims, setCoinAnims] = useState<{ id: number; left: number; top: number }[]>([]);
  useEffect(() => {
    if (recentCoinsAdded.length > 0) {
      const newCoins = recentCoinsAdded.map((_, i) => ({
        id: Math.random() + i,
        left: 50 + (Math.random() - 0.5) * 80,
        top: 55 + (Math.random() - 0.5) * 80,
      }));
      setCoinAnims(prev => [...prev, ...newCoins]);
      
      // 0.8秒后自动清理
      setTimeout(() => {
        setCoinAnims(prev => prev.slice(newCoins.length));
      }, 800);
    }
  }, [recentCoinsAdded]);

  return (
    <div className="absolute inset-0 z-20 pointer-events-none font-sans flex flex-col justify-between p-4 pb-2">
      {/* 飞金币DOM特效 */}
      {coinAnims.map(coin => (
        <div
          key={coin.id}
          className="fixed z-50 text-[32px] animate-bounce pointer-events-none transition-all duration-[800ms] cubic-bezier(0.19, 1, 0.22, 1)"
          style={{
            left: `${coin.left}%`,
            top: `${coin.top}%`,
            transform: 'translate(-50%, -50%) scale(1.5)',
            opacity: 1,
            animationName: 'fly-to-ui',
            animation: 'flyToCoins 0.8s forwards'
          }}
        >
          🪙
        </div>
      ))}

      {/* 注入金币抛物线动画CSS */}
      <style>{`
        @keyframes flyToCoins {
          0% {
            transform: scale(0.6) translate(0, 0);
            opacity: 1;
          }
          100% {
            left: 88%;
            top: 24px;
            transform: scale(0.2) translate(0, 0);
            opacity: 0.2;
          }
        }
      `}</style>

      {/* ======================= 顶栏区域 ======================= */}
      <div className="flex justify-between items-start w-full pointer-events-auto">
        {/* 左侧：外卖员玩家资历卡 */}
        <div className="flex items-center bg-slate-900/90 border border-amber-500/30 rounded-xl px-3 py-1.5 shadow-lg shadow-purple-950/20 backdrop-blur-sm gap-2">
          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 flex items-center justify-center font-black text-slate-950 text-sm border-2 border-slate-950 shadow-inner">
            🛵
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-amber-400 font-extrabold text-xs">外卖大使</span>
              <span className="bg-purple-600 text-white font-mono font-bold text-[9px] px-1 rounded-sm">Lv.{playerStats.level}</span>
            </div>
            {/* 经验进度条 */}
            <div className="w-24 bg-slate-950 h-1.5 rounded-full overflow-hidden border border-slate-800 mt-1">
              <div 
                className="bg-gradient-to-r from-purple-500 to-pink-500 h-full transition-all duration-300"
                style={{ width: `${Math.min(100, (playerStats.exp / (playerStats.level * 1000 || 1)) * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* 顶部中央：派单跑单倒计时与限时面板 */}
        {isRunState && activeOrder && (
          <div className="flex flex-col items-center">
            <div className="bg-red-500/90 text-white px-5 py-1 border-2 border-white rounded-full flex items-center gap-1.5 font-mono text-sm tracking-widest font-black shadow-md shadow-red-950/40 animate-pulse">
              <Flame className="w-4 h-4 fill-white" />
              <span>
                {activeOrder.type === 'EMERGENCY' ? '十万火急!' : '订单限时:'} {Math.max(0, Math.floor(activeOrder.timeLimit))}S
              </span>
            </div>
            {/* 进度提示条 */}
            <div className="w-40 bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-700 mt-1">
              <div 
                className="bg-red-500 h-full transition-all duration-100"
                style={{ width: `${(activeOrder.timeLimit / activeOrder.maxTimeLimit) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* 右侧：代币与蛋城币 */}
        <div className="flex flex-col gap-1.5 items-end">
          <div 
            onClick={onActiveCheatCoins}
            className="flex items-center bg-slate-950/90 border border-yellow-400 rounded-full px-3 py-1 cursor-help hover:scale-105 active:scale-95 transition-all text-xs font-black text-yellow-400 font-mono shadow-md"
          >
            <span className="mr-1.5">🪙 赚取金币:</span>
            <span className="text-[13px] text-white">
              {isRunState ? currentSessionCoins : playerStats.totalCoins}
              <span className="text-[10px] text-amber-400 pl-0.5">币</span>
            </span>
          </div>

          <div className="flex items-center bg-slate-950/90 border border-purple-400 rounded-full px-3 py-1 text-[11px] font-black text-purple-300 font-mono shadow-md">
            <span className="mr-1.5">🎫 外卖代币:</span>
            <span className="text-white">{playerStats.totalToken}</span>
          </div>
        </div>
      </div>

      {/* ======================= 中间区域 ======================= */}
      <div className="flex justify-between items-center w-full h-full my-1 relative">
        {/* 左侧：非跑单状态下的接单派单栏, 或者是当前订单进度 */}
        <div className="w-[170px] pointer-events-auto shrink-0 select-none">
          {!isRunState ? (
            <div className="bg-slate-950/95 border-2 border-purple-500/70 rounded-2xl p-2.5 shadow-xl flex flex-col gap-2 backdrop-blur-sm">
              <div className="flex justify-between items-center border-b border-purple-950 pb-1">
                <span className="text-[11px] font-black text-purple-400 tracking-wider flex items-center gap-1">
                  <Compass className="w-3.5 h-3.5 animate-spin text-purple-400" />
                  街机外卖派单栏
                </span>
              </div>

              {/* 订单列表选项 */}
              <div className="flex flex-col gap-1.5 max-h-[140px] overflow-y-auto pr-0.5">
                {availableOrders.length === 0 ? (
                  <div className="text-[10px] text-slate-500 text-center py-4">正在GPS扫描新单点...</div>
                ) : (
                  availableOrders.map((order: ActiveOrder) => (
                    <div 
                      key={order.id}
                      onClick={() => onAcceptOrder(order)}
                      className="bg-slate-900 border border-slate-800 hover:border-amber-500 rounded-lg p-1.5 hover:bg-slate-800 transition-all cursor-pointer flex flex-col gap-0.5"
                    >
                      <div className="flex justify-between items-center text-[9px]">
                        <span className={`px-1 rounded-sm text-[8px] font-extrabold ${roleColor(order.type)}`}>
                          {roleText(order.type)}
                        </span>
                        <span className="text-yellow-400 font-mono font-bold">🪙{order.timeLimit * 2}</span>
                      </div>
                      <div className="text-[10px] text-white font-extrabold truncate">
                        目标: {order.customerName}
                      </div>
                      <div className="text-[8px] text-slate-400">
                        {order.type === 'EMERGENCY' ? '路面拾取，不取直接送' : '先中转取货 → 后交付'}
                      </div>
                    </div>
                  ))
                )}
              </div>
              
              <div className="pt-1.5 border-t border-purple-950 flex justify-center">
                <label className="flex items-center gap-1.5 cursor-pointer hover:opacity-80 transition-opacity">
                  <input 
                    type="checkbox" 
                    className="w-3.5 h-3.5 rounded bg-slate-800 border border-purple-500 cursor-pointer"
                    checked={autoAcceptOn}
                    onChange={(e) => setAutoAcceptOn(e.target.checked)}
                  />
                  <span className="text-[10px] text-purple-300 font-bold tracking-wide">自动接单</span>
                </label>
              </div>
            </div>
          ) : (
            // 跑单状态下的任务指引栏
            activeOrder && (
              <div className="bg-slate-950/95 border-2 border-red-500/60 rounded-2xl p-2 px-2.5 shadow-xl flex flex-col gap-1.5 backdrop-blur-sm text-[11px]">
                <div className="flex justify-between items-center border-b border-red-950 pb-1">
                  <span className="text-red-400 font-black tracking-wider flex items-center gap-1">
                    <Navigation className="w-3.5 h-3.5 text-red-500" />
                    正在跑单中
                  </span>
                  <button 
                    onClick={onAbortOrder}
                    className="text-[9px] bg-slate-900 hover:bg-red-900 border border-red-900 px-1.5 py-0.5 rounded text-red-400 font-bold transition-all"
                  >
                    放弃跑
                  </button>
                </div>

                <div className="text-white">
                  {activeOrder.pickupMode === 'TAKE_FROM_DEPOT' && !activeOrder.isGoodsPicked ? (
                    <div className="flex items-center gap-1">
                      <span className="animate-ping w-2 h-2 rounded-full bg-amber-500 inline-block shrink-0" />
                      <span className="font-extrabold text-amber-300">① 骑去【{activeOrder.depotName || '商家餐厅'}】提餐</span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-0.5">
                      <span className="font-extrabold text-green-400">② 骑去配送点交付</span>
                      <div className="pl-2 border-l border-slate-700 flex flex-col gap-1 text-[9px] text-slate-400 mt-1 max-h-[80px] overflow-y-auto">
                        {activeOrder.customers.map((cust, idx) => (
                          <div key={cust.id} className="flex justify-between items-center bg-slate-900 p-1 rounded">
                            <span className="truncate max-w-[80px]">{(idx + 1) + '. ' + cust.name}</span>
                            <span>{cust.hasDelivered ? '✅ 已送' : '🍴 等送'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          )}
        </div>

        {/* 屏幕中央偏左：特技评级Nice/Great特效 (DOM浮动动画) */}
        {trickFeedback && (
          <div className="absolute left-1/2 top-4 -translate-x-1/2 flex flex-col items-center justify-center animate-bounce pointer-events-none text-center select-none z-40 bg-slate-950/80 border border-yellow-400/30 p-2.5 rounded-2xl backdrop-blur">
            <span className="text-[13px] text-yellow-400 font-black tracking-widest">{trickFeedback.name.toUpperCase()}!</span>
            <span className="text-[9px] text-slate-300">{trickFeedback.desc}</span>
            <div className="bg-yellow-400 text-slate-950 font-mono font-black text-xs px-2 py-0.5 rounded-full mt-1">
              +{trickFeedback.score} 代币
            </div>
          </div>
        )}

        {/* 屏幕中央：QTE 拍打连连击 (最高潮立体机关玩法) */}
        {qteState.isActive && (
          <div className="absolute left-[35%] top-[10%] w-[30%] pointer-events-auto bg-slate-950/95 border-4 border-cyan-400 rounded-3xl p-4 flex flex-col items-center justify-center text-center shadow-2xl backdrop-blur shadow-cyan-950/50 z-50">
            <div className="flex items-center gap-1.5 text-cyan-400 font-black text-sm">
              <Zap className="w-5 h-5 fill-cyan-400 animate-pulse" />
              <span>{qteState.type === 'TRAMPOLINE' ? '高空弹射! 点击抢救!' : '天边大楼! 疯狂抓稳!'}</span>
            </div>
            
            <p className="text-[10px] text-slate-300 mt-1.5">
              要在有限时间内狂拍下方按钮归位！
            </p>

            <div className="w-full bg-slate-900 h-3 rounded-full border border-slate-700 overflow-hidden mt-3 relative">
              <div 
                className="bg-gradient-to-r from-cyan-400 to-purple-500 h-full transition-all"
                style={{ width: `${(qteState.currentClicks / qteState.targetClicks) * 100}%` }}
              />
              <span className="absolute inset-0 text-[10px] text-center font-bold text-white self-center leading-3">
                {qteState.currentClicks}/{qteState.targetClicks} 全点击
              </span>
            </div>

            <button 
              onClick={onQTEClick}
              className="mt-4 w-20 h-20 rounded-full bg-cyan-400 hover:bg-cyan-300 border-4 border-slate-950 font-black text-slate-950 text-xl shadow-lg shadow-cyan-400/20 active:scale-95 active:bg-cyan-500 cursor-pointer flex items-center justify-center"
            >
              TAP!
            </button>

            <span className="text-red-400 text-[11px] font-mono font-bold mt-2.5 flex items-center gap-1">
              ⌛ 仅剩 {qteState.timeLeft.toFixed(1)} 秒
            </span>
          </div>
        )}

        {/* 右侧：十万火急单下的食物容器背包 */}
        {isRunState && activeOrder && activeOrder.type === 'EMERGENCY' && (
          <div className="bg-slate-950/95 border border-purple-500/40 rounded-2xl p-2.5 shrink-0 w-[85px] shadow-lg backdrop-blur text-xs flex flex-col gap-1.5 pointer-events-auto">
            <span className="text-[10px] font-extrabold text-slate-400 text-center border-b border-purple-950 pb-1">
              🥡 送货箱
            </span>
            {Object.keys(FOOD_INFO).map(key => {
              const item = FOOD_INFO[key as FoodType];
              const count = foodBag[key as FoodType] || 0;
              return (
                <div key={key} className="flex items-center justify-between">
                  <span className="text-sm select-none">{item.icon}</span>
                  <span className={`font-mono text-[11px] font-bold ${count > 0 ? 'text-white' : 'text-slate-600'}`}>
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ======================= 底部：氮气桶、仪表盘与雷达、及右侧技能把手 ======================= */}
      <div className="flex justify-between items-end w-full mt-auto">
        {/* 左侧：微缩GPS雷达小地图 + 模拟电动摇杆虚拟操控 */}
        <div className="flex items-end gap-3 pointer-events-auto">
          {/* 雷达大圆 */}
          <div className="w-[100px] h-[100px] rounded-full bg-slate-950/95 border-2 border-purple-500/40 shadow-inner relative overflow-hidden flex items-center justify-center">
            {/* 雷达扫略波纹 */}
            <div className="absolute inset-0 bg-gradient-to-r from-purple-500/5 to-transparent animate-spin duration-[4000ms] pointer-events-none" />
            
            {/* 雷达十字线 */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-full h-[1px] bg-purple-500/10" />
              <div className="h-full w-[1px] bg-purple-500/10" />
            </div>

            {/* 自己居中：朝前箭头 */}
            <div className="absolute z-10 w-3 h-3 text-cyan-400 select-none">
              ▲
            </div>

            {/* GPS 坐标映射 (200*200 世界比例挂钩 100px 视图) */}
            {isRunState && activeOrder && (
              <>
                {/* 1. 取货餐馆 */}
                {activeOrder.pickupMode === 'TAKE_FROM_DEPOT' && !activeOrder.isGoodsPicked && activeOrder.depotPosition && (
                  (() => {
                    const dx = activeOrder.depotPosition[0] - playerPosition[0];
                    const dz = activeOrder.depotPosition[2] - playerPosition[2];
                    const mapX = Math.max(5, Math.min(95, 50 + (dx / 200) * 100));
                    const mapZ = Math.max(5, Math.min(95, 50 + (dz / 200) * 100));
                    return (
                      <div 
                        className="absolute w-2.5 h-2.5 rounded-full bg-amber-400 border border-slate-950 animate-pulse outline outline-1 outline-amber-500/50"
                        style={{
                          left: `${mapX}%`,
                          top: `${mapZ}%`,
                        }}
                        title="餐馆"
                      />
                    );
                  })()
                )}

                {/* 2. 顾客配送目标 */}
                {activeOrder.customers.map(cust => {
                  if (cust.hasDelivered) return null;
                  const dx = cust.position[0] - playerPosition[0];
                  const dz = cust.position[2] - playerPosition[2];
                  // 映射到半径50内
                  const mapX = 50 + (dx / 200) * 100;
                  const mapZ = 50 + (dz / 200) * 100;
                  
                  return (
                    <div 
                      key={cust.id}
                      className={`absolute w-3 h-3 rounded-full flex items-center justify-center text-[8px] font-bold border border-slate-950 animate-bounce`}
                      style={{
                        left: `${Math.max(10, Math.min(90, mapX))}%`,
                        top: `${Math.max(10, Math.min(90, mapZ))}%`,
                        background: cust.type === 'TYCOON' ? '#ffcf00' : '#4dabff',
                      }}
                    >
                      🍴
                    </div>
                  );
                })}
              </>
            )}
          </div>

          {/* 模拟操控电玩：摇杆 Container */}
          <div 
            ref={joystickContainerRef}
            onMouseDown={handleJoystickStart}
            onTouchStart={handleJoystickStart}
            className="w-[90px] h-[90px] rounded-full bg-slate-900/90 border border-slate-700/60 shadow-lg relative flex items-center justify-center cursor-move"
          >
            <div className="absolute text-[8px] text-slate-500 font-bold select-none top-1">加速向前</div>
            <div className="absolute text-[8px] text-slate-500 font-bold select-none bottom-1">倒档刹车</div>
            
            {/* 摇杆头 */}
            <div 
              className="w-9 h-9 rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 shadow-lg border-2 border-slate-950 absolute transition-transform"
              style={{
                transform: `translate(${joystickPos.x}px, ${-joystickPos.y}px)`
              }}
            />
          </div>
        </div>

        {/* 底部中央：三格氮气加油槽 + 加速极爽消耗按钮 */}
        <div className="flex flex-col items-center bg-slate-950/80 border border-slate-800 rounded-xl px-4 py-2 select-none backdrop-blur shadow-md">
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-black text-rose-500">氮气充能桶</span>
            {nitroLevel > 0 && (
              <span className="bg-red-500 text-white text-[9px] font-black px-1 rounded transform scale-90 animate-pulse">
                ×{nitroLevel === 1 ? '1.1' : nitroLevel === 2 ? '1.3' : '1.5'} 倍率!
              </span>
            )}
          </div>

          <div className="flex gap-1.5 mt-1.5">
            {[1, 2, 3].map((g) => (
              <div 
                key={g} 
                className={`w-9 h-5 rounded-md border border-slate-900 transition-all flex items-center justify-center ${
                  nitroLevel >= g 
                    ? 'bg-gradient-to-t from-red-600 via-orange-500 to-yellow-400 shadow-md animate-pulse border-orange-400' 
                    : 'bg-slate-900'
                }`}
              >
                {nitroLevel >= g && <Flame className="w-3.5 h-3.5 text-white fill-white" />}
              </div>
            ))}
          </div>
          <span className="text-[8px] text-slate-500 pr-1 mt-1 font-mono">跳跃或特技增加积累</span>
        </div>

        {/* 右侧：载具五个主动技能按钮(依蛋仔派对环形右摇杆，2,3,4,5级分别解锁) */}
        <div className="relative w-[180px] h-[170px] pointer-events-auto shrink-0 select-none">
          {/* 1. 中心把手最核心：[跳跃] (1级, space) */}
          <button 
            onClick={() => onSkillActivate('jump')}
            className={`absolute left-[55px] top-[50px] w-14 h-14 rounded-full bg-yellow-400 hover:bg-yellow-300 border-4 border-slate-950 font-black text-slate-950 text-[11px] shadow-lg flex flex-col items-center justify-center cursor-pointer transition-all active:scale-95`}
          >
            <span>跳跃</span>
            <span className="text-[7px] font-mono leading-3">Space</span>
          </button>

          {/* 2. [[冲刺加速]] (2级解锁，上) */}
          {playerStats.level >= 2 ? (
            <button 
              onClick={() => onSkillActivate('rush')}
              disabled={isCDing('rush')}
              className={`absolute left-[62px] top-[0px] w-11 h-11 rounded-full border-2 border-slate-950 font-black text-white text-[9px] shadow-md flex flex-col items-center justify-center cursor-pointer transition-all active:scale-95 ${
                isCDing('rush') 
                  ? 'bg-slate-800 text-slate-500' 
                  : 'bg-gradient-to-tr from-amber-600 to-red-500 hover:from-amber-500 hover:to-red-400'
              }`}
            >
              <span>冲刺</span>
              {isCDing('rush') ? (
                <span className="text-[8px] font-mono scale-90">{(skillCDs['rush']?.currentCD).toFixed(0)}s</span>
              ) : (
                <span className="text-[7px] font-mono">K键</span>
              )}
            </button>
          ) : (
            <div className="absolute left-[62px] top-[0px] w-11 h-11 rounded-full bg-slate-950/70 border border-slate-800 flex items-center justify-center text-[18px] text-slate-600" title="Lv.2解锁">
              🔒
            </div>
          )}

          {/* 3. [[急刹闪避]] (1级解锁，左) */}
          {playerStats.level >= 1 ? (
            <button 
              onClick={() => onSkillActivate('brake')}
              disabled={isCDing('brake')}
              className={`absolute left-[6px] top-[53px] w-11 h-11 rounded-full border-2 border-slate-950 font-black text-white text-[9px] shadow-md flex flex-col items-center justify-center cursor-pointer transition-all active:scale-95 ${
                isCDing('brake') 
                  ? 'bg-slate-800 text-slate-500' 
                  : 'bg-gradient-to-tr from-cyan-600 to-blue-500 hover:from-cyan-500 hover:to-blue-400'
              }`}
            >
              <span>急刹</span>
              {isCDing('brake') ? (
                <span className="text-[8px] font-mono scale-90">{(skillCDs['brake']?.currentCD).toFixed(0)}s</span>
              ) : (
                <span className="text-[7px] font-mono">I键</span>
              )}
            </button>
          ) : (
            <div className="absolute left-[6px] top-[53px] w-11 h-11 rounded-full bg-slate-950/70 border border-slate-800 flex items-center justify-center text-[18px] text-slate-600" title="Lv.1解锁">
              🔒
            </div>
          )}

          {/* 4. [[食物雨]] (解锁，下) */}
          {playerStats.level >= 3 ? (
            <button 
              onClick={() => onSkillActivate('food_rain')}
              disabled={isCDing('food_rain')}
              className={`absolute left-[62px] top-[106px] w-11 h-11 rounded-full border-2 border-slate-950 font-black text-white text-[9px] shadow-md flex flex-col items-center justify-center cursor-pointer transition-all active:scale-95 ${
                isCDing('food_rain') 
                  ? 'bg-slate-800 text-slate-500' 
                  : 'bg-gradient-to-tr from-green-600 to-emerald-500 hover:from-green-500 hover:to-emerald-400'
              }`}
            >
              <span>食物雨</span>
              {isCDing('food_rain') ? (
                <span className="text-[8px] font-mono scale-90">{(skillCDs['food_rain']?.currentCD).toFixed(0)}s</span>
              ) : (
                <span className="text-[7px] font-mono">U键</span>
              )}
            </button>
          ) : (
            <div className="absolute left-[62px] top-[106px] w-11 h-11 rounded-full bg-slate-950/70 border border-slate-800 flex items-center justify-center text-[18px] text-slate-600" title="Lv.3解锁">
              🔒
            </div>
          )}

          {/* 5. [[磁铁吸取]] (4级解锁，右) */}
          {playerStats.level >= 4 ? (
            <button 
              onClick={() => onSkillActivate('magnet')}
              disabled={isCDing('magnet')}
              className={`absolute left-[118px] top-[53px] w-11 h-11 rounded-full border-2 border-slate-950 font-black text-white text-[9px] shadow-md flex flex-col items-center justify-center cursor-pointer transition-all active:scale-95 ${
                isCDing('magnet') 
                  ? 'bg-slate-800 text-slate-500' 
                  : 'bg-gradient-to-tr from-purple-600 to-pink-500 hover:from-purple-500 hover:to-pink-400'
              }`}
            >
              <span>磁铁</span>
              {isCDing('magnet') ? (
                <span className="text-[8px] font-mono scale-90">{(skillCDs['magnet']?.currentCD).toFixed(0)}s</span>
              ) : (
                <span className="text-[7px] font-mono">O键</span>
              )}
            </button>
          ) : (
            <div className="absolute left-[118px] top-[53px] w-11 h-11 rounded-full bg-slate-950/70 border border-slate-800 flex items-center justify-center text-[18px] text-slate-600" title="Lv.4游戏解锁">
              🔒
            </div>
          )}
        </div>
      </div>
    </div>
  );

  function isCDing(skill: string) {
    return skillCDs[skill] && skillCDs[skill].currentCD > 0;
  }

  function roleColor(type: OrderType) {
    if (type === 'EMERGENCY') return 'bg-red-500 text-white';
    if (type === 'SPECIAL') return 'bg-cyan-500 text-slate-950';
    if (type === 'VARIANT') return 'bg-purple-500 text-white';
    return 'bg-blue-500 text-white';
  }

  function roleText(type: OrderType) {
    if (type === 'EMERGENCY') return '十万火急单';
    if (type === 'SPECIAL') return '立体机关单';
    if (type === 'VARIANT') return '多点变种单';
    return '日常普通单';
  }
}
