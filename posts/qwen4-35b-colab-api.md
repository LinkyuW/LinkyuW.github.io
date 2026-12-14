---
title: Deploying Qwen4-35B-A3B GGUF on Google Colab with a Local OpenAI-Compatible API
date: 2026-12-12
tag: LLM Systems
readTime: 6 min read
lang: zh-CN
externalUrl: https://my.feishu.cn/wiki/INkfww8MriwkYukvsPFc7sWEnye?create_from=create_doc_to_wiki&from=wiki
externalLabel: Full Feishu Doc
excerpt: A practical setup for serving AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF on Colab GPUs via llama-server—using mmap lazy loading, 8-bit KV cache compression, and Cloudflare Tunnel / ngrok for local API clients.
---

模型仓库：https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF

## 1. 这套流程是怎么进行的？

```text
你的本地电脑（call_qwen4_api.py / Cherry Studio / Chatbox / Cursor）
   │  发请求：带上公网地址 + API Key，按标准 OpenAI 格式访问
   ▼
公网穿透隧道（Cloudflare 临时/固定隧道 或 ngrok 固定域名）
   │  负责把公网请求安全转交到 Google 机房内部（127.0.0.1:8081）
   ▼
Google Colab GPU 虚拟机里的 llama-server
   ├─ 显卡显存（VRAM）：只装入分片 1 主大脑（11.6 GB）+ 精简对话缓存 + 小补丁
   └─ 本地硬盘（SSD） ：留着分片 2 大词典（11.5 GB）
```

核心是，通过 llama-server 提供 OpenAI 兼容接口，用 Cloudflare Tunnel 进行内网穿透，实现远程访问。

- 附件：qwen4_35b_colab_api.ipynb (11.58KB)

部分解释存一下：

| 启动参数 | 大白话解释 | 不加会怎么样 |
| --- | --- | --- |
| --load-mode mmap / --lazy-mode on / -ot per_layer_token_embd=CPU | 把分片 2 留在本地 SSD 硬盘上 | 系统会试图把 23GB 全部塞进 15GB 显存，瞬间爆显存 (OOM) 闪退 |
| -np 1 | 告诉模型只开 1 个对话通道 | 默认开 4 个并发窗口，把对话记忆缓存 (KV Cache) 白白撑大 4 倍 |
| -fa auto -ctk q8_0 -ctv q8_0 | 自动开 Flash Attention 并把对话记忆缓存压缩成 8-bit | 长对话时更容易显存吃紧或被系统强杀 |
| --lora ...Repair-LoRA.gguf | 挂上官方 4MB 的防止雷霆大思考补丁 | 模型思考更容易兜圈子，输出变长且耗时增加约 17% |
| PORT = 8081 + 端口自动检测 | 绕开 Colab 默认占用的 8080 端口，如果仍被占就自动换空闲端口 | 直接报 couldn’t bind ... port: 8080 退出 |

## 2. 云端部署步骤

### 2.1 先挑一个适合显卡的量化版本

Colab 分配的显卡显存越大，就能挑越清晰的量化版本。请在笔记本第 3 格的 QUANT 下拉框里按显卡型号选择：

| 你的 Colab 显卡 | 显存大小 | 推荐选择的 QUANT | 主模型 / 总大小 | 说明 |
| --- | --- | --- | --- | --- |
| 免费版 T4 | 15 GB | AD-IQ2_XXS | 11.6 GB / 23.1 GB | 最稳妥，刚好塞进免费版 T4 |
| Colab Pro L4 | 24 GB | AD-IQ3_S | 19.6 GB / 31.1 GB | 3-bit 甜点版，效果明显提升 |
| Colab Pro A100 | 40 GB / 80 GB | AD-IQ4_XS 或 AD-Q4_K_M | 22.6 GB / 35.4 GB | 官方实测综合性价比最高 |

### 2.2 按顺序运行 5 个步骤

第 1 步 上传笔记本并打开显卡：打开 Google Colab，点击“文件 -> 上传笔记本”，选中 qwen4_35b_colab_api.ipynb。随后点顶部菜单“代码执行程序 -> 更改运行时类型”，把硬件加速器选成 GPU（T4 / L4 / A100），保存。

