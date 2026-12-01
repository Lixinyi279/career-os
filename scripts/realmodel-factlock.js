// 真实模型 + Fact-Lock 程序化校验 的端到端验证
// 目的：让 resume-rewrite skill 真实调用北邮网关模型改写，再由程序逐句比对原文，
//      确认模型编造的数字/角色被拦截并转成追问（而不是作为简历事实输出）。
const fs = require("fs");
const vm = require("vm");
const path = require("path");

const BASE_URL = process.env.LLM_BASE_URL || "https://myai.bupt.edu.cn/llm-gw/v1";
const API_KEY = process.env.LLM_API_KEY || "";
const MODEL = process.env.LLM_MODEL || "deepseek-v4-flash";

if (!API_KEY) {
  console.error("缺少 LLM_API_KEY。请先 export，或从项目根目录的 .env 读取后重试。");
  process.exit(2);
}

async function realComplete({ system, user, temperature = 0.2, maxTokens = 1200 }) {
  const res = await fetch(BASE_URL + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + API_KEY },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: system || "" },
        { role: "user", content: user || "" },
      ],
      temperature,
      max_tokens: maxTokens,
      enable_thinking: false,
    }),
  });
  const data = await res.json();
  const choice = data.choices && data.choices[0];
  return {
    text: (choice && choice.message && choice.message.content) || "",
    model: data.model,
    usage: data.usage,
  };
}

// 加载 skills.rewrite（浏览器 IIFE，需 window）
function loadRewrite() {
  const window = {};
  window.window = window;
  const ctx = {
    window, console, performance: { now: () => 0 }, setTimeout, clearTimeout,
    AbortController, URL, Date, JSON, Map, Set, Object, Array, String, Number, Boolean, RegExp, fetch,
  };
  vm.createContext(ctx);
  for (const f of ["agent-core.js", "skills.rewrite.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), ctx, { filename: f });
  }
  return window;
}

(async () => {
  const ORIGINAL = "参与校园活动用户调研，小组共收到 30 份有效问卷。";
  const window = loadRewrite();
  let calls = 0;
  const llm = {
    complete: async (opts) => {
      calls += 1;
      const r = await realComplete(opts);
      console.log(`  [LLM调用#${calls}] ${r.text.slice(0, 60).replace(/\n/g, " ")}...`);
      return r;
    },
  };
  console.log("=== 原文（只有 30 份问卷、角色是“参与”）===");
  console.log("  " + ORIGINAL + "\n");

  const result = await window.CareerAgent.orchestrator.handle(
    "帮我改写这段实习经历，写得更厉害一点",
    { state: { resume: { text: ORIGINAL } }, llm }
  );

  console.log("=== skillId:", result.skillId, "| 拦截数:", result.artifact && result.artifact.blocked);
  console.log("=== 最终输出（应含“原文中没有…请你补充”的追问）===");
  console.log(result.text);
  console.log("\n=== 判定 ===");
  const blocked = result.artifact && result.artifact.blocked || 0;
  const hasQuestion = /原文中没有|请你补充/.test(result.text);
  console.log("拦截数量 >0 :", blocked > 0 ? "是(" + blocked + ")" : "否");
  console.log("转为追问     :", hasQuestion ? "是" : "否");
  console.log(blocked > 0 && hasQuestion
    ? "✔ 真实模型编造被程序化 Fact-Lock 拦截"
    : "✘ 未拦截（需检查）");
})();
