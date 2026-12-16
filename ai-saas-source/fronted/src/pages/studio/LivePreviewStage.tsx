import type { AspectRatio, ShootStyle, StudioMode } from './DirectStudio';
import { estimateShotsFor } from './StudioControls';

export interface AutoPromptInputs {
  mode: StudioMode;
  platform: string;
  ratio: AspectRatio;
  duration: number;
  resolution: string;
  liveMode?: boolean;
  shootStyle: ShootStyle;
  shootStyleLabel: string;
  productNames: string[];
  prompt: string;
  promptSource: 'user' | 'ai' | 'empty';
  productKnowledgeLines: string[];
  audienceAngle: string;
  remakeStyle: string;
  storySetup: string;
  modelName: string | null;
  sceneName: string | null;
  voiceLabel: string;
  isSilentMode: boolean;
  bgmLabel: string;
  brandExclusiveOnly: boolean;
  knowledgeNames: string[];
}

/**
 * 按「1.用户创意指令（最高） > 2.商品库AI解析详情 > 3.AI创意方向与随机性」三级优先级实时拼装视频生成提示词
 * 当时长等于 3s 或开启 Live 实况图模式时，自动注入 3 秒实况图封面定格与丝滑微动约束
 */
export function buildLiveCompiledPrompt(input: AutoPromptInputs): string {
  const prodLabel =
    input.productNames.length > 1
      ? `${input.productNames[0]}等${input.productNames.length}款商品`
      : input.productNames[0] || '待选主推商品';
  const isLive3s = input.liveMode || Math.round(input.duration) === 3;
  const shots = isLive3s ? 1 : estimateShotsFor(input.duration);
  const modeMap: Record<StudioMode, string> = {
    ONE_CLICK: '简易极速带货',
    FRAMEWORK: '导演级分镜精控',
    REMAKE: '爆款结构复刻改编',
    STORY: '反转剧情带货短剧',
  };

  const trimmedInput = input.prompt.trim();
  const hasUserDirect = Boolean(trimmedInput) && input.promptSource === 'user';
  const hasAiSpark = Boolean(trimmedInput) && input.promptSource === 'ai';
  const productFacts = input.productKnowledgeLines.filter(Boolean).join('；');

  const lines = [
    `【主体与投放】商品：${prodLabel}｜平台：${input.platform}｜画幅：${input.ratio} · ${input.duration}s${
      isLive3s ? '（Live 实况图格式）' : `（约${shots}镜）`
    } · ${input.resolution}`,
    isLive3s
      ? '【Live 实况图规格】3 秒单镜丝滑微动，前 0.5 秒保持主体高清晰度与居中构图以作为实况封面静帧，自然循环收尾无硬切。'
      : '',
    `【导演风格】${modeMap[input.mode]} · ${input.shootStyleLabel}${
      input.mode === 'FRAMEWORK' && input.audienceAngle.trim()
        ? `｜切入人群：${input.audienceAngle.trim()}`
        : input.mode === 'REMAKE' && input.remakeStyle
          ? `｜改编策略：${input.remakeStyle}`
          : input.mode === 'STORY' && input.storySetup.trim()
            ? `｜剧情冲突：${input.storySetup.trim()}`
            : ''
    }`,
    hasUserDirect ? `【1·用户核心创意（最高优先）】${trimmedInput}` : '',
    productFacts
      ? `【${hasUserDirect ? '2' : '1'}·商品库解析知识】${productFacts}`
      : `【${hasUserDirect ? '2' : '1'}·商品库解析知识】依托「${prodLabel}」已建档外观、材质与实拍细节呈现核心卖点`,
    hasAiSpark
      ? `【2·灵感乍现（AI 创意方向）】${trimmedInput}`
      : hasUserDirect
        ? '【3·AI 创意补充】严格遵循以上用户创意与商品库事实，仅补充转场节奏与镜头表现力。'
        : isLive3s
          ? '【2·AI 创意补充】围绕商品核心材质与光影微动设计 3 秒氛围感镜头，确保首帧即成片级封面。'
          : '【2·AI 创意补充】围绕商品库解析细节自动拓展前 3 秒钩子与镜头随机创意。',
    `【视听资产】模特：${input.modelName || 'AI自动匹配'}｜场景：${input.sceneName || 'AI自动匹配'}｜声音：${
      input.isSilentMode ? '无声纯画面输出' : input.voiceLabel
    }｜BGM：${input.isSilentMode ? '无' : input.bgmLabel}`,
    input.brandExclusiveOnly
      ? '【品牌独占护栏】严禁出现任何第三方品牌 Logo、竞品标识或竞品穿搭，全程仅允许本品牌商品出镜。'
      : '【画面约束】允许无 Logo 纯色基础款补足全身穿搭，仍禁止第三方品牌标识。',
    input.knowledgeNames.length
      ? `【已挂载知识】${input.knowledgeNames.slice(0, 4).join('、')}`
      : '',
  ];

  return lines.filter(Boolean).join('\n');
}
