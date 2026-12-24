# CI 性能核验

普通 smoke 本地命令仍执行完整测试集。CI 将 Vitest 实际发现的文件按历史耗时分为两路；同一提交中的分片共享 `scripts/ci-test-timings.json`，新增文件按保守估重自动进入分片，已删除文件不会进入。快照只是权重，不是测试白名单。两路都必须成功，原有 `smoke` 检查名和开发包发布门槛仍保留。

## 基线和验收

2026-12-24 的 [CI 运行](https://github.com/PallasBot/Pallas-Bot-WebUI/actions/runs/51477188356) 全量 smoke 1494 个用例、290 个文件，Vitest 耗时约 122 秒。按该运行的文件级耗时加每文件 500ms 启动估重分配，两路历史总工作量约各 161.6 秒（多 worker 累计，**不是** CI 墙钟时间）。冷缓存、热缓存和实际 runner 时间都需要在 GitHub Actions 上测量；本地结果不能替代它们。

- 比较同一提交或相近改动的分片最长耗时、整个流程的最终检查耗时以及开发包生成耗时；聚合 job 和 runner 调度也算在内。
- 比较 Chromium cache restore + install 的总时间与原 install 的时间，不只看 cache hit；没有净收益则移除缓存步骤。
- 每个计时预算先作为 warning 与 Step Summary，不因 runner 抖动阻断提交；实际测试、构建、OpenAPI 和依赖安全检查仍是硬门槛。
- Chromium 仅按实际 runner OS/架构、Playwright 版本和 lockfile 完整键恢复；每次仍运行 Playwright 安装和系统依赖检查，并真实启动浏览器执行布局/动效测试。PR 只恢复，可信 dev/main push 验收后才写缓存。
- 浏览器测试继续消费 `bundle` 已验证的 dist 产物；不能为提速换成另一份未经同一构建门槛验证的产物。发布版变更版本元数据，仍在既有 release 流程中单独构建。

## 更新历史快照

定期从一次完整、成功的运行刷新，而非让每个分片实时写共享权重：

```bash
npm ci
npm run test:smoke -- --reporter=json --outputFile=/tmp/vitest-report.json
node scripts/update-ci-test-timings.mjs /tmp/vitest-report.json
```

也可传入同一 checkout 上两路成功的 JSON 报告；更新工具会核对文件全集、拒绝重复和不完整报告。可设置 `CI_TEST_TIMING_SOURCE` 为对应运行链接。检查快照差异后再提交。无论是否更新历史快照，CI 都不会跳过新文件。

本地分别复现分片：

```bash
npm run test:smoke -- --shard=1/2
npm run test:smoke -- --shard=2/2
node --test scripts/dev-release-notes.test.mjs scripts/ci-test-shards.test.mjs
```
