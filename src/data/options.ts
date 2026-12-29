import { DepthLevel, PasscodeSymbolId, ReflectionEntry } from '../types/models';

export interface WeatherOption {
  id: string;
  label: string;
  emoji: string;
  color: string;
}

export interface FeelingOption {
  id: string;
  label: string;
  emoji: string;
  color: string;
}

export interface DepthOption {
  id: DepthLevel;
  label: string;
  subtitle: string;
}

export interface PasscodeSymbolOption {
  id: PasscodeSymbolId;
  label: string;
  emoji: string;
}

export const GRADE_OPTIONS: string[] = [
  '未就学児',
  '小学1年',
  '小学2年',
  '小学3年',
  '小学4年',
  '小学5年',
  '小学6年',
  '中学1年',
  '中学2年',
  '中学3年',
  '高校1年',
  '高校2年',
  '高校3年',
  '成人',
];

export const PRESCHOOL_AGE_OPTIONS: number[] = [0, 1, 2, 3, 4, 5];

export const DEPTH_OPTIONS: DepthOption[] = [
  {
    id: 'light',
    label: 'かるく',
    subtitle: '天気・気持ち・一問・明日の小さな願い（短時間で残せます）',
  },
  {
    id: 'normal',
    label: 'ふつう',
    subtitle: '場面や助けてほしいこと・自由記述もあわせて記録します',
  },
  {
    id: 'deep',
    label: 'じっくり',
    subtitle: 'からだの感じまで含めて、ゆっくり言葉にします',
  },
];

export const WEATHER_OPTIONS: WeatherOption[] = [
  { id: 'はれ', label: 'はれ', emoji: '☀️', color: '#D4B46A' },
  { id: 'くもり', label: 'くもり', emoji: '☁️', color: '#94A3AD' },
  { id: 'あめ', label: 'あめ', emoji: '🌧️', color: '#6E90AD' },
  { id: 'かぜ', label: 'かぜ', emoji: '💨', color: '#78A38F' },
  { id: 'かみなり', label: 'かみなり', emoji: '⚡', color: '#8A7FA3' },
  { id: 'きり', label: 'きり', emoji: '🌫️', color: '#A9B0AC' },
  { id: 'ゆき', label: 'ゆき', emoji: '❄️', color: '#A4BBCB' },
  { id: 'にじ', label: 'にじ', emoji: '🌈', color: '#C59989' },
];

export const FEELING_OPTIONS: FeelingOption[] = [
  { id: 'うれしい', label: 'うれしい', emoji: '😊', color: '#D4B46A' },
  { id: 'おだやか', label: 'おだやか', emoji: '🌿', color: '#78A38F' },
  { id: 'ほっとした', label: 'ほっとした', emoji: '😮‍💨', color: '#84AB97' },
  { id: 'たのしい', label: 'たのしい', emoji: '✨', color: '#CFA66E' },
  { id: 'ありがとう', label: 'ありがとう', emoji: '🌸', color: '#C59989' },
  { id: 'イライラ', label: 'イライラ', emoji: '😣', color: '#B3857B' },
  { id: 'さみしい', label: 'さみしい', emoji: '🫂', color: '#7A93AB' },
  { id: '不安', label: '不安', emoji: '😟', color: '#8A7FA3' },
  { id: 'つかれた', label: 'つかれた', emoji: '🛌', color: '#94A3AD' },
  { id: 'モヤモヤ', label: 'モヤモヤ', emoji: '💭', color: '#A3A8A3' },
  { id: 'かなしい', label: 'かなしい', emoji: '💧', color: '#6E90AD' },
  { id: 'こわい', label: 'こわい', emoji: '🌙', color: '#7E8BA3' },
  { id: 'くやしい', label: 'くやしい', emoji: '🔥', color: '#B88D74' },
  { id: '言いづらい', label: '言いづらい', emoji: '🤐', color: '#8D9894' },
  { id: 'ひとりでいたい', label: 'ひとりでいたい', emoji: '🌌', color: '#6F8094' },
  { id: 'わかってほしい', label: 'わかってほしい', emoji: '💬', color: '#B89E72' },
];

export const BUILTIN_FEELING_SET = new Set(FEELING_OPTIONS.map((f) => f.id));

export const SCENE_OPTIONS: string[] = [
  '学校',
  '施設',
  '友だち',
  '家族',
  'ひとりの時間',
  '放課後・部活',
  'そのほか',
];

