import { NPCPersonality } from './types';

// 不同客户性格对应的 Q萌 Emoji
export const shadowEmoji: Record<NPCPersonality, string> = {
  RICHER: '😎',
  FOODIE: '😋',
  TALKATIVE: '🤪',
  SOCIAL_PHOBIA: '🫣',
  CRITICAL: '🧐',
};

// 各种性格的顾客爆笑交付台词 quote (3条轮询)
export const personalityChat: Record<NPCPersonality, string[]> = {
  TALKATIVE: [
    '太不容易了！刚才我打排位落水了，多亏有这个汉堡，你要知道昨天我其实点了一杯奶茶遇到别家外卖员...',
    '哎呀！外卖小哥，今天真快！我刚才本在和蛋仔城的小红蛋吹牛呢，我就说是你送迟早到，这不，这巧了...',
    '今天太阳真的火爆，你们送餐真是太伟大了！要是我也有一个后尾箱我一定全城跑酷。对了我家就在隔壁...'
  ],
  SOCIAL_PHOBIA: [
    '谢... 辛苦了，放门口其实就可以... 我，我先开门拿了哦...',
    '噢！很准时... 祝，祝你今天好运！那我，那我就先进屋关门了！',
    '那个，送外卖真是辛苦你啦。这个零钱... 给你！那个，不要跟邻居说我点了三份汉堡哦...'
  ],
  RICHER: [
    '速度就是硬道理！不用找了，本少爷今天心情好，这把小费都归你！继续保持你的极速飙车！',
    '不错！这是你守时应得的高昂报酬！本少爷有的是蛋城币，只要你送得快，代币全包了！',
    '哇，汉堡还是热乎乎的！大大的赞，今晚我要在别墅区大宴宾客，这是本大少额外砸你的红包！'
  ],
  FOODIE: [
    '吸溜！这香味简直从外卖箱喷薄而出，彩虹雪糕冰冰凉，汉堡油脂极其丰沛！老板我给你五星大好评！',
    '太爽了！我本在疯狂流口水，这汉堡简直拯救了我的灵魂！快去把我家楼下奶茶也拉一单送来！',
    '*嗷呜大嚼* 唔！饼干金黄酥脆！送餐大使你值得本地美食家推荐！下次必须点你送单！'
  ],
  CRITICAL: [
    '根据我的放大镜审核，包装完好率99.98%，温度下降在容忍范围内。时间吻合，点头给予你完美配送奖！',
    '还算合格。要知道，上一任外卖员把雪糕送成汤，本侦探可是给了一星！你过关了，这是你完美的嘉赏！',
    '嗯... 车架干净，你甚至在屋顶上做了圆周空翻特技才落地？操作还算流畅，这个五星差评我就豁免了！'
  ]
};

// 排行榜虚拟数据
export interface LeaderboardItem {
  name: string;
  orders: number;
  score: number;
}

export const fakeLeaderboard: LeaderboardItem[] = [
  { name: '🥇 尖叫皮皮蛋', orders: 98, score: 7920 },
  { name: '🥈 淘气淘淘蛋', orders: 84, score: 6480 },
  { name: '🥉 外卖车神小黑', orders: 79, score: 5880 },
  { name: '🎖️ 土豪皮老板', orders: 67, score: 5210 },
  { name: '🎖️ 送餐特工队阿蛋', orders: 58, score: 4120 },
  { name: '🎖️ 暴风汉堡王', orders: 49, score: 3670 },
  { name: '🎖️ 追风少年蛋崽', orders: 38, score: 2890 },
  { name: '🎖️ 屋顶特技阿星', orders: 31, score: 2150 },
];

export const cheatComments = [
  '全城快餐大爆发！',
  '已经给你的尾电召来至高能量电波！',
  '财神金币大撒网！',
];
