# -*- coding: utf-8 -*-
"""完整主路径冒烟测试：加载案例 → 步骤1 → 步骤2(切换候选稿/点开原文/存待补) → 步骤3(两份回答) → 步骤4(补证/确认事实/回练)"""
import sys, os, json, re
from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:4173"
SHOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shots")
os.makedirs(SHOT, exist_ok=True)
def shot(page, name):
    page.screenshot(path=os.path.join(SHOT, name)); print("  SHOT:", name)
def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        c = b.new_context(viewport={"width":1440,"height":1040})
        page = c.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
        page.on("pageerror", lambda e: errors.append("PAGEERROR: "+str(e)))
        page.goto(BASE, wait_until="networkidle"); page.wait_for_timeout(700)
        page.evaluate("localStorage.clear()"); page.reload(wait_until="networkidle"); page.wait_for_timeout(1000)

        # 进入 coach 视图
        page.evaluate("""()=>{ const b=document.querySelector("[data-view='coach']"); if(b) b.click(); }""")
        page.wait_for_timeout(500)
        body = page.inner_text("#main-content")
        print("=== coach 首屏含 '加载演示案例':", "加载演示案例" in body, "| 含 '从一份岗位描述':", "从一份岗位描述" in body)
        shot(page, "c1_coach_start.png")

        # 加载案例
        page.evaluate("""()=>{ const b=document.querySelector("[data-action='coach-load']"); if(b) b.click(); }""")
        page.wait_for_timeout(700)
        body = page.inner_text("#main-content")
        print("=== 加载后含 岗位描述:", "岗位职责" in body, "| 含 30 份问卷:", "30 份有效问卷" in body, "| 含 信息缺口:", "信息缺口" in body)
        shot(page, "c2_step1.png")

        # 步骤2
        page.evaluate("""()=>{ const b=document.querySelector("[data-action='coach-step'][data-step='2']"); if(b) b.click(); }""")
        page.wait_for_timeout(500)
        body = page.inner_text("#main-content")
        print("=== 步骤2含 点开看原文:", "点开看原文" in body, "| 含 事实锁:", "事实锁" in body)
        shot(page, "c3_step2_safe.png")

        # 切换候选稿B（指标错配）
        page.evaluate("""()=>{ const b=document.querySelector("[data-cand='cand-metric']"); if(b) b.click(); }""")
        page.wait_for_timeout(400)
        body = page.inner_text("#main-content")
        print("=== 候选B含 依据不足:", "依据不足" in body, "| 含 待补问题:", "待补问题" in body)
        shot(page, "c4_step2_metric.png")

        # 点开第一个分句看原文
        cl = page.locator("[data-action='coach-toggle-clause']").first
        if cl.count(): cl.click(); page.wait_for_timeout(400)
        body = page.inner_text("#main-content")
        print("=== 点开原文含 原文:", "原文" in body)
        shot(page, "c5_step2_clause_open.png")

        # 存待补清单
        page.evaluate("""()=>{ const b=document.querySelector("[data-action='coach-to-pending']"); if(b) b.click(); }""")
        page.wait_for_timeout(500)
        print("=== 待补清单已存:", "已存入待补清单" in page.inner_text("#main-content"))

        # 步骤3
        page.evaluate("""()=>{ const b=document.querySelector("[data-action='coach-step'][data-step='3']"); if(b) b.click(); }""")
        page.wait_for_timeout(400)
        # 填回答A
        page.evaluate("""()=>{ const b=document.querySelector("[data-fill='30']"); if(b) b.click(); }""")
        page.wait_for_timeout(200)
        # 提交 round1
        page.evaluate("""()=>{ const f=document.querySelector("form[data-coach-answer='round1']"); if(f){ const btn=f.querySelector("button[type=submit]"); btn.click(); } }""")
        page.wait_for_timeout(500)
        body = page.inner_text("#main-content")
        print("=== 回答A后含 追问:", "追问" in body)
        shot(page, "c6_step3_r1.png")

        # 填回答B 并提交
        page.evaluate("""()=>{ const b=document.querySelector("[data-fill='own']"); if(b) b.click(); }""")
        page.wait_for_timeout(200)
        page.evaluate("""()=>{ const f=document.querySelector("form[data-coach-answer='round2']"); if(f){ f.querySelector("button[type=submit]").click(); } }""")
        page.wait_for_timeout(500)
        body = page.inner_text("#main-content")
        print("=== 回答B后含 两份回答不同追问:", "两份回答触发了不同的追问" in body)
        shot(page, "c7_step3_r2.png")

        # 存补证任务 → 跳步骤4
        page.evaluate("""()=>{ const b=document.querySelector("[data-action='coach-to-evidence']"); if(b) b.click(); }""")
        page.wait_for_timeout(600)
        body = page.inner_text("#main-content")
        print("=== 步骤4含 补证任务:", "已存为补证任务" in body, "| 含 补充确认过的事实:", "补充确认过的事实" in body)
        shot(page, "c8_step4_task.png")

        # 确认事实
        page.evaluate("""()=>{ const b=document.querySelector("[data-action='coach-confirm-fact']"); if(b) b.click(); }""")
        page.wait_for_timeout(500)
        body = page.inner_text("#main-content")
        print("=== 确认后含 回到同一道题重练:", "回到同一道题重练" in body)
        shot(page, "c9_step4_fact.png")

        # 回练第二次回答
        page.evaluate("""()=>{ const f=document.querySelector("form[data-coach-answer='revisit']"); if(f){ const t=f.querySelector('textarea'); t.value='我负责整理 30 份问卷，把问题归为报名、通知、现场指引三类，后来据此调整了通知流程。'; f.querySelector('button[type=submit]').click(); } }""")
        page.wait_for_timeout(600)
        body = page.inner_text("#main-content")
        print("=== 回练后含 并排对比(第一次回答/补充的事实/第二次回答):", ("第一次回答" in body and "补充的事实" in body and "第二次回答" in body))
        shot(page, "c10_step4_compare.png")

        print("\n=== 控制台错误 ===")
        for e in errors[:10]: print("  ", e[:160])
        if not errors: print("  (无)")
        b.close()

if __name__ == "__main__":
    main()
