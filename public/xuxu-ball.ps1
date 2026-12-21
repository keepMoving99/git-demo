Add-Type -AssemblyName PresentationFramework
$ErrorActionPreference = 'Stop'
$created = $false
$instance = [System.Threading.Mutex]::new($false, 'Local\XuxuDesktopBall', [ref]$created)
if (-not $created) {
    $instance.Dispose()
    [System.Windows.MessageBox]::Show('悬浮球已在运行，请查看屏幕边缘。') | Out-Null
    return
}

try {
    $path = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'xuxu-ball.json'
    if (-not [IO.File]::Exists($path)) {
        [IO.File]::WriteAllText($path, '{"format":"xuxu-ball-v1","events":[]}')
    }
    $initial = [IO.File]::ReadAllText($path) | ConvertFrom-Json
    if ($initial.format -ne 'xuxu-ball-v1') { throw '桌面已有同名文件，请先移走原来的 xuxu-ball.json。' }

    [xml]$layout = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
    Title="循序 · 桌面悬浮球" Width="106" Height="106" WindowStyle="None"
    AllowsTransparency="True" Background="Transparent" Topmost="True"
    ResizeMode="NoResize" ShowInTaskbar="False" ShowActivated="False">
  <Grid>
    <Border Name="Ball" Width="60" Height="60" CornerRadius="30" Cursor="Hand"
        Background="#23634E" BorderBrush="#B6EED4" BorderThickness="2">
      <Border.Effect>
        <DropShadowEffect Color="#37CD92" BlurRadius="16" ShadowDepth="0" Opacity="0.52"/>
      </Border.Effect>
      <Border.RenderTransform><TranslateTransform/></Border.RenderTransform>
      <StackPanel VerticalAlignment="Center" HorizontalAlignment="Center">
        <TextBlock Name="Counter" Text="0" FontSize="19" Foreground="White" FontWeight="Bold" HorizontalAlignment="Center"/>
        <TextBlock Name="Caption" Text="提醒" FontSize="11" Foreground="White" HorizontalAlignment="Center"/>
      </StackPanel>
    </Border>
  </Grid>
</Window>
'@
    $window = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $layout))
    $ball = $window.FindName('Ball')
    $ball.Effect = $ball.Effect.Clone()
    $ball.RenderTransform = $ball.RenderTransform.Clone()
    $counter = $window.FindName('Counter')
    $caption = $window.FindName('Caption')
    $area = [Windows.SystemParameters]::WorkArea
    $window.Left = $area.Right - 90
    $window.Top = $area.Top + $area.Height * 0.42
    $state = @{
        stamp = -1
        events = @()
        acknowledged = @{}
        active = @()
        preview = $false
        away = $false
        alert = $false
        invalid = $false
        since = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    }
    $menu = New-Object Windows.Controls.ContextMenu
    $preview = New-Object Windows.Controls.MenuItem
    $preview.Header = '试播提醒'
    $preview.Add_Click({ $state.preview = $true; Update-ReminderBall })
    $quit = New-Object Windows.Controls.MenuItem
    $quit.Header = '退出悬浮球'
    $quit.Add_Click({ $window.Close() })
    $menu.Items.Add($preview) | Out-Null
    $menu.Items.Add($quit) | Out-Null
    $ball.ContextMenu = $menu

    function Update-ReminderBall {
        $stamp = [IO.File]::GetLastWriteTimeUtc($path).Ticks
        if ($stamp -ne $state.stamp) {
            try {
                $data = [IO.File]::ReadAllText($path) | ConvertFrom-Json
                if ($data.format -ne 'xuxu-ball-v1') { throw '文件格式不正确' }
                $state.events = @($data.events | Where-Object { $_.at -ge $state.since - 1000 } | Sort-Object at)
                $state.stamp = $stamp
                $state.away = [bool]$data.away
                $state.invalid = $false
            } catch {
                # 浏览器替换文件时可能短暂不可读，保留上一次日程并在下一轮重试。
                $state.invalid = $true
            }
        }
        $now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        $state.active = @($state.events | Where-Object {
            $_.at -le $now -and -not $state.acknowledged.ContainsKey("$($_.id)/$($_.at)")
        })
        $upcoming = @($state.events | Where-Object { $_.at -gt $now })
        $alert = $state.preview -or $state.active.Count -gt 0
        if ($alert -ne $state.alert) {
            $state.alert = $alert
            if ($alert) {
                $ball.Background = '#C63F32'
                $ball.BorderBrush = '#FFE9AA'
                $ball.Effect.Color = '#FF5522'
                $ball.Effect.Opacity = 1
                $shake = New-Object Windows.Media.Animation.DoubleAnimation
                $shake.From = -5
                $shake.To = 5
                $shake.Duration = [TimeSpan]::FromMilliseconds(90)
                $shake.AutoReverse = $true
                $shake.RepeatBehavior = [Windows.Media.Animation.RepeatBehavior]::new(8.0)
                $shake.FillBehavior = 'Stop'
                $ball.RenderTransform.BeginAnimation([Windows.Media.TranslateTransform]::XProperty, $shake)
                $pulse = New-Object Windows.Media.Animation.DoubleAnimation
                $pulse.From = 10
                $pulse.To = 34
                $pulse.Duration = [TimeSpan]::FromMilliseconds(650)
                $pulse.AutoReverse = $true
                $pulse.RepeatBehavior = [Windows.Media.Animation.RepeatBehavior]::Forever
                $ball.Effect.BeginAnimation([Windows.Media.Effects.DropShadowEffect]::BlurRadiusProperty, $pulse)
            } else {
                $ball.RenderTransform.BeginAnimation([Windows.Media.TranslateTransform]::XProperty, $null)
                $ball.Effect.BeginAnimation([Windows.Media.Effects.DropShadowEffect]::BlurRadiusProperty, $null)
                $ball.Background = '#23634E'
                $ball.BorderBrush = '#B6EED4'
                $ball.Effect.Color = '#37CD92'
                $ball.Effect.Opacity = .52
            }
        }
        if ($alert) {
            $counter.Text = '!'
            $caption.Text = '到点了'
            $names = @($state.active | ForEach-Object { $_.title })
            if ($state.preview) { $names += '悬浮球试播' }
            $state.message = $names -join [Environment]::NewLine
        } else {
            $counter.Text = [string]$upcoming.Count
            $caption.Text = if ($state.invalid) { '文件异常' } elseif ($state.away) { '守候中' } else { '待提醒' }
            $state.message = '请在网页的“桌面悬浮球”中关联桌面上的 xuxu-ball.json，并为任务设置提醒时间。'
            if ($upcoming.Count) {
                $next = [DateTimeOffset]::FromUnixTimeMilliseconds($upcoming[0].at).ToLocalTime()
                $state.message = '下一项 ' + $next.ToString('MM月dd日 HH:mm') + '  ' + $upcoming[0].title
            }
        }
        $expanded = $alert -or $state.away -or $state.invalid
        $window.Opacity = if ($expanded) { 1 } else { .84 }
        $ball.Width = if ($expanded) { 60 } else { 48 }
        $ball.Height = $ball.Width
        $ball.ToolTip = $state.message + [Environment]::NewLine + '点击查看 · 拖动贴边 · 右键菜单'
    }

    $ball.Add_MouseLeftButtonDown({
        $origin = $window.Left
        $top = $window.Top
        $window.DragMove()
        if ([Math]::Abs($window.Left - $origin) + [Math]::Abs($window.Top - $top) -gt 4) {
            $window.Left = if ($window.Left + 53 -lt $area.Left + $area.Width / 2) { $area.Left - 16 } else { $area.Right - 90 }
            $window.Top = [Math]::Max($area.Top, [Math]::Min($area.Bottom - 106, $window.Top))
            return
        }
        $shown = $state.active
        [Windows.MessageBox]::Show($window, $state.message, '循序 · 任务提醒') | Out-Null
        foreach ($item in $shown) { $state.acknowledged["$($item.id)/$($item.at)"] = $true }
        $state.preview = $false
        Update-ReminderBall
    })
    $timer = New-Object Windows.Threading.DispatcherTimer
    $timer.Interval = [TimeSpan]::FromSeconds(1)
    $timer.Add_Tick({ Update-ReminderBall })
    Update-ReminderBall
    $timer.Start()
    $window.ShowDialog() | Out-Null
} catch {
    [Windows.MessageBox]::Show($_.Exception.Message, '循序 · 悬浮球启动失败') | Out-Null
} finally {
    if ($timer) { $timer.Stop() }
    $instance.Dispose()
}
