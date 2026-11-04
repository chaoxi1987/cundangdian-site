> 这是给「接手写代码的人」看的 git 约定。看不懂就跳过，不影响站点运行。

## 入库 / 不入库

| 目录 | 入库？ | 说明 |
|---|---|---|
| `sites.json` / `config.json` / `data/` | ✅ | 内容本身，必须入库，这是整个站的数据 |
| `src/` | ✅ | 模板、样式、脚本、字体 |
| `tools/` | ✅ | 构建器 |
| `posts/` `pages/` | ✅ | 文章与固定页 |
| `_verify/` | ✅（除 `shots/`） | 自检脚本，改完要跑 |
| `docs/` | ✅ | 文档与预览图 |
| `dist/` | ❌ | 每次构建重新生成，2MB，入库会让 diff 爆炸 |
| `dist-*.zip` | ❌ | 交付包，一次性产物 |
| `backup/` | ❌ | 后台每次保存的快照，体积大 |

## 提交前必做

```powershell
node _verify\build.cjs   # 期望：错误 0 警告 3 文件 144
node _verify\check.cjs   # 期望：0 失败
```

两个都绿了再 commit。

## 分支约定（一个人用可以不管）

- `main`：随时可发布的版本，**和线上 dist 一致**；
- 改动大（比如再动类目结构）时开 `feature/xxx`，验收通过再合回。

## 回滚

```powershell
git log --oneline            # 找目标提交
git checkout <hash> -- sites.json   # 只回滚数据文件
```

或者整个回到某个版本：`git revert <hash>`（保留历史）或 `git reset --hard <hash>`（丢弃之后的提交，慎用）。
