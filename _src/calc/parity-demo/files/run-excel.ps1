# BEST parity demo: run every test scenario in real Microsoft Excel.
# For each scenario: write its inputs into a copy of the PE workbook, let Excel recalculate,
# read back every formula cell and save them in ..\results\<id>.js for the web page.
# The original workbook is never touched (the copy lives in ..\results).

$ErrorActionPreference = 'Stop'
$files = $PSScriptRoot
$demo = Split-Path -Parent $files
$res = Join-Path $demo 'results'
New-Item -ItemType Directory -Force $res | Out-Null
Get-ChildItem $res -File -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue

$inv = [Globalization.CultureInfo]::InvariantCulture
$utf8 = New-Object Text.UTF8Encoding($false)
$runId = (Get-Date).ToString('yyyyMMdd-HHmmss')
$log = Join-Path $res 'log.txt'

function JsStr([string]$s) {
  if ($null -eq $s) { return 'null' }
  $s = $s.Replace('\', '\\').Replace('"', '\"').Replace("`n", '\n').Replace("`r", '\r').Replace("`t", '\t')
  $s = [regex]::Replace($s, '[\x00-\x1f]', { param($m) '\u{0:x4}' -f [int][char]$m.Value })
  return '"' + $s + '"'
}

function Save-Progress($done, $total, $status, $current, $message) {
  $t = 'parityProgress({"run":' + (JsStr $runId) + ',"done":' + $done + ',"total":' + $total +
       ',"status":' + (JsStr $status) + ',"current":' + (JsStr $current) + ',"message":' + (JsStr $message) + '});'
  [IO.File]::WriteAllText((Join-Path $res 'progress.js'), $t, $utf8)
}

function Unescape([string]$v) {
  return [regex]::Replace($v, '\\(.)', { param($m)
    switch ($m.Groups[1].Value) { 't' { "`t" } 'n' { "`n" } 'r' { "`r" } default { $m.Groups[1].Value } } })
}

function ColNum([string]$letters) {
  $n = 0; foreach ($ch in $letters.ToCharArray()) { $n = $n * 26 + ([int][char]$ch - 64) }; return $n
}

$ERRS = @{ -2146826288 = '#NULL!'; -2146826281 = '#DIV/0!'; -2146826273 = '#VALUE!'; -2146826265 = '#REF!';
           -2146826259 = '#NAME?'; -2146826252 = '#NUM!'; -2146826246 = '#N/A'; -2146826245 = '#GETTING_DATA' }

$xl = $null
try {
  Save-Progress 0 0 'starting' '' 'Opening Excel...'

  # ---- scenarios and the cells each one writes
  $list = Get-Content (Join-Path $files 'scenario-list-pe.tsv') -Encoding UTF8 | Select-Object -Skip 1 |
          ForEach-Object { $p = $_ -split "`t"; [pscustomobject]@{ Id = $p[0]; Title = $p[1] } }
  $writes = @{}
  foreach ($line in (Get-Content (Join-Path $files 'writes-pe.tsv') -Encoding UTF8 | Select-Object -Skip 1)) {
    if ($line -eq '') { continue }
    $p = $line -split "`t", 5
    if (-not $writes.ContainsKey($p[0])) { $writes[$p[0]] = New-Object Collections.ArrayList }
    [void]$writes[$p[0]].Add(@($p[1], $p[2], $p[3], (Unescape $p[4])))
  }

  # ---- formula cells to read back, grouped by sheet
  $outs = [ordered]@{}
  foreach ($key in (Get-Content (Join-Path $files 'outputs-pe.tsv') -Encoding UTF8)) {
    if ($key -eq '') { continue }
    $i = $key.LastIndexOf('!'); $sh = $key.Substring(0, $i); $addr = $key.Substring($i + 1)
    $m = [regex]::Match($addr, '^([A-Z]+)(\d+)$')
    if (-not $outs.Contains($sh)) { $outs[$sh] = New-Object Collections.ArrayList }
    [void]$outs[$sh].Add(@($key, [int]$m.Groups[2].Value, (ColNum $m.Groups[1].Value)))
  }
  $bounds = @{}
  foreach ($sh in $outs.Keys) {
    $bounds[$sh] = @((($outs[$sh] | ForEach-Object { $_[1] } | Measure-Object -Maximum).Maximum),
                     (($outs[$sh] | ForEach-Object { $_[2] } | Measure-Object -Maximum).Maximum))
  }

  # ---- open a copy of the workbook in a new, visible Excel
  $work = Join-Path $res 'BEST_PE_demo_run.xlsx'
  Copy-Item (Join-Path $files 'BEST_PE_PCF_Calculator_V3_Template.xlsx') $work -Force
  (Get-Item $work).IsReadOnly = $false
  $xl = New-Object -ComObject Excel.Application
  $xl.Visible = $true
  $xl.DisplayAlerts = $false
  $wb = $xl.Workbooks.Open($work)
  # The workbook's display formulas use English number formats, e.g. TEXT(pcf,"0.00").
  # On a French (or other) Excel, use "." and "," for this run only; restored at the end.
  $sep = @($xl.UseSystemSeparators, $xl.DecimalSeparator, $xl.ThousandsSeparator)
  $xl.UseSystemSeparators = $false; $xl.DecimalSeparator = '.'; $xl.ThousandsSeparator = ','
  $xl.Calculation = -4135            # manual: Excel recalculates once per scenario, after all inputs are written
  $sheets = @{}
  foreach ($ws in $wb.Worksheets) { $sheets[$ws.Name] = $ws }
  $sheets['9 Results'].Activate()
  $xl.ActiveWindow.ScrollRow = 1
  $xl.ActiveWindow.ScrollColumn = 1

  $state = @{}
  $total = $list.Count
  $n = 0
  foreach ($s in $list) {
    $n++
    Save-Progress ($n - 1) $total 'running' $s.Id ("Excel is calculating " + $s.Id + ': ' + $s.Title)
    $xl.StatusBar = "BEST parity demo - scenario $n of ${total}: $($s.Id) $($s.Title)"
    $t0 = Get-Date

    foreach ($w in $writes[$s.Id]) {
      $key = $w[0] + '!' + $w[1]; $sig = $w[2] + '|' + $w[3]
      if ($state[$key] -eq $sig) { continue }
      $rng = $sheets[$w[0]].Range($w[1])
      try {
        switch ($w[2]) {
          'x' { if ($rng.MergeCells) { [void]$rng.MergeArea.ClearContents() } else { [void]$rng.ClearContents() } }
          'n' { $rng.Value2 = [double]::Parse($w[3], $inv) }
          'b' { $rng.Value2 = ($w[3] -eq '1') }
          'f' { $rng.Formula = $w[3] }
          's' {
            $v = [string]$w[3]
            # text that Excel would read as a number or a formula is written as text
            if ($v -match '^[=+\-@]' -or $v -match '^\s*[-+]?[0-9.,\s]+([eE][-+]?[0-9]+)?%?\s*$') { $v = "'" + $v }
            $rng.Value2 = [string]$v
          }
        }
      } catch { Add-Content $log ("$($s.Id) $key [$($w[2])] : " + $_.Exception.Message + ' @ ' + $_.InvocationInfo.Line.Trim()) }
      $state[$key] = $sig
    }

    $xl.CalculateFull()
    $ms = [int]((Get-Date) - $t0).TotalMilliseconds

    # ---- read every formula cell back, one block per sheet
    $sb = New-Object Text.StringBuilder
    [void]$sb.Append('parityExcel(' + (JsStr $s.Id) + ',' + $ms + ',{')
    $first = $true
    foreach ($sh in $outs.Keys) {
      $cells = $outs[$sh]
      $maxR = $bounds[$sh][0]; $maxC = $bounds[$sh][1]
      $ws = $sheets[$sh]
      $arr = $ws.Range($ws.Cells(1, 1), $ws.Cells($maxR, $maxC)).Value2
      foreach ($c in $cells) {
        $v = $arr[$c[1], $c[2]]
        if ($null -eq $v) { $js = 'null' }
        elseif ($v -is [double]) { $js = $v.ToString('R', $inv) }
        elseif ($v -is [bool]) { $js = $(if ($v) { 'true' } else { 'false' }) }
        elseif ($v -is [int]) { $js = JsStr $(if ($ERRS.ContainsKey($v)) { $ERRS[$v] } else { '#ERR' + $v }) }
        else { $js = JsStr ([string]$v) }
        if (-not $first) { [void]$sb.Append(',') }
        [void]$sb.Append((JsStr $c[0]) + ':' + $js)
        $first = $false
      }
    }
    [void]$sb.Append('});')
    [IO.File]::WriteAllText((Join-Path $res ($s.Id + '.js')), $sb.ToString(), $utf8)
    Save-Progress $n $total 'running' $s.Id ("Excel finished " + $s.Id)
  }

  Save-Progress $total $total 'done' '' 'Excel has calculated every scenario.'
  $xl.StatusBar = 'BEST parity demo - finished. This workbook is a copy; the original was not changed.'
  $xl.Calculation = -4105            # back to automatic
}
catch {
  Add-Content $log ("FATAL: " + $_.Exception.Message)
  Save-Progress 0 0 'error' '' ("The Excel run stopped: " + $_.Exception.Message)
  Write-Host $_.Exception.Message -ForegroundColor Red
  Read-Host 'Press Enter to close'
}
finally {
  if ($xl -and $sep) {
    try { $xl.DecimalSeparator = $sep[1]; $xl.ThousandsSeparator = $sep[2]; $xl.UseSystemSeparators = $sep[0] } catch {}
  }
}
