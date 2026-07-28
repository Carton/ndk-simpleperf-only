# ndk-simpleperf-only

[English Version](README_en.md)

这是从 Android NDK r29 中提取的 simpleperf 报告功能的简化版本。本项目专注于 simpleperf 的性能报告和可视化能力，移除了不必要的组件，并添加了两个关键功能以支持与其他 Web 应用程序的集成。

## 项目背景

本项目基于 Android NDK r29 的 simpleperf 工具，但仅保留了与性能报告相关的功能。主要目标是提供一个轻量级的 simpleperf HTML 报告生成器，支持：

1. **归一化数据展示**：将事件计数转换为更易读的格式（千次事件/秒）
2. **URL 参数导航**：支持通过 URL 参数直接导航到指定的进程、线程和函数

这使得其他 Web 应用程序可以轻松集成 simpleperf 的火焰图可视化能力。

## 主要功能

### 1. 归一化支持

启用归一化（通过 URL 参数 `?norm`）可以将事件计数转换为 **千次事件/秒 (kilo events/s)** 格式，从而更容易比较不同持续时间的性能数据。

**归一化持续时间计算：**

持续时间是从记录命令行的 `--duration` 参数解析得出的。这提供了计算千次事件/秒值所需的准确挂钟时间。

**归一化公式：**

```
kiloEventsPerSecond = (eventCount / 1000.0) / duration
result = Math.round(kiloEventsPerSecond).toLocaleString()
```

**显示变化：**

- 启用归一化后，事件类型名称后缀会增加 `' (kilo events/s)'`
- UI 中的所有事件计数（图表、表格、火焰图）均以千次事件/秒显示
- 归一化选项可在样本表（Sample Table）的权重选择器下拉菜单中使用

**示例：**

```
report.html?norm
```

### 2. URL 参数导航 (PID/TID 查询)

支持通过 URL 参数直接导航到特定的进程、线程和函数，便于与其他 Web 应用程序集成。

**支持的参数：**

- `pid`: 进程 ID（可选，可单独使用或与 tid 一起使用）
- `tid`: 线程 ID（可选，可单独使用或与 pid 一起使用）
- `event`: 事件名称（可选，在多事件分析中指定要分析的事件类型）
- `function`: 函数名称（可选，支持部分匹配）
- `library`: 库名称（可选，支持部分匹配，用于过滤函数搜索）

**导航行为：**

1. **仅进程导航**：
   
   - **如果仅指定了 `pid`**（无 `tid` 且无 `function`）：创建一个新的 `ProcessFlameGraphTab`，显示指定进程中的所有线程
   - 线程在每种事件类型中按事件计数（降序）排序
   - 支持通过 `event` 参数过滤事件
   - 火焰图中的函数可点击以进行详细分析

2. **线程查找** (`findThreadByPidTid`)：
   
   - 搜索所有事件类型和进程
   - 如果指定了 `pid`，则按 PID 过滤进程
   - 如果指定了 `tid`，则按 TID 过滤线程
   - 如果指定了 `event`，则使用双向子字符串匹配按名称过滤事件
   - 所有参数都是可选的 - 您可以指定任意组合
   - 返回第一个匹配的线程及其关联的事件信息和进程信息

3. **函数选择**：
   
   - **如果提供了 `function` 参数** (`findFunctionByNameInThread`)：
     - 执行双向子字符串匹配：函数名包含参数 OR 参数包含函数名
     - 如果提供了 `library` 参数，则将函数过滤为匹配库中的函数
     - 搜索线程中的所有库和函数
     - 如果未找到，则回退到显示该线程中最热的函数
   - **如果未提供 `function` 参数** (`findHotFunctionInThread`)：
     - 查找具有最高子树事件计数 (`func.c[2]`) 的函数
     - 子树事件计数包括函数本身及其所有被调用者
     - 这确保显示最显著的性能热点

4. **函数显示**：
   
   - 使用 `FunctionTab.showFunction()` 静态方法显示函数详情
   - 如果不存在，则创建一个新的“Function”选项卡
   - 显示调用图、反向调用图、带注释的源代码和反汇编（如果有）
   - 导航在页面加载期间异步发生（进度 60% 时）

**函数数据结构：**
每个函数对象包含：

- `func.c[0]`: 样本计数（样本数量）
- `func.c[1]`: 自身事件计数（仅此函数中的事件）
- `func.c[2]`: 子树事件计数（此函数中的事件 + 所有被调用者）

**示例：**

```
# 导航到进程 1234，在 ProcessFlameGraphTab 中显示所有线程
report.html?pid=1234

# 导航到进程 1234 并进行事件过滤
report.html?pid=1234&event=instructions

# 导航到进程 1234，线程 5678，显示最热的函数
report.html?pid=1234&tid=5678

# 导航到特定函数（部分名称匹配）
report.html?pid=1234&tid=5678&function=main

# 导航到特定库中的特定函数
report.html?pid=1234&tid=5678&function=processData&library=mylib

# 仅使用 tid 导航（搜索所有进程）
report.html?tid=5678

# 导航到特定事件类型（在多事件分析中很有用）
report.html?pid=1234&tid=5678&event=instructions

# 结合事件和函数导航
report.html?pid=1234&tid=5678&event=cycles&function=processData

# 事件名称部分匹配（匹配 'instructions', 'branch-instructions' 等）
report.html?pid=1234&tid=5678&event=instr

# 库名称部分匹配
report.html?pid=1234&tid=5678&function=render&library=core

# 结合归一化和 URL 导航与特定事件
report.html?norm&pid=1234&tid=5678&event=instructions&function=processData
```

### 3. 交互式可点击元素

**图表统计导航：**

- 表格中的进程和线程行具有显式的“Go”按钮用于导航
- 点击“Go”按钮可导航到相应的详细视图
- 进程视图创建一个新的 `ProcessFlameGraphTab`，显示该进程中的所有线程
- 线程视图创建一个新的 `FunctionTab`，显示该线程中最热的函数

**样本表导航：**

- 样本表中的所有函数行都是可点击的
- 点击可打开带有调用图和源代码的函数详细视图

**火焰图集成：**

- 所有火焰图中的函数均可点击以进行详细分析
- ProcessFlameGraphTab 函数也支持导航到 FunctionTab

### 4. HTML 图表与中国大陆网络兼容性

`report_html.py` 已将图表统计从 Google Charts 迁移到固定版本的 Apache ECharts 5.6.0。

生成的报告仍使用在线 CDN。为避免依赖在中国大陆网络中经常不可访问或不稳定的 Google Charts，生成器
不再加载 Google Charts/Google Visualization，改为加载 cdnjs 资源。

## 许可证

本项目基于 Android 开源项目 (AOSP) 的 simpleperf，采用 Apache License 2.0 许可证。

## 参考资料

- [Simpleperf 官方文档](https://android.googlesource.com/platform/system/extras/+/main/simpleperf/doc/README.md)
- [查看 Profile 指南](simpleperf/doc/view_the_profile.md)
