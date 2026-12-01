"use strict";

// 职途 CareerOS · 求职私教主路径回归测试
//
// 覆盖本轮要求的四类事实锁边界 + 追问随回答变化：
//   1. 原文引用是否存在；
//   2. 数字与指标是否对应（完成一款工具 ≠ 通过率提升 40%）；
//   3. 个人贡献归属（参与 ≠ 独立开发 / 主导全部）；
//   4. 候选稿缺字段的兜底（不抛异常、不默认放行）；
//   5. 面试追问随回答内容改变（团队 vs 个人 vs 有结果）；
//   6. 补证任务由答不清的点派生。
//
// 案例为真实经历：人工智能创新应用大赛参赛作品（求职辅助工具），作者为参赛者。

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadCoach() {
  const window = {};
  window.window = window;
  window.CareerOS = {};
  const context = {
    window,
    console,
    Date,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Map,
    Set,
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "demo-coach.js"), "utf8"), context, {
    filename: "demo-coach.js",
  });
  return window.CareerOS.demoCoach;
}

const ORIGINAL = "参与人工智能创新应用大赛，完成一款求职辅助工具。";

test("候选稿 A（只写原文有的）应通过事实锁", () => {
  const coach = loadCoach();
  const safe = coach.rewriteCandidates().find((c) => c.id === "cand-safe");
  const result = coach.factCheck(safe, ORIGINAL);
  assert.equal(result.ok, true, "有依据的候选稿不应被拦截");
  assert.equal(result.flags.length, 0);
});

test("候选稿 B（参赛 → 通过率提升 40%）应被指标错配拦截", () => {
  const coach = loadCoach();
  const bad = coach.rewriteCandidates().find((c) => c.id === "cand-metric");
  const result = coach.factCheck(bad, ORIGINAL);
  assert.equal(result.ok, false);
  const types = result.flags.map((f) => f.type);
  assert.ok(types.includes("metric-mismatch"), "应识别数字与指标错配");
  // 追问应指向真实数据，而不是直接放行
  assert.ok(result.flags.some((f) => /数据|口径|指标/.test(f.question)));
});

test("候选稿 C（参与 → 独立开发、主导全部）应被个人贡献夸大拦截", () => {
  const coach = loadCoach();
  const bad = coach.rewriteCandidates().find((c) => c.id === "cand-own");
  const result = coach.factCheck(bad, ORIGINAL);
  assert.equal(result.ok, false);
  const types = result.flags.map((f) => f.type);
  assert.ok(types.includes("ownership-inflate"), "应识别个人贡献被放大");
});

test("缺字段的候选稿不抛异常且不默认放行", () => {
  const coach = loadCoach();
  assert.equal(coach.factCheck(null, ORIGINAL).ok, false);
  assert.equal(coach.factCheck({}, ORIGINAL).ok, false);
  const noClauses = coach.factCheck({ text: "主导全部实现" }, ORIGINAL);
  assert.equal(noClauses.ok, false);
  assert.equal(noClauses.flags[0].type, "missing-field");
});

test("引用原文找不到的分句被拦截", () => {
  const coach = loadCoach();
  const fabricated = {
    text: "独立完成全国 500 所高校的求职调研",
    clauses: [{ text: "独立完成全国 500 所高校的求职调研", cite: "", ok: false }],
  };
  const result = coach.factCheck(fabricated, ORIGINAL);
  assert.equal(result.ok, false);
  assert.equal(result.flags[0].type, "no-citation");
});

test("追问随回答变化：只谈团队 → 追个人贡献", () => {
  const coach = loadCoach();
  const f = coach.interviewFollowUp("我们做了一个求职工具参加比赛");
  assert.equal(f.needContribution, true);
  assert.equal(f.tier, "team-only");
  assert.match(f.followUp, /个人|你/);
});

test("追问随回答变化：谈个人动作但无结果 → 追结果与指标", () => {
  const coach = loadCoach();
  const f = coach.interviewFollowUp("我负责定义事实锁的校验边界");
  assert.equal(f.needContribution, false);
  assert.equal(f.needMetric, true);
  assert.equal(f.tier, "no-result");
});

test("追问随回答变化：个人动作 + 结果 → 继续压证据边界", () => {
  const coach = loadCoach();
  const f = coach.interviewFollowUp(
    "我负责定义事实锁的校验边界与追问分支，用规则引擎实现可复现校验，最后配套 48 条测试"
  );
  assert.equal(f.tier, "good");
  assert.equal(f.needContribution, false);
  assert.equal(f.needMetric, false);
});

test("两份不同回答会产生不同追问（可复现差异）", () => {
  const coach = loadCoach();
  const a1 = coach.interviewFollowUp("我们做了一个求职工具参加比赛");
  const a2 = coach.interviewFollowUp("我负责定义校验边界");
  assert.notEqual(a1.followUp, a2.followUp, "两份回答的追问必须不同");
  assert.notEqual(a1.tier, a2.tier);
});

test("打分随个人贡献与结果提升", () => {
  const coach = loadCoach();
  const low = coach.scoreAnswer("我们做了一个求职工具参加比赛");
  const high = coach.scoreAnswer(
    "我负责定义事实锁的校验边界与追问分支，用规则引擎实现可复现校验，最后配套 48 条测试"
  );
  assert.ok(high > low, "补充个人贡献与结果后分数应更高");
});

test("补证任务由答不清的点派生", () => {
  const coach = loadCoach();
  const f1 = coach.interviewFollowUp("我们做了一个求职工具参加比赛");
  const t1 = coach.deriveEvidenceTask("我们做了一个求职工具参加比赛", f1);
  assert.match(t1.title, /个人贡献/);
  const f2 = coach.interviewFollowUp("我负责定义校验边界");
  const t2 = coach.deriveEvidenceTask("我负责定义校验边界", f2);
  assert.match(t2.title, /结果|指标|产出/);
});

test("一键案例种子包含岗位描述、原始经历与证据来源", () => {
  const coach = loadCoach();
  const patch = coach.buildSeedPatch();
  assert.ok(patch.jobTargets[0].jd.includes("机制"), "岗位描述应含机制拆解要求");
  assert.ok(patch.resume.text.includes("创新应用大赛"), "简历应含原始经历");
  assert.ok(patch.evidence[0].source.includes("真实经历"), "证据应标注为真实经历");
  assert.ok(patch.evidence[0].metrics.includes("48 条自动化测试"));
});
