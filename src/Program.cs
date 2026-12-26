using System.Collections.Concurrent;
using System.Diagnostics;

namespace CatCursorPet;

internal static class Program
{
    internal const string WakeEventName = @"Local\CatCursorDesktopPet_WakePanel";

    [STAThread]
    private static void Main(string[] args)
    {
        bool allowMulti = args.Any(a => a.Equals("--multi", StringComparison.OrdinalIgnoreCase));
        bool verifyMode = args.Any(a => a.Equals("--verify", StringComparison.OrdinalIgnoreCase));
        Mutex? mutex = null;
        if (!allowMulti && !verifyMode)
        {
            mutex = new Mutex(true, @"Local\CatCursorDesktopPet_SingleInstance", out bool createdNew);
            if (!createdNew)
            {
                // Already running: wake up the existing instance's QuickControlPanel!
                try
                {
                    using var wake = EventWaitHandle.OpenExisting(WakeEventName);
                    wake.Set();
                }
                catch { }
                mutex.Dispose();
                return;
            }
        }

        try
        {
            ApplicationConfiguration.Initialize();
            Application.ThreadException += (_, e) => PetApplicationContext.Log($"UI EXCEPTION: {e.Exception}");
            AppDomain.CurrentDomain.UnhandledException += (_, e) => PetApplicationContext.Log($"FATAL EXCEPTION: {e.ExceptionObject}");
            Application.Run(new PetApplicationContext(allowMulti, verifyMode));
        }
        finally
        {
            mutex?.ReleaseMutex();
            mutex?.Dispose();
        }
    }
}

internal sealed class PetApplicationContext : ApplicationContext
{
    private readonly AppSettings _settings;
    private readonly OverlayWindow _overlay;
    private readonly GlobalInputHook _hook;
    private readonly NotifyIcon _tray;
    private readonly QuickControlPanel _quickPanel;
    private readonly System.Windows.Forms.Timer _pumpTimer;
    private readonly EventWaitHandle? _wakeEvent;
    private readonly RegisteredWaitHandle? _wakeWaitHandle;
    private readonly ConcurrentQueue<string> _eventQueue = new();
    private readonly ConcurrentQueue<int> _hotkeyQueue = new();
    private volatile bool _hasPendingMove;
    private volatile int _pendingMoveX;
    private volatile int _pendingMoveY;
    private readonly bool _isExtraInstance;
    private readonly bool _verifyMode;
    private Icon _currentIcon;

    private static readonly (string Key, string Label)[] Coats =
    {
        ("black", "Mèo đen mắt hổ phách"),
        ("orange", "Mèo cam vằn"),
        ("grey", "Mèo mướp xám"),
        ("cream", "Mèo kem mật ong"),
        ("white", "Mèo trắng tuyết"),
    };

    private static readonly string[] Modes = { "follow", "roam", "sleep" };

