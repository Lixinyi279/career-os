# -*- coding: utf-8 -*-
"""检查布局溢出：元素是否超出视口宽度、文字是否被裁切。"""
import sys, os
from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:4173"
def check(page, label):
    data = page.evaluate("""()=>{
      const doc = document.documentElement;
      const overflowX = doc.scrollWidth > doc.clientWidth + 2;
      const hScroll = [];
      document.querySelectorAll('#main-content *').forEach(el=>{
        if (el.scrollWidth > el.clientWidth + 4 && el.clientWidth>0) {
          const st = getComputedStyle(el);
          if (st.overflowX !== 'auto' && st.overflowX !== 'scroll' && st.overflowX !== 'hidden') {
            hScroll.push((el.className||el.tagName)+' sw='+el.scrollWidth+' cw='+el.clientWidth);
          }
        }
      });
      return {overflowX, doc: doc.scrollWidth+'/'+doc.clientWidth, hScroll:hScroll.slice(0,6)};
    }""")
    print(f"[{label}] 横向溢出={data['overflowX']} 文档宽={data['doc']} 内部溢出={data['hScroll']}")
def main():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        for vw in (1440, 1280, 1024):
            c = b.new_context(viewport={"width":vw,"height":1000})
            page = c.new_page()
            page.goto(BASE, wait_until="networkidle"); page.wait_for_timeout(600)
            page.evaluate("localStorage.clear()"); page.reload(wait_until="networkidle"); page.wait_for_timeout(700)
            page.evaluate("""()=>{ const b=document.querySelector("[data-view='coach']"); if(b) b.click(); }"""); page.wait_for_timeout(300)
            page.evaluate("""()=>{ const b=document.querySelector("[data-action='coach-load']"); if(b) b.click(); }"""); page.wait_for_timeout(500)
            check(page, f"{vw} 步骤1")
            page.evaluate("""()=>{ const b=document.querySelector("[data-action='coach-step'][data-step='2']"); if(b) b.click(); }"""); page.wait_for_timeout(300)
            check(page, f"{vw} 步骤2")
            page.evaluate("""()=>{ const b=document.querySelector("[data-cand='cand-metric']"); if(b) b.click(); }"""); page.wait_for_timeout(300)
            page.evaluate("""()=>{ const b=document.querySelector("[data-action='coach-step'][data-step='4']"); if(b) b.click(); }"""); page.wait_for_timeout(300)
            check(page, f"{vw} 步骤4")
            c.close()
        b.close()
main()
