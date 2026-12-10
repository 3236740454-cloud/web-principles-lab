<#
.SYNOPSIS
  C8 监管层 · 结构审计。只读，不改任何产品文件。

.DESCRIPTION
  这不是"再跑一遍 tsc"。tsc 只会告诉你类型对不对，不会告诉你：
    - 谁越界写了别人的目录
    - 哪个 agent 声称完工但文件其实是空的
    - 哪个 lab 缺 model.ts / 组件 / 测试三件套之一
    - 哪一章节缺了必需的教学结构（analogy / myth / sources / whyNot）

  审计结果写 qa/reports/audit-<时间戳>.md，同时打到 stdout。
  退出码：0 = 无 violation，1 = 有 violation（可供 CI 用）。

.PARAMETER Root
  项目根，默认取脚本所在目录往上两级。
#>
[CmdletBinding()]
param(
    [string]$Root
)

$ErrorActionPreference = 'Stop'

if (-not $Root) {
    $Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
}
Set-Location $Root

$violations = [System.Collections.Generic.List[object]]::new()
$notes = [System.Collections.Generic.List[string]]::new()

function Add-Violation {
    param([string]$Kind, [string]$Subject, [string]$Detail)
    $violations.Add([pscustomobject]@{ Kind = $Kind; Subject = $Subject; Detail = $Detail })
}

# ---- 1. 越权写入审计 ----------------------------------------------------
# 这些路径只归主 agent。任何 commit 前的改动出现在这里都是越权。
$forbidden = @(
    'contracts/',
    'src/core/',
    'src/styles/',
    'src/app/',
    'src/content/registry.ts',
    'src/labs/registry.ts',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'vite.config.ts',
    'index.html'
)

$changed = @()
try {
    $changed = @(git status --porcelain 2>$null | ForEach-Object {
        $line = $_.Trim()
        if ($line.Length -gt 3) {
            $path = $line.Substring(3).Trim()
            if ($path -like '* -> *') { $path = ($path -split ' -> ')[-1] }
            $path = $path.Trim('"')
            $path -replace '\\', '/'
        }
    } | Where-Object { $_ })
} catch {
    $notes.Add('git 不可用，跳过越权审计（这不是违规，只是少了一道检查）')
}

if ($changed.Count -gt 0) {
    foreach ($path in $changed) {
        foreach ($f in $forbidden) {
            if ($path -eq $f -or $path.StartsWith($f)) {
                $who = if ($path -like 'src/styles/lab-*') { 'lab 作者（允许新建，需主 agent 接线）' } else { '仅主 agent' }
                Add-Violation -Kind 'out-of-scope-write' -Subject $path -Detail "该路径属于「$who」"
                break
            }
        }
    }
} else {
    $notes.Add('工作区干净，无未提交改动')
}

# ---- 2. 章节文件结构审计 -----------------------------------------------
$chapterDirs = Get-ChildItem -Path 'src/content' -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -in @('web', 'tcp', 'db', 'quiz') }

foreach ($dir in $chapterDirs) {
    $files = Get-ChildItem -Path $dir.FullName -Filter '*.ts' -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -notlike '*.test.ts' }
    foreach ($file in $files) {
        $text = Get-Content -Raw -LiteralPath $file.FullName
        $rel = $file.FullName.Substring($Root.Length + 1) -replace '\\', '/'

        if ($dir.Name -eq 'quiz') {
            # 题库审计：每道题必须有 whyNot 且不能为空对象
            $qCount = ([regex]::Matches($text, "id:\s*'q-")).Count
            $whyNotCount = ([regex]::Matches($text, 'whyNot:')).Count
            if ($qCount -eq 0) {
                Add-Violation -Kind 'empty-artifact' -Subject $rel -Detail '没有任何题目（找不到 id: ''q-）'
            }
            if ($qCount -gt 0 -and $whyNotCount -lt $qCount) {
                Add-Violation -Kind 'weak-explain' -Subject $rel -Detail "题 $qCount 道，whyNot 只有 $whyNotCount 处——有题没写错误选项解释"
            }
            continue
        }

        # 章节审计：必需的教学结构
        $contentLen = ($text -replace '\s', '').Length
        if ($contentLen -lt 2000) {
            Add-Violation -Kind 'empty-artifact' -Subject $rel -Detail "文件仅 $contentLen 个非空白字符，像没写完"
        }
        foreach ($need in @('kind: ''analogy''', 'kind: ''myth''', 'keyPoints', 'sources', 'breaksAt')) {
            if ($text -notmatch [regex]::Escape($need)) {
                Add-Violation -Kind 'missing-structure' -Subject $rel -Detail "缺 $need"
            }
        }
        if ($text -notmatch "export const \w+Chapter:\s*ContentChapter") {
            Add-Violation -Kind 'contract-mismatch' -Subject $rel -Detail '没有导出 ContentChapter 类型的常量'
        }
    }
}

