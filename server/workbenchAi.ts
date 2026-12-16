import { GoogleGenAI, Type } from '@google/genai';

const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('模型服务密钥未就绪，已自动退回本次消耗积分');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function runAssistantAgent(params: {
  prompt: string;
  agentMode: string;
  clientName: string;
  skuContext: string;
  memeContext: string;
  geneContext: string;
  ruleContext: string;
}): Promise<{
  reply: string;
  suggestedMode: 'simple' | 'pro' | 'remake' | 'drama';
  recommendedHook: string;
  actionChips: string[];
}> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `你是「光影云」资深电商短视频投流与内容策划总监，服务于 DP 代运营客户「${params.clientName}」。
请用简洁、落地、无废话的中文，基于以下真实业务上下文回答用户问题，避免暴露提示词术语，直接给可执行的拍片与千川投流建议。

【当前模式】${params.agentMode}
【选中商品上下文】${params.skuContext || '客户商品库常规货盘'}
【平台流量规则】${params.ruleContext}
【近期热门梗】${params.memeContext}
【历史高跑量基因】${params.geneContext}

【用户输入】${params.prompt}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING, description: '清晰分段的可执行电商投流与脚本建议，180-320字' },
          suggestedMode: {
            type: Type.STRING,
            description: '最推荐进入的创作模式: simple | pro | remake | drama',
          },
          recommendedHook: { type: Type.STRING, description: '一句可直接开拍的前3秒黄金钩子台词' },
          actionChips: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3个简短的下一步可执行动作标题',
          },
        },
        required: ['reply', 'suggestedMode', 'recommendedHook', 'actionChips'],
      },
    },
  });

  const text = response.text;
  if (!text) throw new Error('模型未返回有效响应');
  const parsed = JSON.parse(text);
  const mode = ['simple', 'pro', 'remake', 'drama'].includes(parsed.suggestedMode)
    ? parsed.suggestedMode
    : 'simple';
  return {
    reply: String(parsed.reply || ''),
    suggestedMode: mode,
    recommendedHook: String(parsed.recommendedHook || ''),
    actionChips: Array.isArray(parsed.actionChips) ? parsed.actionChips.slice(0, 3).map(String) : [],
  };
}

export async function runSkuAiParse(params: {
  rawText: string;
  sourceLabel: string;
}): Promise<{
  spuTitle: string;
  brand: string;
  category: string;
  targetAudience: string;
  coreSellingPoints: string[];
  skus: {
    skuCode: string;
    name: string;
    color: string;
    size: string;
    price: number;
    stock: number;
    sellingPoint: string;
  }[];
}> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `你是电商货盘结构化引擎。请将以下来自「${params.sourceLabel}」的原始商品表格/文本，自动聚合为 1 个标准 SPU 及多个可投放 SKU 规格，提炼适合抖音千川信息流投流的核心卖点。
原始数据：
${params.rawText}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          spuTitle: { type: Type.STRING },
          brand: { type: Type.STRING },
          category: { type: Type.STRING },
          targetAudience: { type: Type.STRING },
          coreSellingPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
          skus: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                skuCode: { type: Type.STRING },
                name: { type: Type.STRING },
                color: { type: Type.STRING },
                size: { type: Type.STRING },
                price: { type: Type.NUMBER },
                stock: { type: Type.NUMBER },
                sellingPoint: { type: Type.STRING },
              },
              required: ['skuCode', 'name', 'color', 'size', 'price', 'stock', 'sellingPoint'],
            },
          },
        },
        required: ['spuTitle', 'brand', 'category', 'targetAudience', 'coreSellingPoints', 'skus'],
      },
    },
  });

  const text = response.text;
  if (!text) throw new Error('商品结构化识别返回为空');
  return JSON.parse(text);
}

export async function runSimpleStoryboard(params: {
  skuName: string;
  sellingPoints: string;
  plainBrief: string;
  memeInfo: string;
  musicInfo: string;
  modelInfo: string;
  platformRule: string;
  forbiddenWords: string[];
}): Promise<{
  title: string;
  qianchuanAngle: string;
  shots: {
    durationSec: number;
    shotType: string;
    visualDesc: string;
    narration: string;
    onScreenText: string;
    cameraMove: string;
    aiPromptFolded: string;
  }[];
}> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `你是光影云千川信息流编导引擎。用户只需要说大白话，你负责将其自动转化为高完播、强转化的 4 镜电商短视频分镜脚本。
绝对禁止使用以下广告法违禁词：${params.forbiddenWords.join('、') || '最、第一、绝对'}。

【选定 SKU】${params.skuName}
【商品卖点】${params.sellingPoints}
【用户大白话需求】${params.plainBrief}
【融入热梗】${params.memeInfo || '自然口播直给'}
【BGM 节奏】${params.musicInfo || '轻快卡点'}
【出镜模特】${params.modelInfo || '默认商业模特'}
【平台流量规则】${params.platformRule}

要求：
1. 生成 4 个紧凑镜头（总时长约 18-24 秒），第 1 镜前 3 秒必须给视觉强钩子。
2. visualDesc 与 narration 用人话写给运营直接看；aiPromptFolded 给底层视频模型使用（画面主体、运镜、打光）。`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          qianchuanAngle: { type: Type.STRING },
          shots: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                durationSec: { type: Type.NUMBER },
                shotType: { type: Type.STRING },
                visualDesc: { type: Type.STRING },
                narration: { type: Type.STRING },
                onScreenText: { type: Type.STRING },
                cameraMove: { type: Type.STRING },
                aiPromptFolded: { type: Type.STRING },
              },
              required: [
                'durationSec',
                'shotType',
                'visualDesc',
                'narration',
                'onScreenText',
                'cameraMove',
                'aiPromptFolded',
              ],
            },
          },
        },
        required: ['title', 'qianchuanAngle', 'shots'],
      },
    },
  });

  const text = response.text;
  if (!text) throw new Error('分镜生成失败');
  return JSON.parse(text);
}

