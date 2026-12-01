# -*- coding: utf-8 -*-
"""职途 CareerOS 演示驱动：用真实浏览器逐步走主路径并截图。
模式：规则降级（无模型 Key），所有交互用真实入口。
"""
import sys, os, time, json, re
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4173"
SHOT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shots")
os.makedirs(SHOT_DIR, exist_ok=True)

def shot(page, name):
    path = os.path.join(SHOT_DIR, name)
    page.screenshot(path=path, full_page=False)
    print("SHOT:", name)
    return path

def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        page.goto(BASE, wait_until="networkidle")
        page.wait_for_timeout(1200)
        shot(page, "01_home.png")
        # 打印可见文字片段帮助定位
        body = page.inner_text("body")
        print("=== 首页文本前 800 ===")
        print(body[:800])
        browser.close()

if __name__ == "__main__":
    main()
