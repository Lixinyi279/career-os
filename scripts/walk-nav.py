# -*- coding: utf-8 -*-
"""走查各视图，采集真实DOM按钮/输入/文案，为增强代码提供准确引用。"""
import sys, os, json
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4173"
def main():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        c = b.new_context(viewport={"width":1440,"height":1000})
        page = c.new_page()
        page.goto(BASE, wait_until="networkidle")
        page.wait_for_timeout(1000)
        # 清空状态以便走 onboarding 示例
        page.evaluate("localStorage.removeItem('career-os-v3')")
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(800)
        # 兜底清
        page.evaluate("""
            try {
                var k = Object.keys(localStorage).find(x=>x.startsWith('career')) || Object.keys(localStorage)[0];
                localStorage.clear();
            }catch(e){}
        """)
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(1000)
        # 查看首页是否出现先浏览示例
        body = page.inner_text("body")
        print("=== 冷启动首页包含关键词? 先浏览示例:", "先浏览示例" in body, "| 开始个性化:", "开始个性化" in body, "===")
        # 点击 先浏览示例
        try:
            page.click("text=先浏览示例")
            page.wait_for_timeout(500)
            print("点击 先浏览示例 后 toast:", page.locator(".toast, .toast-message").first.inner_text() if page.locator(".toast").count() else "(无toast)")
        except Exception as e:
            print("点击先浏览示例失败:", e)
        page.wait_for_timeout(500)
        # 顶栏/侧栏导航
        print("\n=== 侧栏导航按钮 ===")
        navs = page.evaluate("""
            Array.from(document.querySelectorAll('nav a, .sidebar a, [data-action], aside a, .nav-item')).map(e=>({t:(e.innerText||'').trim().slice(0,30), act:e.getAttribute('data-action'), href:e.getAttribute('href')}))
        """)
        for n in navs[:40]: print(n)
        b.close()
if __name__ == "__main__":
    main()