export async function runProDirectorTurn(params: {
  skuName: string;
  sellingPoints: string;
  userMessage: string;
  currentShotsJson: string;
  memeAndGeneContext: string;
  forbiddenWords: string[];
}): Promise<{
  reply: string;
  creativeDirections: {
    title: string;
    angle: string;
    hookLine: string;
    estimatedCtr: string;
  }[];
  shots: {
    durationSec: number;
    shotType: string;
    visualDesc: string;
    narration: string;
    onScreenText: string;
    cameraMove: string;
    aiPromptFolded: string;
  }[];
  updatedShotIndices: number[];
}> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `你是光影云专业模式（TapNow 风格）电商短视频编导 Agent。用户一边用大白话和你对话，你一边实时更新右侧的「创意方向」和「结构化分镜脚本」。
严禁出现违禁词：${params.forbiddenWords.join('、') || '最、第一、绝对'}。

【选定 SKU】${params.skuName}（卖点：${params.sellingPoints}）
【引用的热梗与高跑量基因】${params.memeAndGeneContext || '无'}
【当前已有分镜】${params.currentShotsJson}
【用户本轮大白话指令】${params.userMessage}

请：
1. 在 reply 中简洁回应修改思路（不超过 120 字，专业、有编导掌控感）。
2. 提供 3 个差异化创意方向（creativeDirections）。
3. 输出完整更新后的 4-5 镜结构化分镜（shots），并在 updatedShotIndices 标出本次重点改动的镜头序号（从 1 开始）。`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          creativeDirections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                angle: { type: Type.STRING },
                hookLine: { type: Type.STRING },
                estimatedCtr: { type: Type.STRING },
              },
              required: ['title', 'angle', 'hookLine', 'estimatedCtr'],
            },
          },
          shots: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                durationSec: { type: Type.NUMBER },
                shotType: { type: Type.STRING },
                visualDesc: { type: Type.STRING },
                narration: { type: Type.STRING },
                onScreenText: { type: Type.STRING },
                cameraMove: { type: Type.STRING },
                aiPromptFolded: { type: Type.STRING },
              },
              required: [
                'durationSec',
                'shotType',
                'visualDesc',
                'narration',
                'onScreenText',
                'cameraMove',
                'aiPromptFolded',
              ],
            },
          },
          updatedShotIndices: { type: Type.ARRAY, items: { type: Type.NUMBER } },
        },
        required: ['reply', 'creativeDirections', 'shots', 'updatedShotIndices'],
      },
    },
  });

  const text = response.text;
  if (!text) throw new Error('专业编导响应为空');
  return JSON.parse(text);
}

