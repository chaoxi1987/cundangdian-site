#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""周更候选链接健康检查：只剔除明确失效项，不因网络抖动丢历史好价。"""

import urllib.error
import urllib.request

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
TIMEOUT = 12
DEAD_STATUS = (404, 410)


def check_url_health(url, timeout=TIMEOUT):
    """返回 (healthy, reason)。404/410 确定失效；403、超时和 5xx 均保守保留。"""
    if not url or not str(url).lower().startswith(("http://", "https://")):
        return False, "缺少有效链接"
    for method in ("HEAD", "GET"):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA,
                "Accept": "text/html,application/xhtml+xml,*/*",
                "Accept-Language": "zh-CN,zh;q=0.9",
            }, method=method)
            with urllib.request.urlopen(req, timeout=timeout) as response:
                status = getattr(response, "status", 200) or 200
                if 200 <= status < 400:
                    return True, "HTTP %s" % status
                return True, "HTTP %s（非明确失效，保留）" % status
        except urllib.error.HTTPError as e:
            if e.code in DEAD_STATUS:
                return False, "HTTP %s" % e.code
            if method == "HEAD" and e.code in (400, 405, 501):
                continue
            # 401/403 多为反爬或登录限制，429 为限流，不能据此判定链接失效。
            return True, "HTTP %s（无法确认失效，保留）" % e.code
        except Exception as e:
            if method == "HEAD":
                continue
            return True, "%s（网络结果不确定，保留）" % type(e).__name__
    return True, "检查未完成（保留）"


def select_healthy_week_rows(rows, limit=8, checker=check_url_health, log=None):
    """按候选原顺序递补；同名去重，明确失效跳过，不确定项保留并告警。"""
    week, seen = [], set()
    for row in rows or []:
        if len(week) >= limit:
            break
        name = row.get("name") or ""
        if not name or name in seen:
            continue
        seen.add(name)
        healthy, reason = checker(row.get("url") or "")
        if not healthy:
            if log:
                log("  · 周更链接失效，跳过：%s（%s）" % (name, reason))
            continue
        if reason and ("保留" in reason or "不确定" in reason) and log:
            log("  · 周更链接检查提醒：%s（%s）" % (name, reason))
        week.append({"name": name,
                     "price": "%s %s" % (row.get("price", ""), row.get("off", "")),
                     "url": row.get("url", "")})
    return week
