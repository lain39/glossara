[English](README.md) | [简体中文](README.zh-CN.md)

<div align="center">
  <img width="72px" src="https://github.com/user-attachments/assets/649d842e-16dd-4fb3-aa0c-842db274b872"/>
  <h1>Glossara</h1>
  <p><strong>Glossara 是一个让你轻松使用自己的 OpenAI 兼容 API 翻译网页选中文本和 PDF 片段的浏览器扩展。</strong></p>
</div>

<p align="center">
  <a href="https://developer.mozilla.org/en-US/docs/Web/JavaScript"><img src="https://img.shields.io/badge/Language-JavaScript-F7DF1E.svg?logo=javascript&logoColor=black" alt="JavaScript" /></a>
  <a href="https://developer.chrome.com/docs/extensions"><img src="https://img.shields.io/badge/Chrome-Extension-4285F4.svg?logo=googlechrome&logoColor=white" alt="Chrome Extension" /></a>
  <a href="https://github.com/lain39/glossara/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-Apache%202.0-green.svg" alt="License" /></a>
</p>

<p align="center">
  <img width="720px" src="https://github.com/user-attachments/assets/ebfb19f6-81f1-4cfd-ae46-ec63ba5ba131" alt="预览" />
</p>

---

## 为什么选择 Glossara？

Glossara 坚持“少即是多”的设计理念，专注于提供无打扰的阅读体验，尤其适合长篇 PDF 文献的阅读：

- **沉浸式侧边栏**：所有的翻译和交互都在专属的侧边栏中进行。不遮挡页面原本的内容，保持排版干净，让你始终专注于阅读本身。
- **原生级 UI 体验**：界面设计极简，最大程度与 Chrome 浏览器的原生 UI 融为一体。没有突兀的视觉元素，用起来就像浏览器自带的功能一样自然。
- **克制且纯粹的工作流**：没有繁杂的右键菜单或多余的设置项。点击扩展图标即可唤出或收起侧边栏。对于深度阅读而言，这种最简单的“点开即用”就是最高效的交互。

## 功能

- 在网页中划选文本，翻译选中的部分。
- 在 Glossara 内置 PDF 阅读器中打开 PDF，支持文本选择、OCR 截图、搜索、导航、缩放和 PDF 编辑工具。
- 利用快捷键在 PDF 中流畅的操作。
- 选择 OCR 区域，遮盖不需要识别的部分，并把识别出的原文送到侧边栏。

## 安装

1. 从 GitHub 下载项目源码。
2. 解压下载的文件。
3. 在 Chrome 或其他 Chromium 浏览器中打开 `chrome://extensions/`。
4. 开启开发者模式。
5. 点击加载已解压的扩展程序。
6. 选择解压后的 `glossara` 文件夹。

## 基本使用

1. 在扩展选项页中配置 API URL、API Key、模型、目标语言和提示词。
2. 打开网页或 PDF。
3. 点击 Glossara 扩展图标。
4. 划选文本、使用 OCR，或手动编辑原文。
5. 翻译。

再次点击扩展图标会关闭当前标签页中的 Glossara。PDF 模式下关闭 Glossara 会返回原始 PDF 文件。

## API 设置

Glossara 支持以下流式请求格式：

- Responses API：`/v1/responses`
- Chat Completions：`/v1/chat/completions`

翻译和 OCR 可以使用不同的 API 设置，也可以让 OCR 复用翻译 API 设置。

## PDF 编辑

PDF 阅读器包含文字框、高亮、画笔、评论、橡皮擦、撤销/重做和另存为下载。

保存后的 PDF 会作为编辑后的副本下载。Chrome 是否弹出保存位置选择窗口，可能受浏览器权限和下载设置影响。

## PDF 快捷键

PDF 快捷键只在 Glossara 的 PDF 阅读器中启用。普通网页中不会启用这些快捷键，因为单字母快捷键可能和网页快捷键、Web 应用编辑器、输入框冲突。对于普通网页，浏览器通常也已经提供了页面级翻译工具。

默认快捷键：

| 按键 | 操作 |
| --- | --- |
| `A` | 按住时追加；松开 `A` 后回到替换模式。 |
| `S` | 开始 OCR 选区；选择过程中再次按下会运行 OCR。 |
| `Z` | 重选 OCR mask / 选区。 |
| `X` | 锁定或解锁原文缓冲区。 |
| `C` | 清空原文缓冲区。 |
| `V` | 翻译。 |

上述 PDF 快捷键可以在扩展选项页中关闭或修改。

另外，PDF 阅读器还支持以下固定快捷键：

| 快捷键 | 操作 |
| --- | --- |
| `Ctrl` / `Cmd` + `F` | 打开 PDF 搜索。 |
| `Enter` | 搜索下一个结果。 |
| `Shift` + `Enter` | 搜索上一个结果。 |
| `Esc` | 关闭搜索；在编辑模式下无选中对象时回到选择模式。 |
| `Ctrl` / `Cmd` + `S` | 保存 PDF。 |
| `Ctrl` / `Cmd` + `Z` | 撤销 PDF 编辑。 |
| `Ctrl` / `Cmd` + `Y` | 重做 PDF 编辑。 |
| `Ctrl` / `Cmd` + `Shift` + `Z` | 重做 PDF 编辑。 |

撤销、重做和保存快捷键不会在输入框、字号框、评论框或文本编辑框中触发。

## 隐私

所有 API 请求都会从你的浏览器直接发送到你配置的 API URL。Glossara 不会通过任何第三方中转服务器转发请求。API Key 只保存在本地浏览器扩展存储中。

Glossara 请求访问所有网址，是为了在普通网页中读取划选文本，并在内置 PDF 阅读器中打开 PDF。该权限只用于浏览器本地交互，不会改变上面所说的“请求直接发往你配置的 API URL”的流程。

## 致谢

- Glossara 的 PDF 阅读器基于 [PDF.js](https://mozilla.github.io/pdf.js/)。
- Glossara 在 [Codex](https://openai.com/codex/) 的协助下开发。

## 许可证

Apache License 2.0。详见 [LICENSE](LICENSE)。