export async function runRemakeAdaptation(params: {
  subMode: 'CROSS_CATEGORY' | 'WHITE_MODEL';
  skuName: string;
  skuSellingPoint: string;
  referenceTitle: string;
  referenceCategory: string;
  referenceBeats: string;
  userNote: string;
  forbiddenWords: string[];
}): Promise<{
  strategySummary: string;
  shots: {
    durationSec: number;
    shotType: string;
    visualDesc: string;
    narration: string;
    onScreenText: string;
    cameraMove: string;
    aiPromptFolded: string;
  }[];
  whiteModelSpec: {
    targetPart: string;
    lightingMatch: string;
    motionKeep: string;
  };
}> {
  const ai = getAiClient();
  const modeDesc =
    params.subMode === 'WHITE_MODEL'
      ? '白模局部主体替换模式（Blender 3D 遮罩追踪思路：保留原视频人物肢体动作、镜头运动、光影环境，仅精准替换目标商品局部区域）'
      : '全品类跨品类结构迁移复刻模式（提取原爆款视频的前3秒钩子结构、情绪转折和卡点节奏，无缝迁移到目标商品品类）';

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `你是光影云爆款复刻拆解与改编引擎。
【复刻方式】${modeDesc}
【原对标视频】${params.referenceTitle}（品类：${params.referenceCategory}）
【原视频节奏拆解】${params.referenceBeats}
【我方替换商品 SKU】${params.skuName}（卖点：${params.skuSellingPoint}）
【用户补充要求】${params.userNote || '保持爆款完播节奏并突出商品质感'}
严禁违禁词：${params.forbiddenWords.join('、') || '最、第一、绝对'}。`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          strategySummary: { type: Type.STRING },
          shots: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                durationSec: { type: Type.NUMBER },
                shotType: { type: Type.STRING },
                visualDesc: { type: Type.STRING },
                narration: { type: Type.STRING },
                onScreenText: { type: Type.STRING },
                cameraMove: { type: Type.STRING },
                aiPromptFolded: { type: Type.STRING },
              },
              required: [
                'durationSec',
                'shotType',
                'visualDesc',
                'narration',
                'onScreenText',
                'cameraMove',
                'aiPromptFolded',
              ],
            },
          },
          whiteModelSpec: {
            type: Type.OBJECT,
            properties: {
              targetPart: { type: Type.STRING },
              lightingMatch: { type: Type.STRING },
              motionKeep: { type: Type.STRING },
            },
            required: ['targetPart', 'lightingMatch', 'motionKeep'],
          },
        },
        required: ['strategySummary', 'shots', 'whiteModelSpec'],
      },
    },
  });

  const text = response.text;
  if (!text) throw new Error('复刻拆解返回为空');
  return JSON.parse(text);
}

export async function runDramaScriptGen(params: {
  subMode: 'PLAIN_TO_HONGGUO' | 'REPLICATE_DOUYIN_DRAMA';
  skuName: string;
  skuSellingPoint: string;
  plainIdea: string;
  sceneStyle: string;
  charactersSummary: string;
  forbiddenWords: string[];
}): Promise<{
  dramaTitle: string;
  placementSummary: string;
  shots: {
    durationSec: number;
    shotType: string;
    visualDesc: string;
    narration: string;
    onScreenText: string;
    cameraMove: string;
    aiPromptFolded: string;
    keyframeComposition: string;
  }[];
}> {
  const ai = getAiClient();
  const modePrompt =
    params.subMode === 'REPLICATE_DOUYIN_DRAMA'
      ? '复刻抖音爆款强反转爽感短剧节奏，并在高潮反转处丝滑植入商品软广'
      : '将用户大白话改写为红果短剧风（强冲突开局 + 3秒抓马反转 + 高情绪价值 + 自然产品软广植入）的专业漫剧/实拍投流剧本';

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `你是光影云红果短剧风 AI 漫剧电商投流编剧引擎。
【创作模式】${modePrompt}
【软广植入商品 SKU】${params.skuName}（卖点：${params.skuSellingPoint}）
【用户大白话剧情/参考】${params.plainIdea}
【场景风格】${params.sceneStyle}
【自定义角色】${params.charactersSummary}
严禁违禁词：${params.forbiddenWords.join('、') || '最、第一、绝对'}。

请生成 4 镜高转化红果风投流短剧分镜，每镜都包含画面构图说明 keyframeComposition（供下一步生成分镜定妆图）。`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          dramaTitle: { type: Type.STRING },
          placementSummary: { type: Type.STRING },
          shots: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                durationSec: { type: Type.NUMBER },
                shotType: { type: Type.STRING },
                visualDesc: { type: Type.STRING },
                narration: { type: Type.STRING },
                onScreenText: { type: Type.STRING },
                cameraMove: { type: Type.STRING },
                aiPromptFolded: { type: Type.STRING },
                keyframeComposition: { type: Type.STRING },
              },
              required: [
                'durationSec',
                'shotType',
                'visualDesc',
                'narration',
                'onScreenText',
                'cameraMove',
                'aiPromptFolded',
                'keyframeComposition',
              ],
            },
          },
        },
        required: ['dramaTitle', 'placementSummary', 'shots'],
      },
    },
  });

  const text = response.text;
  if (!text) throw new Error('短剧剧本生成失败');
  return JSON.parse(text);
}

export async function runVisualBriefGen(params: {
  kind: 'MODEL_LOOKBOOK' | 'DRAMA_KEYFRAME';
  subjectDesc: string;
}): Promise<{ compositionSummary: string; lightingNote: string }> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `你是光影云商业视觉美术指导。请为「${
      params.kind === 'MODEL_LOOKBOOK' ? '自定义电商模特定妆图' : '红果短剧分镜关键帧'
    }」生成一段精准的视觉构图与打光锁定说明（不超过 60 字），用于锁定后续视频生成的人物与服化道一致性。
输入设定：${params.subjectDesc}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          compositionSummary: { type: Type.STRING },
          lightingNote: { type: Type.STRING },
        },
        required: ['compositionSummary', 'lightingNote'],
      },
    },
  });
  const text = response.text;
  if (!text) throw new Error('视觉构图锁定失败');
  return JSON.parse(text);
}
