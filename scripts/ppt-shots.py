# -*- coding: utf-8 -*-
"""为 PPT 采集高清截图（1600x900 视口，deviceScaleFactor=2）。走真实入口，规则模式。
每张图对应 PPT 的一个关键画面，供后续把截图嵌入 PPTX。
"""
import sys, os
from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:4173"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shots", "ppt")
os.makedirs(OUT, exist_ok=True)

def shot(page, name):
    p = os.path.join(OUT, name)
    page.screenshot(path=p)
    print("PPT-SHOT:", name)

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        c = b.new_context(viewport={"width": 1600, "height": 900}, device_scale_factor=2)
        page = c.new_page()
        page.goto(BASE, wait_until="networkidle"); page.wait_for_timeout(700)
        page.evaluate("localStorage.clear()"); page.reload(wait_until="networkidle"); page.wait_for_timeout(900)

        # 工作台（有演示入口条）
        shot(page, "01_workbench.png")

        # 进入 coach 首屏
        page.evaluate("""()=>{const b=document.querySelector("[data-view='coach']");if(b)b.click();}""")
        page.wait_for_timeout(400)
        shot(page, "02_coach_start.png")

        # 步骤1
        page.evaluate("""()=>{const b=document.querySelector("[data-action='coach-load']");if(b)b.click();}""")
        page.wait_for_timeout(600)
        shot(page, "03_step1_requirement.png")

        # 步骤2 候选A（可采纳）
        page.evaluate("""()=>{const b=document.querySelector("[data-action='coach-step'][data-step='2']");if(b)b.click();}""")
        page.wait_for_timeout(400)
        shot(page, "04_step2_candA_ok.png")

        # 步骤2 候选B（指标错配）+ 点开原文
        page.evaluate("""()=>{const b=document.querySelector("[data-cand='cand-metric']");if(b)b.click();}""")
        page.wait_for_timeout(400)
        shot(page, "05_step2_candB_blocked.png")
        # 展开第二个分句（被拦截那句）看原文
        try:
            toggles = page.locator("[data-action='coach-toggle-clause']")
            if toggles.count() > 1:
                toggles.nth(1).click(force=True)
                page.wait_for_timeout(400)
                shot(page, "06_step2_clause_open.png")
        except Exception as e:
            print("clause open:", str(e)[:80])

        # 步骤3 回答A
        page.evaluate("""()=>{const b=document.querySelector("[data-action='coach-step'][data-step='3']");if(b)b.click();}""")
        page.wait_for_timeout(300)
        page.evaluate("""()=>{const b=document.querySelector("[data-fill='30']");if(b)b.click();}"""); page.wait_for_timeout(200)
        page.evaluate("""()=>{const f=document.querySelector("form[data-coach-answer='round1']");if(f)f.querySelector("button[type=submit]").click();}""")
        page.wait_for_timeout(500)
        shot(page, "07_step3_r1_followup.png")

        # 步骤3 回答B
        page.evaluate("""()=>{const b=document.querySelector("[data-fill='own']");if(b)b.click();}"""); page.wait_for_timeout(200)
        page.evaluate("""()=>{const f=document.querySelector("form[data-coach-answer='round2']");if(f)f.querySelector("button[type=submit]").click();}""")
        page.wait_for_timeout(500)
        shot(page, "08_step3_r2_compare.png")

        # 步骤4 补证任务
        page.evaluate("""()=>{const b=document.querySelector("[data-action='coach-to-evidence']");if(b)b.click();}""")
        page.wait_for_timeout(600)
        shot(page, "09_step4_task.png")

        # 确认事实
        page.evaluate("""()=>{const b=document.querySelector("[data-action='coach-confirm-fact']");if(b)b.click();}""")
        page.wait_for_timeout(500)
        shot(page, "10_step4_fact.png")

        # 回练并排
        page.evaluate("""()=>{const f=document.querySelector("form[data-coach-answer='revisit']");if(f){const t=f.querySelector('textarea');t.value='我负责整理 30 份问卷，把问题归为报名、通知、现场指引三类，后来据此调整了通知流程。';f.querySelector('button[type=submit]').click();}}""")
        page.wait_for_timeout(600)
        shot(page, "11_step4_compare.png")

        # 证据库（展示补证后）
        page.evaluate("""()=>{const b=document.querySelector("[data-view='evidence']");if(b)b.click();}""")
        page.wait_for_timeout(600)
        shot(page, "12_evidence.png")

        b.close()

if __name__ == "__main__":
    main()