# ---- 3. lab 三件套审计 --------------------------------------------------
$labRoot = 'src/labs'
if (Test-Path $labRoot) {
    $labDirs = Get-ChildItem -Path $labRoot -Directory -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -ne '_shared' }
    foreach ($dir in $labDirs) {
        $names = @(Get-ChildItem -Path $dir.FullName -File -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name)
        $hasModel = $names -contains 'model.ts'
        $hasTest = $names -contains 'model.test.ts'
        $hasComponent = @($names | Where-Object { $_ -like '*Lab.tsx' }).Count -gt 0
        $rel = ($dir.FullName.Substring($Root.Length + 1) -replace '\\', '/')

        if (-not $hasModel) { Add-Violation -Kind 'missing-structure' -Subject $rel -Detail '缺 model.ts（帧逻辑必须可测）' }
        if (-not $hasTest) { Add-Violation -Kind 'missing-structure' -Subject $rel -Detail '缺 model.test.ts（没测试的动画等于没做）' }
        if (-not $hasComponent) { Add-Violation -Kind 'missing-structure' -Subject $rel -Detail '缺 *Lab.tsx 组件' }
        if ($hasModel) {
            $modelText = Get-Content -Raw -LiteralPath (Join-Path $dir.FullName 'model.ts')
            if ($modelText -match 'requestAnimationFrame|setInterval') {
                Add-Violation -Kind 'contract-edit' -Subject "$rel/model.ts" -Detail 'C2 硬禁：用了 requestAnimationFrame / setInterval 推进帧'
            }
        }
    }
}

# ---- 输出 ---------------------------------------------------------------
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$reportDir = Join-Path $Root 'qa/reports'
if (-not (Test-Path $reportDir)) { New-Item -ItemType Directory -Path $reportDir -Force | Out-Null }
$reportPath = Join-Path $reportDir "audit-$stamp.md"

$lines = [System.Collections.Generic.List[string]]::new()
$lines.Add('# 结构审计报告')
$lines.Add('')
$lines.Add("- 时间：$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')")
$lines.Add("- 根目录：``$Root``")
$lines.Add("- 改动文件数：$($changed.Count)")
$lines.Add("- violation：$($violations.Count)")
$lines.Add('')

if ($violations.Count -eq 0) {
    $lines.Add('## 结论')
    $lines.Add('')
    $lines.Add('**无 violation。** 没有越权写入，章节与 lab 结构齐全。')
} else {
    $lines.Add('## Violation 明细')
    $lines.Add('')
    $lines.Add('| 类型 | 对象 | 说明 |')
    $lines.Add('|---|---|---|')
    foreach ($v in $violations) {
        $lines.Add("| $($v.Kind) | ``$($v.Subject)`` | $($v.Detail) |")
    }
}

if ($notes.Count -gt 0) {
    $lines.Add('')
    $lines.Add('## 备注')
    $lines.Add('')
    foreach ($n in $notes) { $lines.Add("- $n") }
}

$lines.Add('')
$lines.Add('---')
$lines.Add('本报告只做结构判断，不替代 `npx tsc --noEmit` / `npx vitest run` / 浏览器实际截图。')

$lines | Set-Content -LiteralPath $reportPath -Encoding utf8
$lines | ForEach-Object { Write-Output $_ }
Write-Output ''
Write-Output "报告已写入：$reportPath"

if ($violations.Count -gt 0) { exit 1 } else { exit 0 }