    public PetApplicationContext(bool isExtraInstance, bool verifyMode = false)
    {
        _isExtraInstance = isExtraInstance;
        _verifyMode = verifyMode;
        _settings = AppSettings.Load();
        if (_isExtraInstance)
        {
            _settings.Coat = _settings.Coat == "black" ? "orange" : "black";
            _settings.Mode = "roam";
        }

        _overlay = new OverlayWindow();
        _hook = new GlobalInputHook
        {
            HotkeysEnabled = _settings.HotkeysEnabled,
            RequireAltForHotkeys = _settings.HotkeyModifier == "ctrl_alt",
        };

        _quickPanel = new QuickControlPanel(
            _settings,
            onTriggerDigit: TriggerSkillDigit,
            onSelectCoat: key =>
            {
                var found = Coats.FirstOrDefault(c => c.Key == key);
                SetCoat(key, found.Label ?? key);
            },
            onSelectMode: SetMode,
            onSelectScale: scale =>
            {
                _settings.Scale = scale;
                SaveAndSync($"Kích thước: {Math.Round(scale * 100)}%");
                _quickPanel?.SyncFromSettings();
                RebuildMenu();
            },
            onSelectMonitor: idx =>
            {
                _settings.MonitorIndex = idx;
                _overlay.ApplyMonitorBounds(idx);
                SaveAndSync(idx == 0 ? "Hiển thị trên tất cả màn hình" : $"Chuyển sang Màn hình {idx}");
                RebuildMenu();
            },
            onSettingsChanged: () =>
            {
                _hook.HotkeysEnabled = _settings.HotkeysEnabled;
                _hook.RequireAltForHotkeys = _settings.HotkeyModifier == "ctrl_alt";
                SaveAndSync();
                RebuildMenu();
            },
            onSpawnExtra: SpawnExtraPet,
            onExit: Shutdown);

        _currentIcon = TrayIconFactory.CreateCatIcon(_settings.Coat);
        _tray = new NotifyIcon
        {
            Icon = _currentIcon,
            Text = "Cat Cursor Pet — Nhấp trái mở bảng điều khiển",
            Visible = true,
            ContextMenuStrip = BuildTrayMenu(),
        };
        _tray.MouseUp += (_, e) =>
        {
            if (e.Button == MouseButtons.Left)
            {
                if (_quickPanel.Visible) _quickPanel.Hide();
                else _quickPanel.ShowNearTray();
            }
        };

        _pumpTimer = new System.Windows.Forms.Timer { Interval = 8 };
        _pumpTimer.Tick += (_, _) => DrainInputQueues();

        if (!_isExtraInstance)
        {
            _wakeEvent = new EventWaitHandle(false, EventResetMode.AutoReset, Program.WakeEventName);
            _wakeWaitHandle = ThreadPool.RegisterWaitForSingleObject(_wakeEvent, (_, _) =>
            {
                if (_overlay.IsHandleCreated && !_overlay.IsDisposed)
                {
                    _overlay.BeginInvoke(() =>
                    {
                        _settings.Visible = true;
                        SaveAndSync("Bé mèo đây rồi!");
                        _quickPanel.ShowNearTray();
                        RebuildMenu();
                    });
                }
            }, null, -1, false);
        }

        _overlay.PetReady += OnPetReady;
        WireHooks();

        _overlay.Show();
        _overlay.ApplyMonitorBounds(_settings.MonitorIndex);
        _hook.Start();
        _pumpTimer.Start();

        _ = InitializeOverlayAsync();
    }

    private static readonly string LogPath = Path.Combine(ResolveProjectRoot(), "runtime.log");

    internal static void Log(string msg)
    {
        try
        {
            File.AppendAllText(LogPath, $"[{DateTime.Now:HH:mm:ss.fff}] {msg}{Environment.NewLine}");
        }
        catch { }
    }

