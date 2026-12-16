#!/usr/bin/env python3
"""自动从中国体彩网拉取超级大乐透最新开奖并更新本地仓库数据文件。"""

from __future__ import annotations

import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ARCHIVE_PATH = ROOT / "大乐透官方全部历史.json"
RECENT_JS_PATH = ROOT / "历史期数.js"

API_URL = "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; tool-daletou-updater/1.0)",
    "Accept": "application/json, text/plain, */*",
    "Referer": "https://www.lottery.gov.cn/",
}


def is_valid_draw(draw: dict) -> bool:
    if not isinstance(draw, dict):
        return False
    issue = str(draw.get("issue", ""))
    date = str(draw.get("date", ""))
    front = draw.get("front")
    back = draw.get("back")
    if not re.fullmatch(r"\d{5}", issue) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        return False
    if (
        not isinstance(front, list)
        or len(front) != 5
        or len(set(front)) != 5
        or not all(isinstance(n, int) and 1 <= n <= 35 for n in front)
    ):
        return False
    if (
        not isinstance(back, list)
        or len(back) != 2
        or len(set(back)) != 2
        or not all(isinstance(n, int) and 1 <= n <= 12 for n in back)
    ):
        return False
    return True


def fetch_page(page_no: int) -> list[dict]:
    query = urllib.parse.urlencode(
        {
            "gameNo": "85",
            "provinceId": "0",
            "pageSize": "100",
            "isVerify": "1",
            "pageNo": str(page_no),
        }
    )
    req = urllib.request.Request(f"{API_URL}?{query}", headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        if resp.status != 200:
            raise RuntimeError(f"HTTP {resp.status}")
        payload = json.loads(resp.read().decode("utf-8"))
    if not payload.get("success"):
        raise RuntimeError("官网接口返回 success=false")
    rows = payload.get("value", {}).get("list")
    if not isinstance(rows, list) or not rows:
        raise RuntimeError("官网开奖列表为空")
    return rows


def main() -> int:
    archive = json.loads(ARCHIVE_PATH.read_text(encoding="utf-8"))
    if not isinstance(archive, list) or not archive or not all(is_valid_draw(d) for d in archive):
        raise RuntimeError("现有历史文件格式异常")

    by_issue = {str(d["issue"]): d for d in archive}
    boundary = max(int(k) for k in by_issue)

    incoming: list[dict] = []
    linked = False
    previous = float("inf")

    for page in range(1, 51):
        rows = fetch_page(page)
        for row in rows:
            issue = str(row.get("lotteryDrawNum", "")).strip()
            date = str(row.get("lotteryDrawTime", "")).strip()
            raw_nums = str(row.get("lotteryDrawResult", "")).strip().split()
            if len(raw_nums) != 7 or not all(x.isdigit() for x in raw_nums):
                raise RuntimeError(f"期号 {issue} 开奖结果格式异常")
            nums = [int(x) for x in raw_nums]
            draw = {
                "issue": issue,
                "date": date,
                "front": sorted(nums[:5]),
                "back": sorted(nums[5:]),
            }
            if not is_valid_draw(draw) or int(issue) >= previous:
                raise RuntimeError(f"期号 {issue} 校验失败")
            previous = int(issue)
            if previous <= boundary:
                linked = True
                break
            incoming.append(draw)
        if linked:
            break

    if not linked:
        raise RuntimeError("未能与已有历史期数衔接，已中止写入")

    added = 0
    for draw in incoming:
        if draw["issue"] not in by_issue:
            by_issue[draw["issue"]] = draw
            added += 1

    if added == 0:
        print(f"已是最新，无需更新（当前最新第 {boundary} 期，共 {len(by_issue)} 期）")
        return 0

    all_asc = sorted(by_issue.values(), key=lambda d: int(d["issue"]))
    recent_desc = list(reversed(all_asc[-100:]))

    ARCHIVE_PATH.write_text(
        json.dumps(all_asc, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    RECENT_JS_PATH.write_text(
        "// 中国体彩网历史开奖；网页初始最近100期。\n"
        "const DEFAULT_DRAWS = "
        + json.dumps(recent_desc, ensure_ascii=False, indent=2)
        + ";\n",
        encoding="utf-8",
    )

    latest = all_asc[-1]["issue"]
    print(f"更新完成：新增 {added} 期，最新第 {latest} 期，累计 {len(all_asc)} 期")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"更新失败：{exc}", file=sys.stderr)
        sys.exit(1)