第 2 步 运行第 1 格（挂载网盘 + 体检）：点击左侧播放按钮，弹窗授权访问 Google Drive 后，会自动显示当前分配到的显卡型号和本地硬盘剩余空间。

第 3 步 运行第 2 格（准备 llama-server）：首次运行会自动拉取源码并编译（约 2~4 分钟），编译好后自动打包成 llama_bin.tar.gz 存到 Google Drive；以后每次重启 Colab 再跑这一格，2 秒就能直接恢复。

第 4 步 运行第 3 格（1 分钟下载模型）：在表单里选好 QUANT（免费 T4 选 AD-IQ2_XXS），保持 SAVE_MODEL_TO_DRIVE 为不勾选状态，点击运行。大约 1 分钟左右就会把分片 1、分片 2 和 Repair LoRA 全部下载到本地 SSD。

第 5 步 运行第 4-5 格（启动服务并开公网地址）：等 15~60 秒模型加载完毕后，屏幕上会打印出一个显眼的方框，里面写着你的专属 Base URL、API Key 和 Model 名称。该 API 为 OpenAI 兼容。

```text
============================================================
API 服务已上线！本地电脑可使用以下配置调用（OpenAI 兼容格式）：
  Base URL :   https://xxxx-xxxx.trycloudflare.com/v1
  API Key  : sk-qwen4-colab-secret
  Model    : qwen4-35b-a3b-uncensored
============================================================
[提示] 保持此单元格运行即可持续提供服务。
```

注意：第 4 格启动成功后会一直保持转圈运行状态，请不要手动点停止，否则公网服务就会关掉。

### ps: 常见报错的修复

| 报错现象 / 提示 | 人话原因（到底哪出毛病了） | 怎么一秒修好 |
| --- | --- | --- |
| couldn’t bind HTTP server socket, port: 8080 | Colab 自己的后台界面已经占着 8080 端口了，撞车了 | 把第 4 格的 PORT 改成 8081（新版已默认 8081，被占还会自动换空闲端口） |
| llama-server 意外退出 / CUDA OOM / exit code: -9 | 显存或系统内存撑爆了，被系统强制杀掉 | 1) 确认用了最新版第 4 格（带 -ot per_layer_token_embd=CPU 与 -np 1）；2) 把 CTX_SIZE 从 8192 降到 4096；3) 把 N_CPU_MOE 设为 8，分担几层专家权重到 CPU |
| failed to load GGUF split, the second file is missing | 少了分片 2（00002-of-00002.gguf），可能之前中途点停过下载 | 重新运行第 3 格补全下载即可（已下好的分片 1 会自动跳过） |
| 往 Google Drive 备份时卡住，速度只有几十 KB/s | Drive 挂载盘对大文件随机写入和 rsync 极其不友好，或网盘满了 | 保持第 3 格 SAVE_MODEL_TO_DRIVE = False，每次直接 1 分钟从 HF 高速直下即可 |
| pip 提示 datasets 冲突，或提示 HF_HUB_ENABLE_HF_TRANSFER 警告 | 只是依赖版本和旧环境变量的友情提醒，不影响模型下载 | 完全忽略即可，新版笔记本已清理掉这条旧变量和无用的 pip 升级 |
| 本地调用返回 401 Unauthorized | 本地填的 API Key 跟 Colab 第 4 格设的不一致 | 核对两边 API_KEY 是否完全一致（注意别多空格），请求头为 Bearer <KEY> |
| 本地突然报错 502 Bad Gateway 或连接超时 | Colab 长时间没动静被回收、第 4 格被停止，或隧道进程断了 | 回到 Colab 看一下第 4 格还在不在转圈；如果断了，重新运行一下即可恢复 |

### 如果 Colab 不好使，该怎么办？以下是几个替代方案：

1. Kaggle 免费 GPU，一周 30 小时
2. 注册 AMD 开发者计划，获得至少 100 小时的免费算力
3. ModelScope 免费算力
