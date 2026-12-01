# -*- coding: utf-8 -*-
"""最终验收：干净浏览器 → 严格按视频脚本节奏走一遍 → 断言关键状态 → 截图。
同时用于生成视频脚本中引用的真实画面。
"""
import sys, os, json
from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:4173"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shots", "final")
os.makedirs(OUT, exist_ok=True)

CHECKS = []
def check(name, cond):
    CHECKS.append((name, bool(cond)))
    print(("  ✔ " if cond else "  �’✘ ") + name)

def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name)); print("    shot:", name)

def main():
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        c = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
        page = c.new_page()
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.on("console", lambda m: errs.append("CONSOLE " + m.text) if m.type == "error" else None)

        # 干净浏览器
        page.goto(BASE, wait_until="networkidle"); page.wait_for_timeout(600)
        page.evaluate("localStorage.clear()"); page.reload(wait_until="networkidle"); page.wait_for_timeout(900)
        check("冷启动进入首页", "工作台" in page.inner_text("body"))
        shot(page, "00_cold_home.png")

        # 打开示例（onboarding-demo）
        # 先关掉可能的弹窗
        page.evaluate("document.querySelector('#modal-root').innerHTML=''")
        # 首页演示入口条
        has_banner = page.locator("[data-action='coach-load']").count()
        check("首页存在演示入口条", has_banner > 0)

        # 进入演示主路径
        page.evaluate("document.querySelector(\"[data-view='coach']\").click()"); page.wait_for_timeout(400)
        check("进入演示主路径视图", "加载演示案例" in page.inner_text("#main-content"))
        shot(page, "01_coach_landing.png")

        # 加载案例
        page.evaluate("document.querySelector(\"[data-action='coach-load']\").click()"); page.wait_for_timeout(600)
        body = page.inner_text("#main-content")
        check("加载后出现岗位描述", "岗位职责" in body)
        check("加载后出现原始经历（参赛项目）", "创新应用大赛" in body and "求职辅助工具" in body)
        check("加载后出现信息缺口", "信息缺口" in body)
        shot(page, "02_step1.png")

        # 步骤2：点开原文
        page.evaluate("document.querySelector(\"[data-action='coach-step'][data-step='2']\").click()"); page.wait_for_timeout(350)
        page.evaluate("document.querySelector(\"[data-cand='cand-safe']\").click()"); page.wait_for_timeout(250)
        # 展开第一句
        page.evaluate("document.querySelectorAll(\"[data-action='coach-toggle-clause']\")[0].click()"); page.wait_for_timeout(300)
        body = page.inner_text("#main-content")
        check("候选A可点开原文", "原文" in body and "点开看原文" in body)
        shot(page, "03_step2_ok_open.png")

        # 切到候选B（指标错配），应拦截
        page.evaluate("document.querySelector(\"[data-cand='cand-metric']\").click()"); page.wait_for_timeout(300)
        body = page.inner_text("#main-content")
        check("候选B被事实锁拦截(依据不足)", "依据不足" in body)
        check("无依据转成待补问题", "待补问题" in body)
        shot(page, "04_step2_blocked.png")

        # 存进待补清单
        page.evaluate("document.querySelector(\"[data-action='coach-to-pending']\").click()"); page.wait_for_timeout(400)
        check("待补问题已存入清单/计划", "已存入待补清单" in page.inner_text("#main-content"))

        # 步骤3：面试追问
        page.evaluate("document.querySelector(\"[data-action='coach-step'][data-step='3']\").click()"); page.wait_for_timeout(300)
        page.evaluate("document.querySelector(\"[data-fill='30']\").click()"); page.wait_for_timeout(150)
        page.evaluate("document.querySelector(\"form[data-coach-answer='round1'] button[type=submit]\").click()"); page.wait_for_timeout(450)
        body = page.inner_text("#main-content")
        check("回答A触发追问(个人贡献)", "追问" in body)
        shot(page, "05_step3_r1.png")

        # 回答B
        page.evaluate("document.querySelector(\"[data-fill='own']\").click()"); page.wait_for_timeout(150)
        page.evaluate("document.querySelector(\"form[data-coach-answer='round2'] button[type=submit]\").click()"); page.wait_for_timeout(450)
        body = page.inner_text("#main-content")
        check("两份回答产生不同追问", "两份回答触发了不同的追问" in body)
        shot(page, "06_step3_r2.png")

        # 存补证任务
        page.evaluate("document.querySelector(\"[data-action='coach-to-evidence']\").click()"); page.wait_for_timeout(500)
        body = page.inner_text("#main-content")
        check("答不清的点存成补证任务", "已存为补证任务" in body)
        shot(page, "07_step4_task.png")

        # 确认事实
        page.evaluate("document.querySelector(\"[data-action='coach-confirm-fact']\").click()"); page.wait_for_timeout(400)
        check("可回到同一道题重练", "回到同一道题重练" in page.inner_text("#main-content"))
        # 第二次回答
        page.evaluate("""()=>{const f=document.querySelector("form[data-coach-answer='revisit']");const t=f.querySelector('textarea');t.value='我负责定义事实锁的校验边界与追问分支，用规则引擎实现可复现校验，最后配套 48 条测试。';t.dispatchEvent(new Event('input',{bubbles:true}));f.querySelector('button[type=submit]').click();}""")
        page.wait_for_timeout(500)
        body = page.inner_text("#main-content")
        check("并排显示第一次/补充事实/第二次", ("第一次回答" in body and "补充的事实" in body and "第二次回答" in body))
        check("第二次回答有得分", "得分" in body)
        shot(page, "08_step4_compare.png")

        # 计划页能看到补证任务
        page.evaluate("document.querySelector(\"[data-view='plan']\").click()"); page.wait_for_timeout(500)
        plan = page.inner_text("#main-content")
        check("行动计划里出现补证任务", ("补证" in plan))
        shot(page, "09_plan.png")

        # 复位
        page.evaluate("document.querySelector(\"[data-view='coach']\").click()"); page.wait_for_timeout(300)
        page.evaluate("document.querySelector(\"[data-action='coach-reset']\").click()"); page.wait_for_timeout(300)
        check("复位后回到开始卡", "从一份岗位描述" in page.inner_text("#main-content"))
        shot(page, "10_reset.png")

        print("\n=== 控制台/页面错误 ===")
        for e in errs[:8]: print("  ", e[:160])
        if not errs: print("  (无)")
        b.close()

    passed = sum(1 for _, ok in CHECKS if ok)
    print(f"\n==== 断言 {passed}/{len(CHECKS)} 通过 ====")
    for n, ok in CHECKS:
        if not ok: print("  FAIL:", n)
    sys.exit(0 if passed == len(CHECKS) and not errs else 1)

if __name__ == "__main__":
    main()
