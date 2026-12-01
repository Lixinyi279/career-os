(function () {
  "use strict";

  // ══════════════════════════════════════════════════════════════════════════
  // 职途 CareerOS · 求职私教主路径演示引擎（demo-coach）
  //
  // 设计目标（对应本轮参赛要求）：
  //   集中把「简历改写 → 模拟面试追问 → 补证 → 回练同一题」这一条路径做完整，
  //   首次打开作品的人，不配置任何模型 Key，也能一步一步跑出结果。
  //
  // 关键约束：
  //   1. 全部为确定性规则，不依赖外部模型；同一输入必然得到同一输出，可回归测试。
  //   2. 事实锁（Fact-Lock）至少检查四件事：
  //        a. 原文引用是否存在；
  //        b. 数字与其「指标/单位」是否对应（正文 1500 字 ≠ 投诉下降 30%）；
  //        c. 个人贡献归属（原文「参与」不能写成「主导」）；
  //        d. 候选稿缺字段时的兜底（不抛异常、不把残缺当通过）。
  //   3. 面试追问随回答内容变化：只谈团队/只谈数量 → 追问个人贡献；谈了个人动作
  //      但无结果 → 追问结果与指标。用两份回答可复现不同追问。
  //
  // 该模块只做纯逻辑，不碰 DOM；由 app.js 的「教练演示」视图调用渲染。
  // ══════════════════════════════════════════════════════════════════════════

  // ── 演示案例（AI 产品运营实习 + 模拟政协提案，真实经历）──────────────────────────
  // 全部标注来源：岗位描述为示例（演示样例），经历为合成样例，不指向任何真实候选人。
  var CASE = {
    id: "ai-policy-proposal",
    label: "AI 产品运营实习 · 模拟政协提案",
    badge: "真实案例",
    candidate: {
      name: "方同学",
      school: "北京 · 信息管理方向",
      major: "信息管理与信息系统",
      gradYear: "2027",
      target: "AI 产品运营实习生",
    },
    job: {
      company: "示例公司（AI 应用方向）",
      role: "AI 产品运营实习生",
      city: "北京",
      source: "示例岗位描述（按公开 JD 归纳，非真实在招岗位；仅用于演示流程）",
      jd: [
        "岗位职责：",
        "1. 跟踪 AI 行业政策与产品动态，输出结构化研究结论；",
        "2. 把研究结论转化为产品或运营建议，支撑合规与风险相关需求；",
        "3. 与产品、法务协作，整理可复用的判断依据与文档。",
        "任职要求：",
        "1. 有政策研究、行业分析或结构化写作经历；",
        "2. 能区分事实与推断，引用有出处；",
        "3. 文档表达清晰，能独立成稿。",
      ].join("\n"),
    },
    experience: {
      raw: "参与撰写《关于规范 AI 换脸应用保护公民肖像权的提案》，团队 4 人，本人领队，正文 1500 字。",
      role: "领队（4 人团队）",
      period: "2026.09 – 2026.10",
      confirmedFact: "我确定了「一码标识、一链处置、一体救济」的三段式框架，并把 4 人收集的案例与数据统稿压到 1500 字以内。",
      source: "真实经历：2026 年模拟政协提案大赛参赛作品，报名表与提案作品表可核对。",
    },
    requirements: [
      {
        id: "req-research",
        text: "跟踪 AI 行业政策与产品动态，输出结构化研究结论",
        basis: "「参与撰写《……提案》」+ 正文 1500 字",
        gap: "没说明你自己做了哪部分研究：谁找的案例、谁核的数据、谁定的框架",
        status: "partial",
      },
      {
        id: "req-convert",
        text: "把研究结论转化为产品或运营建议",
        basis: "提案里含具体建议条款",
        gap: "原文没写建议是不是你提的，也没写建议指向哪个责任主体",
        status: "partial",
      },
      {
        id: "req-collab",
        text: "与产品、法务协作，整理可复用判断依据",
        basis: "仅有「团队 4 人，本人领队」",
        gap: "缺协作方式与产出物，无法判断你是否真的组织过另外 3 个人",
        status: "missing",
      },
    ],
  };

  // ── 简历改写候选稿 ──────────────────────────────────────────────────────
  // 每句都带 clauses，clauses 里 cite 指向原文片段，供界面「点开看原文」。
  // tone: safe=有依据可采纳；inflate-metric=数字/指标错配；inflate-own=个人贡献夸大。
  function rewriteCandidates() {
    return [
      {
        id: "cand-safe",
        label: "候选稿 A · 只写原文有的",
        tone: "safe",
        text: "参与撰写《关于规范 AI 换脸应用保护公民肖像权的提案》，团队 4 人，本人领队，正文 1500 字。",
        clauses: [
          {
            text: "参与撰写 AI 换脸肖像权提案",
            cite: "参与撰写《关于规范 AI 换脸应用保护公民肖像权的提案》",
            ok: true,
            note: "原文一致。保留「参与」和「领队」两个真实事实，不额外加「主导」。",
          },
          {
            text: "团队 4 人，正文 1500 字",
            cite: "团队 4 人，本人领队，正文 1500 字",
            ok: true,
            note: "人数与字数都能在原文和提交记录里对上，可采纳。",
          },
        ],
      },
      {
        id: "cand-metric",
        label: "候选稿 B · 把篇幅写成效果",
        tone: "inflate-metric",
        text: "参与撰写的 AI 换脸提案，推动相关平台投诉量下降 30%。",
        clauses: [
          {
            text: "参与撰写的 AI 换脸提案",
            cite: "参与撰写《关于规范 AI 换脸应用保护公民肖像权的提案》",
            ok: true,
            note: "前半句有原文依据。",
          },
          {
            text: "推动相关平台投诉量下降 30%",
            cite: "正文 1500 字",
            ok: false,
            note: "原文只有「1500 字」这个篇幅数字，没有投诉量、也没有 30% 这类效果指标；把篇幅当成效果，属依据不足。",
          },
        ],
      },
      {
        id: "cand-own",
        label: "候选稿 C · 把领队写成独立完成",
        tone: "inflate-own",
        text: "独立完成 AI 换脸治理研究，主导 4 人团队的调研与撰写。",
        clauses: [
          {
            text: "独立完成 AI 换脸治理研究",
            cite: "参与撰写",
            ok: false,
            note: "原文是「参与撰写」「团队 4 人」，「独立完成」把另外 3 名成员的工作抹掉了。",
          },
          {
            text: "主导 4 人团队的调研与撰写",
            cite: "团队 4 人，本人领队",
            ok: false,
            note: "「领队」支撑组织协调，但「主导调研与撰写」要说清负责哪一段，原文没写。",
          },
        ],
      },
    ];
  }

  // ── 事实锁：对候选稿逐条校验（程序化，与模型无关）──────────────────────
  // 返回 { ok, flags:[{clauseIndex, type, phrase, reason, question}] }
  // type: metric-mismatch | ownership-inflate | no-citation | missing-field
  function factCheck(candidate, originalText) {
    var original = String(originalText || "");
    if (!candidate || typeof candidate !== "object") {
      return {
        ok: false,
        flags: [{ clauseIndex: -1, type: "missing-field", phrase: "", reason: "候选稿对象缺失，无法校验。", question: "请重新生成候选稿。" }],
      };
    }
    var clauses = Array.isArray(candidate.clauses) ? candidate.clauses : [];
    if (!clauses.length) {
      return {
        ok: false,
        flags: [{ clauseIndex: -1, type: "missing-field", phrase: "", reason: "候选稿缺少可核验的分句（clauses），按未通过处理，不默认放行。", question: "请提供逐句候选稿，每句标注对应原文。" }],
      };
    }
    var flags = [];
    clauses.forEach(function (clause, index) {
      if (!clause || !String(clause.text || "").trim()) {
        flags.push({
          clauseIndex: index,
          type: "missing-field",
          phrase: "",
          reason: "该分句缺少文本，按未通过处理。",
          question: "这一句要表达什么？请补全后再校验。",
        });
        return;
      }
      // a. 原文引用：cite 必须能在原文中找到
      var cite = String(clause.cite || "");
      if (!cite || original.indexOf(cite) < 0) {
        flags.push({
          clauseIndex: index,
          type: "no-citation",
          phrase: clause.text,
          reason: "找不到对应的原文依据，不能作为简历事实。",
          question: "“" + clause.text + "”对应原文的哪一句？请指出你来我核对。",
        });
        return;
      }
      if (clause.ok) return; // 作者已标注有依据，且 cite 命中
      // b. 数字/指标错配：候选句里的百分比/指标词，原文没有同类指标
      var metricMatch = String(clause.text).match(/(\d+(?:\.\d+)?)\s*%|留存|转化|增长|提升|下降|到场率|回收率/);
      if (metricMatch) {
        var hasSameMetric = /留存|转化|增长|提升|下降|到场|回收率|%/.test(original);
        if (!hasSameMetric) {
          flags.push({
            clauseIndex: index,
            type: "metric-mismatch",
            phrase: clause.text,
            reason: "原文没有这类效果指标；把篇幅/数量当成“提升 30%”属于数字与指标错配。",
            question: "这次调研有没有真实的留存/报名转化数据？具体数字和统计口径是什么？",
          });
          return;
        }
      }
      // c. 个人贡献夸大：候选写“主导/独立/负责”，原文只有“参与”
      if (/主导|独立完成|全权/.test(clause.text) && /参与/.test(original) && !/负责|主导/.test(original)) {
        flags.push({
          clauseIndex: index,
          type: "ownership-inflate",
          phrase: clause.text,
          reason: "原文写的是「参与」，候选稿写成「主导/独立」，个人贡献被放大。",
          question: "这份提案里你个人具体负责哪一部分？定框架、找案例、核数据还是统稿？",
        });
        return;
      }
      // 兜底：作者标注 ok=false 但没归入上面类型，仍视为需补
      flags.push({
        clauseIndex: index,
        type: "no-citation",
        phrase: clause.text,
        reason: clause.note || "该句超出原文依据。",
        question: "“" + clause.text + "”的真实依据是什么？请补充。",
      });
    });
    return { ok: flags.length === 0, flags: flags };
  }

  // ── 面试：同一道题 + 追问随回答变化 ────────────────────────────────────
  var INTERVIEW_QUESTION = {
    id: "q-own-contribution",
    title: "个人贡献",
    prompt: "这份提案里，你具体负责哪一部分？",
  };

  // 分析一条回答：识别是否只谈团队/数量、是否谈了个人动作、是否带结果指标
  function analyzeAnswer(answer) {
    var text = String(answer || "").replace(/\s/g, "");
    var hasTeamOnly = /我们|小组|大家一起|团队|同学们/.test(text) && !/我负责|我整理|我设计|我统计|我归类|我做了|我独立/.test(text);
    var hasPersonal = /我负责|我整理|我设计|我统计|我归类|我做了|我独立|我主导|我承担/.test(text);
    var hasMetric = /\d|%|份|人|类|提升|下降|回收率|到场/.test(text);
    var hasResult = /结果|最终|最后|后来|因此|所以|改进|优化|调整|压缩到|压到/.test(text);
    return {
      length: text.length,
      hasTeamOnly: hasTeamOnly,
      hasPersonal: hasPersonal,
      hasMetric: hasMetric,
      hasResult: hasResult,
    };
  }

  // 根据回答生成追问：这是「追问随回答内容改变」的核心。
  function interviewFollowUp(answer) {
    var a = analyzeAnswer(answer);
    if (!a.length || a.length < 6) {
      return {
        tier: "empty",
        followUp: "先别急着给结论。就这道题，用一句话说清：你个人在这份提案里动手做了哪一步？",
        needContribution: true,
        needMetric: false,
        hint: "回答太短，面试官无法判断你的角色。",
      };
    }
    // 只谈团队和数量，没说自己做了什么 → 追个人贡献
    if (a.hasTeamOnly || (!a.hasPersonal && a.hasMetric)) {
      return {
        tier: "team-only",
        followUp:
          "你提到「我们四个人做了个提案」。我想确认的是你个人：三段式框架是谁定的？4 个人收集的案例是谁统的稿？去掉组员，哪一步是你亲手做的？",
        needContribution: true,
        needMetric: false,
        hint: "只讲团队成果，个人贡献被“我们”掩盖了。",
      };
    }
    // 谈了个人动作，但没有结果/指标 → 追结果与效果
    if (a.hasPersonal && !a.hasResult) {
      return {
        tier: "no-result",
        followUp:
          "你说到你负责定框架、统稿。统完之后提案落到什么程度？有没有可核对的东西：正文压到多少字、引用了几条公开数据、建议覆盖几个责任主体？",
        needContribution: false,
        needMetric: true,
        hint: "有个人动作，但缺少结果和指标，说服力不足。",
      };
    }
    // 个人动作 + 结果都有 → 继续压证据边界
    if (a.hasPersonal && a.hasResult) {
      return {
        tier: "good",
        followUp:
          "这版清楚多了。再追一层：这些结果里，有多少是你直接推动的？如果面试官说“这主要是团队功劳”，你怎么用具体动作回应？",
        needContribution: false,
        needMetric: false,
        hint: "已达可用水平，继续训练证据边界与抗压表达。",
      };
    }
    return {
      tier: "generic",
      followUp: "再具体一点：你个人做了什么动作、结果如何？用「我 + 动词 + 结果」说一遍。",
      needContribution: true,
      needMetric: true,
      hint: "回答还比较笼统。",
    };
  }

  // 给一条回答打分（确定性，便于回归测试与并排对比）
  function scoreAnswer(answer) {
    var a = analyzeAnswer(answer);
    var score = 45;
    if (a.length < 12) score -= 15;
    else if (a.length > 220) score -= 3;
    else score += 6;
    if (a.hasPersonal) score += 18;
    if (a.hasTeamOnly) score -= 6;
    if (a.hasMetric) score += 10;
    if (a.hasResult) score += 12;
    if (score < 20) score = 20;
    if (score > 96) score = 96;
    return score;
  }

  // 从面试回答里提炼「补证任务」——把答不清的点变成可执行动作
  function deriveEvidenceTask(answer, followUp) {
    var a = analyzeAnswer(answer);
    var f = followUp || interviewFollowUp(answer);
    if (f.needContribution) {
      return {
        title: "补证：我在提案里的个人贡献",
        detail: "写清你个人负责的环节（定框架 / 找案例 / 核数据 / 统稿中的哪些），每一环配一句可核对的话。",
        category: "interview",
        duration: 20,
      };
    }
    if (f.needMetric) {
      return {
        title: "补证：提案的可验证产出",
        detail: "补充可核对的产出：正文篇幅、引用了几条公开数据、建议覆盖几个责任主体。",
        category: "interview",
        duration: 20,
      };
    }
    return {
      title: "补证：提案的证据边界",
      detail: "准备一句回应「这是小组功劳」的具体动作说明，讲清你不可替代的那部分。",
      category: "interview",
      duration: 15,
    };
  }

  // ── 一键加载演示案例：返回要并入 state 的数据补丁 ──────────────────────
  function buildSeedPatch() {
    return {
      profile: {
        name: CASE.candidate.name,
        school: CASE.candidate.school,
        major: CASE.candidate.major,
        gradYear: CASE.candidate.gradYear,
        targetTrack: "AI 产品运营",
        targetCompany: CASE.job.company,
        cities: CASE.job.city,
        weeklyHours: 12,
        experienceLevel: "1 段政策研究经历",
        strongest: "政策研究、结构化写作、统稿",
        constraints: "大一，课业与竞赛并行。",
      },
      resume: {
        text: CASE.candidate.name + " | " + CASE.candidate.major + " | " + CASE.candidate.gradYear + " 届\n求职方向：AI 产品运营实习生\n\n项目经历\n《关于规范 AI 换脸应用保护公民肖像权的提案》 | 领队 | 2026.09-2026.10\n" + CASE.experience.raw,
        targetJD: CASE.job.jd,
        fileName: "简历_AI产品运营_提案.txt",
      },
      evidence: [
        {
          id: "demo-evidence-1",
          title: "AI 换脸肖像权提案",
          type: "项目经历",
          role: CASE.experience.role,
          period: CASE.experience.period,
          situation: "2026 年模拟政协提案大赛，选题为 AI 换脸滥用侵害公民肖像权。",
          action: CASE.experience.raw,
          result: "",
          metrics: ["正文 1500 字", "团队 4 人"],
          skills: ["政策研究", "结构化写作", "统稿"],
          confidence: 62,
          source: CASE.experience.source,
          updatedAt: new Date().toISOString(),
        },
      ],
      jobTargets: [
        {
          id: "demo-job-1",
          company: CASE.job.company,
          role: CASE.job.role,
          city: CASE.job.city,
          source: CASE.job.source,
          deadline: "",
          priority: "P0",
          status: "active",
          jd: CASE.job.jd,
          notes: "示例岗位，用于展示岗位要求与证据缺口对照。",
        },
      ],
    };
  }

  window.CareerOS = window.CareerOS || {};
  window.CareerOS.demoCoach = {
    CASE: CASE,
    rewriteCandidates: rewriteCandidates,
    factCheck: factCheck,
    INTERVIEW_QUESTION: INTERVIEW_QUESTION,
    analyzeAnswer: analyzeAnswer,
    interviewFollowUp: interviewFollowUp,
    scoreAnswer: scoreAnswer,
    deriveEvidenceTask: deriveEvidenceTask,
    buildSeedPatch: buildSeedPatch,
  };
})();