export const BODY_OPTIONS: string[] = [
  '胸がぎゅっとする',
  'おなかが重い',
  '頭が重い・痛い',
  '肩や手に力が入る',
  'だるい・ねむい',
  'からだが軽い',
  'とくにない',
];

export const INNER_PROMPTS_BY_DEPTH: Record<DepthLevel, string[]> = {
  light: [
    '今日、いちばん心に残っている瞬間はどれですか？',
    'いまの自分にひとつだけ言葉をかけるとしたら、何と言いますか？',
    '今日の自分に「おつかれさま」を伝えるなら、どんなことですか？',
  ],
  normal: [
    '今日、気持ちが少し動いた場面には、どんなことがありましたか？',
    '言葉にするほどではないけれど、気にかかっていることはありますか？',
    '今日、大切にしたかったことや守りたいと思ったものは何ですか？',
  ],
  deep: [
    '心の天気や気持ちの奥に、どんな思いが隠れている気がしますか？',
    '誰かにはまだ話していないけれど、自分の中では大事にしていることは何ですか？',
    '最近の自分を振り返ってみて、少しずつ変わってきたと感じることはありますか？',
    'もし安心できる場所があるとしたら、そこで何をして過ごしたいですか？',
  ],
};

export const HELP_OR_SHOW_OPTIONS: string[] = [
  '話を聞いてほしい',
  'そっとしておいてほしい',
  '一緒に考えてほしい',
  'そばにいてほしい',
  '見せたいものがある',
  'いまはとくにない',
];

export const TOMORROW_WISH_OPTIONS: string[] = [
  'よく眠りたい',
  '静かに過ごしたい',
  '誰かと話したい',
  '好きなことをしたい',
  'いつも通りでいい',
];

export const PASSCODE_SYMBOLS: PasscodeSymbolOption[] = [
  { id: 'moon', label: '月', emoji: '🌙' },
  { id: 'star', label: '星', emoji: '⭐' },
  { id: 'bird', label: '鳥', emoji: '🕊️' },
  { id: 'leaf', label: '葉', emoji: '🌿' },
  { id: 'wave', label: '波', emoji: '🌊' },
  { id: 'flower', label: '花', emoji: '🌸' },
  { id: 'candle', label: '灯り', emoji: '🕯️' },
  { id: 'book', label: '本', emoji: '📖' },
  { id: 'key', label: '鍵', emoji: '🔑' },
];

export function getPasscodeSymbol(id: PasscodeSymbolId): PasscodeSymbolOption {
  return PASSCODE_SYMBOLS.find((s) => s.id === id) ?? PASSCODE_SYMBOLS[0];
}

export function formatPasscodeLabels(passcode: PasscodeSymbolId[]): string {
  return passcode.map((id) => getPasscodeSymbol(id).label).join(' ・ ');
}

export function getDepthLabel(depth: DepthLevel): string {
  return DEPTH_OPTIONS.find((d) => d.id === depth)?.label ?? depth;
}

export function getWeatherOption(weatherId: string): WeatherOption | undefined {
  return WEATHER_OPTIONS.find((w) => w.id === weatherId);
}

export function getWeatherEmoji(weatherId: string): string {
  return getWeatherOption(weatherId)?.emoji ?? '';
}

export function getWeatherColor(weatherId: string): string {
  return getWeatherOption(weatherId)?.color ?? '#A5A198';
}

export function getFeelingOption(feelingId: string): FeelingOption | undefined {
  return FEELING_OPTIONS.find((f) => f.id === feelingId);
}

export function getFeelingEmoji(feelingId: string): string {
  return getFeelingOption(feelingId)?.emoji ?? '';
}

export function getFeelingColor(feelingId: string): string {
  const found = getFeelingOption(feelingId);
  if (found) return found.color;
  // Deterministic classical muted pigment for custom feeling words
  const palette = ['#B59D6D', '#7E948C', '#827694', '#72899E', '#A88977', '#8F968A'];
  let hash = 0;
  for (let i = 0; i < feelingId.length; i += 1) {
    hash = (hash * 31 + feelingId.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

export function getStarColorForEntry(entry: ReflectionEntry): string {
  if (entry.weathers.length > 0) {
    return getWeatherColor(entry.weathers[0]);
  }
  if (entry.feelings.length > 0) {
    return getFeelingColor(entry.feelings[0]);
  }
  return '#B6D3C1';
}