    private async Task InitializeOverlayAsync()
    {
        try
        {
            Log("Starting InitializeOverlayAsync...");
            var wwwFolder = ResolveWwwFolder();
            var cacheDir = Path.Combine(ResolveProjectRoot(), ".webview2_cache");
            Log($"wwwFolder={wwwFolder}, cacheDir={cacheDir}");
            await _overlay.InitializeAsync(wwwFolder, cacheDir);
            Log("InitializeAsync completed OK.");
        }
        catch (Exception ex)
        {
            Log($"INIT ERROR: {ex}");
            MessageBox.Show(
                $"Không thể khởi tạo WebView2 Desktop Pet:\n{ex.Message}",
                "Cat Cursor Desktop Pet",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            ExitThread();
        }
    }

    private void OnPetReady()
    {
        Log("WebView2 reported PET READY!");
        string mod = _settings.HotkeyModifier == "ctrl_alt" ? "Ctrl+Alt" : "Ctrl";
        _overlay.PostConfig(_settings, toast: $"Meow! Dùng {mod}+1..9 hoặc bấm icon khay hệ thống", silent: false);
        if (NativeMethods.GetCursorPos(out var pt))
        {
            _overlay.PostFast($"m:{pt.X},{pt.Y}");
        }
        if (_verifyMode)
        {
            _ = RunSelfVerifyAsync();
        }
    }

    private async Task RunSelfVerifyAsync()
    {
        try
        {
            // Move cat to center of Primary screen (960, 540)
            _overlay.PostFast("m:960,540");
            await Task.Delay(1400);

            var pt = new NativeMethods.POINT { X = 960, Y = 540 };
            IntPtr hit = NativeMethods.WindowFromPoint(pt);
            NativeMethods.GetWindowThreadProcessId(hit, out uint hitPid);
            int myPid = Environment.ProcessId;
            bool hitSelf = hit == _overlay.Handle || hitPid == (uint)myPid;

            string root = ResolveProjectRoot();
            string screenPng = Path.Combine(root, "verify_screen.png");
            string webPng = Path.Combine(root, "verify_webview.png");

            using (var bmp = new Bitmap(600, 420))
            using (var g = Graphics.FromImage(bmp))
            {
                g.CopyFromScreen(660, 330, 0, 0, bmp.Size);
                bmp.Save(screenPng, System.Drawing.Imaging.ImageFormat.Png);
            }

            await _overlay.CaptureWebViewAsync(webPng);

            int ex = NativeMethods.GetWindowLong(_overlay.Handle, NativeMethods.GWL_EXSTYLE);
            string report =
                $"VerifyTime={DateTime.Now:HH:mm:ss.fff}\n" +
                $"OverlayHWND=0x{_overlay.Handle.ToInt64():X}\n" +
                $"OverlayBounds={_overlay.Bounds}\n" +
                $"ExStyle=0x{ex:X}\n" +
                $"WindowFromPoint(960,540)=0x{hit.ToInt64():X} HitPID={hitPid} MyPID={myPid} HitSelf={hitSelf}\n" +
                $"ScreenPng={screenPng}\n" +
                $"WebPng={webPng}\n";
            File.WriteAllText(Path.Combine(root, "verify.log"), report);
            Log("SELF-VERIFY DONE: " + report.Replace("\n", " | "));
        }
        catch (Exception ex)
        {
            Log($"SELF-VERIFY ERROR: {ex}");
            File.WriteAllText(Path.Combine(ResolveProjectRoot(), "verify.log"), $"ERROR: {ex}");
        }
        finally
        {
            Shutdown();
        }
    }

    private void WireHooks()
    {
        _hook.MouseMove += (x, y) =>
        {
            _pendingMoveX = x;
            _pendingMoveY = y;
            _hasPendingMove = true;
        };
        _hook.MouseDown += (btn, x, y, alt) => _eventQueue.Enqueue($"d:{btn},{x},{y},{(alt ? 1 : 0)}");
        _hook.MouseUp += (btn, x, y) => _eventQueue.Enqueue($"u:{btn},{x},{y}");
        _hook.MouseWheel += (dx, dy) => _eventQueue.Enqueue($"w:{dx},{dy}");
        _hook.VolumeKey += (loud) => _eventQueue.Enqueue($"v:{loud}");
        _hook.HotkeyNumberPressed += (digit) => _hotkeyQueue.Enqueue(digit);
    }

    private void DrainInputQueues()
    {
        if (_hasPendingMove)
        {
            _hasPendingMove = false;
            _overlay.PostFast($"m:{_pendingMoveX},{_pendingMoveY}");
        }

        int budget = 24;
        while (budget-- > 0 && _eventQueue.TryDequeue(out var msg))
        {
            _overlay.PostFast(msg);
        }

        while (_hotkeyQueue.TryDequeue(out var digit))
        {
            TriggerSkillDigit(digit);
        }
    }

    // Ctrl + 1..9 (or Ctrl+Alt+1..9) unified skill deck
    private void TriggerSkillDigit(int digit)
    {
        switch (digit)
        {
            case 1:
                _overlay.PostAction("meow", new { loud = 1 });
                break;
            case 2:
                _overlay.PostAction("purr");
                break;
            case 3:
                _overlay.PostAction("spinFall");
                break;
            case 4:
                _overlay.PostAction("stretch");
                break;
            case 5:
                _settings.YarnEnabled = true;
                SaveAndSync();
                _overlay.PostAction("tossYarn");
                _quickPanel.SyncFromSettings();
                RebuildMenu();
                break;
            case 6:
            {
                int idx = Array.FindIndex(Coats, c => c.Key == _settings.Coat);
                var next = Coats[(idx + 1) % Coats.Length];
                SetCoat(next.Key, next.Label);
                break;
            }
            case 7:
            {
                int idx = Array.IndexOf(Modes, _settings.Mode);
                string nextMode = Modes[(idx + 1) % Modes.Length];
                SetMode(nextMode);
                break;
            }
            case 8:
                _overlay.PostAction("loading");
                break;
            case 9:
                _settings.Visible = !_settings.Visible;
                SaveAndSync(_settings.Visible ? "Bé mèo quay lại rồi!" : null);
                _quickPanel.SyncFromSettings();
                RebuildMenu();
                break;
        }
    }

    private void SetCoat(string coat, string label)
    {
        _settings.Coat = coat;
        var oldIcon = _currentIcon;
        _currentIcon = TrayIconFactory.CreateCatIcon(coat);
        _tray.Icon = _currentIcon;
        oldIcon.Dispose();
        SaveAndSync($"Đã đổi sang {label}");
        _quickPanel.SyncFromSettings();
        RebuildMenu();
    }

    private void SetMode(string mode)
    {
        _settings.Mode = mode;
        string msg = mode switch
        {
            "roam" => "Chế độ: Tự do đi dạo",
            "sleep" => "Chế độ: Ngủ ngoan Zzz",
            _ => "Chế độ: Chạy theo chuột",
        };
        SaveAndSync(msg);
        _quickPanel.SyncFromSettings();
        RebuildMenu();
    }

    private void SaveAndSync(string? toast = null)
    {
        if (!_isExtraInstance) _settings.Save();
        _overlay.PostConfig(_settings, toast: toast);
    }

    private void RebuildMenu()
    {
        var old = _tray.ContextMenuStrip;
        _tray.ContextMenuStrip = BuildTrayMenu();
        old?.Dispose();
    }

    private void SpawnExtraPet()
    {
        var exe = Environment.ProcessPath ?? Application.ExecutablePath;
        Process.Start(new ProcessStartInfo(exe, "--multi") { UseShellExecute = true });
    }

    // Compact, clean Windows 11 tray menu (matching the minimal style in user's screenshot)
    private ContextMenuStrip BuildTrayMenu()
    {
        var menu = new ContextMenuStrip
        {
            Renderer = new ModernTrayRenderer(),
            ShowImageMargin = false,
            Padding = new Padding(4, 6, 4, 6),
            Font = new Font("Segoe UI", 9.2f),
        };
        menu.Opening += (_, _) => NativeMethods.ApplyWin11RoundedCorners(menu.Handle);

        string statusText = !_settings.Visible
            ? "○  Bé mèo đang ẩn"
            : _settings.Mode switch
            {
                "roam" => "●  Bé mèo đang tự đi dạo",
                "sleep" => "●  Bé mèo đang ngủ Zzz",
                _ => "●  Bé mèo đang thức",
            };

        var header = new ToolStripMenuItem(statusText)
        {
            Enabled = false,
            ForeColor = Color.FromArgb(95, 95, 108),
            Padding = new Padding(6, 4, 16, 4),
        };
        menu.Items.Add(header);
        menu.Items.Add(new ToolStripSeparator());

        AddMenuItem(menu, "Bảng điều khiển nhanh (1–9)", () => _quickPanel.ShowNearTray());
        AddMenuItem(menu, "Ném cuộn len mới", () => TriggerSkillDigit(5));
        AddMenuItem(menu, "Đổi màu lông mèo", () => TriggerSkillDigit(6));
        AddMenuItem(menu, "Đổi chế độ (Theo chuột / Tự đi / Ngủ)", () => TriggerSkillDigit(7));

        menu.Items.Add(new ToolStripSeparator());

        string mod = _settings.HotkeyModifier == "ctrl_alt" ? "Ctrl+Alt+9" : "Ctrl+9";
        AddMenuItem(menu, _settings.Visible ? $"Ẩn bé mèo ({mod})" : $"Hiện bé mèo ({mod})", () => TriggerSkillDigit(9));
        AddMenuItem(menu, "Thả thêm 1 bé mèo (+1 Pet)", SpawnExtraPet);

        menu.Items.Add(new ToolStripSeparator());

        var exitItem = AddMenuItem(menu, "Tắt hẳn Cat Cursor Pet", Shutdown);
        exitItem.ForeColor = Color.FromArgb(186, 46, 56);

        return menu;
    }

    private static ToolStripMenuItem AddMenuItem(ContextMenuStrip menu, string text, Action onClick)
    {
        var item = new ToolStripMenuItem(text)
        {
            Padding = new Padding(6, 5, 18, 5),
        };
        item.Click += (_, _) => onClick();
        menu.Items.Add(item);
        return item;
    }

    private static string ResolveProjectRoot()
    {
        var baseDir = AppContext.BaseDirectory;
        var candidate = Path.GetFullPath(Path.Combine(baseDir, "..", "..", ".."));
        if (File.Exists(Path.Combine(candidate, "CatCursorPet.csproj")))
            return candidate;
        return baseDir;
    }

    private static string ResolveWwwFolder()
    {
        var localWww = Path.Combine(AppContext.BaseDirectory, "www");
        if (Directory.Exists(localWww)) return localWww;
        return Path.Combine(ResolveProjectRoot(), "www");
    }

    private void Shutdown()
    {
        _wakeWaitHandle?.Unregister(null);
        _wakeEvent?.Dispose();
        _pumpTimer.Stop();
        _pumpTimer.Dispose();
        _quickPanel.Close();
        _quickPanel.Dispose();
        _tray.Visible = false;
        _tray.Dispose();
        _currentIcon.Dispose();
        _hook.Dispose();
        _overlay.Close();
        _overlay.Dispose();
        ExitThread();
    }
}
