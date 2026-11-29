# -*- coding: utf-8 -*-
"""IndexNow 采集推送回归测试：不联网、不碰服务器。"""
from __future__ import annotations

import contextlib
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest import mock


HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("deploy_under_test", HERE / "_deploy.py")
deploy = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(deploy)


class FakeIndexNow(types.ModuleType):
    def __init__(self):
        super().__init__("indexnow_push")
        self.result = 3
        self.error = None
        self.calls = []
        self.before_push = None

    def domain(self):
        return "https://www.cundangdian.com"

    def push(self, urls, base, dry):
        if self.before_push:
            self.before_push()
        self.calls.append((list(urls), base, dry))
        if self.error:
            raise self.error
        return self.result

    def log_line(self, text):
        self.last_log = text


class DealIndexNowTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.state = self.root / "state-deal-ids.json"
        self.data = self.root / "deals.json"
        self.log = self.root / "deploy.log"
        self.data.write_text(json.dumps({
            "sections": {
                "Steam": [
                    {"name": "旧条目", "url": "old"},
                    {"name": "新条目", "url": "new"},
                ]
            }
        }, ensure_ascii=False), encoding="utf-8")
        self.write_state({"old"})
        self.fake = FakeIndexNow()
        self.old_module = sys.modules.get("indexnow_push")
        sys.modules["indexnow_push"] = self.fake
        self.patches = [
            mock.patch.object(deploy, "DEAL_DATA", str(self.data)),
            mock.patch.object(deploy, "STATE_DEAL", str(self.state)),
            mock.patch.object(deploy, "STATE_DIR", str(self.root)),
            mock.patch.object(deploy, "LOG", str(self.log)),
            mock.patch.object(deploy, "say", lambda msg="": None),
        ]
        for patcher in self.patches:
            patcher.start()

    def tearDown(self):
        for patcher in reversed(self.patches):
            patcher.stop()
        if self.old_module is None:
            sys.modules.pop("indexnow_push", None)
        else:
            sys.modules["indexnow_push"] = self.old_module
        self.tmp.cleanup()

    def write_state(self, keys, pending=False):
        self.state.write_text(json.dumps({
            "updated": "2026-11-24 17:25:59",
            "keys": sorted(keys),
            "pending": pending,
        }, ensure_ascii=False), encoding="utf-8")

    def state_keys(self):
        return set(json.loads(self.state.read_text(encoding="utf-8"))["keys"])

    def state_pending(self):
        return json.loads(self.state.read_text(encoding="utf-8")).get("pending") is True

    def test_success_advances_baseline(self):
        deploy.push_deal_indexnow(False)
        self.assertEqual(self.state_keys(), {"old", "new"})
        self.assertFalse(self.state_pending())
        self.assertEqual(len(self.fake.calls), 1)

    def test_zero_success_keeps_baseline_and_retries_next_round(self):
        self.fake.result = 0
        deploy.push_deal_indexnow(False)
        self.assertEqual(self.state_keys(), {"old"})
        self.assertTrue(self.state_pending())
        self.fake.result = 3
        deploy.push_deal_indexnow(False)
        self.assertEqual(self.state_keys(), {"old", "new"})
        self.assertFalse(self.state_pending())
        self.assertEqual(len(self.fake.calls), 2)

    def test_partial_success_keeps_baseline(self):
        self.fake.result = 2
        deploy.push_deal_indexnow(False)
        self.assertEqual(self.state_keys(), {"old"})
        self.assertTrue(self.state_pending())

    def test_exception_keeps_baseline(self):
        self.fake.error = RuntimeError("模拟断网")
        deploy.push_deal_indexnow(False)
        self.assertEqual(self.state_keys(), {"old"})
        self.assertTrue(self.state_pending())

    def test_no_new_items_does_not_push(self):
        self.write_state({"old", "new"})
        deploy.push_deal_indexnow(False)
        self.assertEqual(self.fake.calls, [])
        self.assertEqual(self.state_keys(), {"old", "new"})

    def test_dry_run_does_not_push_or_change_baseline(self):
        deploy.push_deal_indexnow(True)
        self.assertEqual(self.fake.calls, [])
        self.assertEqual(self.state_keys(), {"old"})

    def test_first_run_only_records_baseline(self):
        self.state.unlink()
        deploy.push_deal_indexnow(False)
        self.assertEqual(self.fake.calls, [])
        self.assertEqual(self.state_keys(), {"old", "new"})

    def test_no_upload_folder_still_retries_pending_push(self):
        self.write_state({"old"}, pending=True)
        self.fake.result = 0
        with mock.patch.object(deploy, "newest_deal_folder", return_value=None):
            rc, _msg = deploy.do_deal(False)
        self.assertEqual(rc, 0)
        self.assertEqual(len(self.fake.calls), 1)
        self.assertEqual(self.state_keys(), {"old"})

    def test_no_upload_folder_without_pending_does_not_push(self):
        with mock.patch.object(deploy, "newest_deal_folder", return_value=None):
            rc, _msg = deploy.do_deal(False)
        self.assertEqual(rc, 0)
        self.assertEqual(self.fake.calls, [])
        self.assertEqual(self.state_keys(), {"old"})

    def test_no_changed_files_still_retries_pending_push(self):
        self.fake.result = 0
        with mock.patch.object(deploy, "newest_deal_folder", return_value=str(self.root)), \
             mock.patch.object(deploy, "parse_deal", return_value=([], [])), \
             mock.patch.object(deploy, "gate_deal", return_value=(True, "ok")):
            rc, _msg = deploy.do_deal(False)
        self.assertEqual(rc, 0)
        self.assertEqual(len(self.fake.calls), 1)
        self.assertEqual(self.state_keys(), {"old"})
    def test_two_round_deploy_push_and_dedup(self):
        """完整走通：部署校验成功后才推送，下一轮无新增不重复推。"""
        folder = self.root / "待上传-20261124-test"
        dist = self.root / "dist"
        rel = "data/deals.json"
        content = self.data.read_bytes()
        for parent in (folder, dist):
            (parent / "data").mkdir(parents=True)
            (parent / "data" / "deals.json").write_bytes(content)
        events = []

        def verified(*_args):
            events.append("verify")
            return True, []

        self.fake.before_push = lambda: events.append("push")
        with contextlib.ExitStack() as stack:
            stack.enter_context(mock.patch.object(deploy, "ROOT", str(self.root)))
            stack.enter_context(mock.patch.object(deploy, "newest_deal_folder", return_value=str(folder)))
            stack.enter_context(mock.patch.object(deploy, "parse_deal", return_value=([rel], [])))
            stack.enter_context(mock.patch.object(deploy, "gate_deal", return_value=(True, "ok")))
            stack.enter_context(mock.patch.object(
                deploy, "remote_backup", side_effect=lambda *_args: (events.append("backup") or "/fake.tar", None)))
            stack.enter_context(mock.patch.object(
                deploy, "upload_stream", side_effect=lambda *_args: events.append("upload")))
            stack.enter_context(mock.patch.object(deploy, "remote_verify", side_effect=verified))
            stack.enter_context(mock.patch.object(deploy, "stamp", return_value="20261124-test"))
            ssh = stack.enter_context(mock.patch.object(deploy, "ssh", side_effect=AssertionError("禁止真实 SSH")))
            rc, msg = deploy.do_deal(False)
            self.assertEqual(rc, 0)
            self.assertIn("主站部署成功", msg)
            self.assertEqual(events, ["backup", "upload", "verify", "push"])
            ssh.assert_not_called()

            self.assertEqual(self.state_keys(), {"old", "new"})
            self.assertFalse(self.state_pending())
            self.assertEqual(self.fake.calls, [([
                "https://www.cundangdian.com/week/",
                "https://www.cundangdian.com/week/pc/",
                "https://www.cundangdian.com/c/deals/",
            ], "https://www.cundangdian.com", False)])

            # 第二轮没有待上传目录，也不再有新增：不应再推一次。
            stack.enter_context(mock.patch.object(deploy, "newest_deal_folder", return_value=None))
            rc2, _msg2 = deploy.do_deal(False)
            self.assertEqual(rc2, 0)
            self.assertEqual(len(self.fake.calls), 1)
            self.assertEqual(self.state_keys(), {"old", "new"})


if __name__ == "__main__":
    unittest.main(verbosity=2)
