# -*- coding: utf-8 -*-
import sys, os, re, json
from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:4173"
SHOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shots")
def shot(page, name):
    page.screenshot(path=os.path.join(SHOT, name)); print("SHOT:", name)
def main():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        c = b.new_context(viewport={"width":1440,"height":1000})
        page = c.new_page()
        page.goto(BASE, wait_until="networkidle"); page.wait_for_timeout(800)
        page.evaluate("localStorage.clear()")
        page.reload(wait_until="networkidle"); page.wait_for_timeout(800)
        # 直接走 onboarding-demo action（绕过弹窗可见性）
        page.evaluate("""()=>{ window.CareerOS && document.dispatchEvent(new CustomEvent('demo-reset')); }""")
        page.wait_for_timeout(300)
        # 尝试点击先浏览示例；若不可见用 JS 触发
        try:
            page.locator("#modal-root [data-action='onboarding-demo']").first.click(force=True); page.wait_for_timeout(300); print("打开示例模式(按钮)")
        except Exception:
            page.evaluate("document.querySelector('[data-action=close-overlays]') && document.querySelector('[data-action=close-overlays]').click()")
            page.wait_for_timeout(200)
        # 强开 agent：直接设 ui.agentOpen 不可行（闭包），改用点击可用的
        # 先刷新到工作台
        shot(page,"home.png")
        # 点击 ask agent（可能因侧栏/抽屉遮挡），先关 modal
        page.evaluate("document.querySelector('#modal-root').innerHTML=''")
        page.wait_for_timeout(200)
        try:
            page.locator("[data-action='open-agent']").first.click(force=True, timeout=5000); page.wait_for_timeout(500); print("open-agent ok")
        except Exception as e:
            print("open-agent fail:", str(e)[:120])
        page.wait_for_timeout(300)
        # 发送消息
        try:
            page.locator("#agent-input").fill("帮我改写简历里校园二手交易平台这段经历，只基于已有事实")
            page.locator("#agent-form button[type='submit']").click()
            page.wait_for_timeout(4000)
            print("---- agent text ----")
            print(page.inner_text("#agent-messages")[-2000:])
            shot(page,"A_rewrite.png")
        except Exception as e:
            print("send fail:", str(e)[:200])
        b.close()
main()
