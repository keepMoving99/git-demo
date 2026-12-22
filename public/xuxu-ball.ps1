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
    Add-Type -AssemblyName System.Net.Http
    $server = if ($PSCommandPath -match 'xuxu-ball-local( \(\d+\))?\.ps1$') {
        'http://localhost:8080'
    }
    else {
        'https://tasks.keepmoving88.asia'
    }
    $handler = [Net.Http.HttpClientHandler]::new()
    $handler.AllowAutoRedirect = $false
    $http = [Net.Http.HttpClient]::new($handler)
    $http.Timeout = [TimeSpan]::FromSeconds(8)
    $loginMessage = "请使用循序账号登录 $server 。退出悬浮球后不保留密码。"
    $login = Get-Credential -Message $loginMessage
    if (-not $login) { return }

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
        login        = $login
        request      = $null
        signingIn    = $true
        nextSync     = 0
        total        = 0
        status       = '连接中'
        events       = @()
        acknowledged = @{}
        active       = @()
        preview      = $false
        alert        = $false
        since        = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    }
    $menu = New-Object Windows.Controls.ContextMenu
    $refresh = New-Object Windows.Controls.MenuItem
    $refresh.Header = '立即同步'
    $refresh.Add_Click({ $state.nextSync = 0; Update-ReminderBall })
    $retry = New-Object Windows.Controls.MenuItem
    $retry.Header = '重新登录'
    $retry.Add_Click({
            $credential = Get-Credential -Message $loginMessage
            if ($credential) {
                $state.login = $credential
                $state.signingIn = $true
                $state.status = '连接中'
                $state.nextSync = 0
                $state.total = 0
                $state.events = @()
                $state.acknowledged = @{}
                $state.since = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
                $http.DefaultRequestHeaders.Authorization = $null
                Update-ReminderBall
            }
        })
    $preview = New-Object Windows.Controls.MenuItem
    $preview.Header = '试播提醒'
    $preview.Add_Click({ $state.preview = $true; Update-ReminderBall })
    $quit = New-Object Windows.Controls.MenuItem
    $quit.Header = '退出悬浮球'
    $quit.Add_Click({ $window.Close() })
    $menu.Items.Add($refresh) | Out-Null
    $menu.Items.Add($retry) | Out-Null
    $menu.Items.Add($preview) | Out-Null
    $menu.Items.Add($quit) | Out-Null
    $ball.ContextMenu = $menu

    # 网络请求异步执行，断网时本地计时和桌面交互仍然继续。
    function Sync-DesktopTasks([long]$now) {
        if ($state.request -and -not $state.request.IsCompleted) { return }
        $response = $null
        try {
            if ($state.request) {
                $request = $state.request
                $state.request = $null
                $retry.IsEnabled = $true
                $response = $request.GetAwaiter().GetResult()
                if (-not $state.signingIn -and [int]$response.StatusCode -in 401, 403) {
                    $http.DefaultRequestHeaders.Authorization = $null
                    $state.signingIn = $true
                    $state.nextSync = 0
                }
                elseif ($state.signingIn -and [int]$response.StatusCode -in 400, 401, 403) {
                    $state.status = '请登录'
                    $state.nextSync = [long]::MaxValue
                    return
                }
                else {
                    $null = $response.EnsureSuccessStatusCode()
                    $raw = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
                    $data = ConvertFrom-Json -InputObject $raw
                    if ($state.signingIn) {
                        if (-not $data.accessToken) { throw '登录响应异常' }
                        $http.DefaultRequestHeaders.Authorization = [Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer', $data.accessToken)
                        $state.signingIn = $false
                        $state.nextSync = 0
                    }
                    else {
                        if (-not $raw.TrimStart().StartsWith('[')) { throw '任务响应异常' }
                        $tasks = @($data | Where-Object { $_ -and -not $_.completed -and -not $_.skipped })
                        $events = foreach ($task in $tasks) {
                            if (-not $task.reminderAt) { continue }
                            $date = if ($task.reminderAt -is [datetime]) {
                                [DateTimeOffset]$task.reminderAt
                            }
                            else {
                                [DateTimeOffset]::Parse($task.reminderAt, [Globalization.CultureInfo]::InvariantCulture)
                            }
                            $at = $date.ToUnixTimeMilliseconds()
                            if ($at -ge $state.since - 1000) {
                                [pscustomobject]@{ id = $task.id; title = $task.title; at = $at }
                            }
                        }
                        $state.events = @($events | Sort-Object at)
                        $state.total = $tasks.Count
                        $state.status = '待办'
                    }
                }
            }
            if ($now -lt $state.nextSync) { return }
            $state.nextSync = $now + 10000
            if ($state.signingIn) {
                $credential = $state.login.GetNetworkCredential()
                $body = @{ username = $credential.UserName; password = $credential.Password } | ConvertTo-Json -Compress
                $content = [Net.Http.StringContent]::new($body, [Text.Encoding]::UTF8, 'application/json')
                $state.request = $http.PostAsync("$server/api/auth/login", $content)
            }
            else {
                $state.request = $http.GetAsync("$server/api/tasks")
            }
            $retry.IsEnabled = $false
        }
        catch {
            $state.status = '重试中'
            $state.nextSync = $now + 10000
            $retry.IsEnabled = $true
        }
        finally {
            if ($response) { $response.Dispose() }
        }
    }

    function Update-ReminderBall {
        $now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        Sync-DesktopTasks $now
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
            }
            else {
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
        }
        else {
            $counter.Text = [string]$state.total
            $caption.Text = $state.status
            $state.message = "$($state.login.UserName) · $($state.total) 项待办，暂无即将到来的提醒。"
            if ($upcoming.Count) {
                $next = [DateTimeOffset]::FromUnixTimeMilliseconds($upcoming[0].at).ToLocalTime()
                $state.message = '下一项 ' + $next.ToString('MM月dd日 HH:mm') + '  ' + $upcoming[0].title
            }
            if ($state.status -eq '请登录') { $state.message = '登录失败，请右键选择“重新登录”，检查循序账号和密码。' }
            if ($state.status -eq '重试中') { $state.message = '同步失败，将在 10 秒后重试。已同步的提醒仍会生效。' }
            if ($state.status -eq '连接中') { $state.message = '正在连接 ' + $server }
        }
        $expanded = $alert -or $state.status -ne '待办'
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
}
catch {
    [Windows.MessageBox]::Show($_.Exception.Message, '循序 · 悬浮球启动失败') | Out-Null
}
finally {
    if ($timer) { $timer.Stop() }
    if ($http) { $http.Dispose() }
    $instance.Dispose()
}
