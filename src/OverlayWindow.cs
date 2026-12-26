using System.Runtime.InteropServices;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace CatCursorPet;

internal sealed class OverlayWindow : Form
{
    private NativeMethods.IDCompositionDevice? _dcompDevice;
    private NativeMethods.IDCompositionTarget? _dcompTarget;
    private NativeMethods.IDCompositionVisual? _dcompVisual;

    private CoreWebView2Environment? _env;
    private CoreWebView2CompositionController? _controller;
    private CoreWebView2? _webView;

    private bool _webReady;
    private NativeMethods.RECT _targetBounds;
    private readonly System.Windows.Forms.Timer _topmostTimer;

    public event Action? PetReady;

    public OverlayWindow()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.Magenta; // Keyed out to 100% transparent GDI surface; DComp renders per-pixel alpha on top

        _topmostTimer = new System.Windows.Forms.Timer { Interval = 2500 };
        _topmostTimer.Tick += (_, _) => EnsureTopMost();
    }

    protected override bool ShowWithoutActivation => true;

    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            cp.Style = NativeMethods.WS_POPUP | NativeMethods.WS_VISIBLE;
            cp.ExStyle |=
                NativeMethods.WS_EX_TOPMOST |
                NativeMethods.WS_EX_TOOLWINDOW |
                NativeMethods.WS_EX_LAYERED |
                NativeMethods.WS_EX_NOACTIVATE |
                NativeMethods.WS_EX_TRANSPARENT;
            cp.ExStyle &= ~NativeMethods.WS_EX_NOREDIRECTIONBITMAP;
            return cp;
        }
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        EnforceClickThrough();
    }

    public void EnforceClickThrough()
    {
        if (!IsHandleCreated || IsDisposed) return;
        int ex = NativeMethods.GetWindowLong(Handle, NativeMethods.GWL_EXSTYLE);
        int desired = (ex
            | NativeMethods.WS_EX_TOPMOST
            | NativeMethods.WS_EX_TOOLWINDOW
            | NativeMethods.WS_EX_LAYERED
            | NativeMethods.WS_EX_TRANSPARENT
            | NativeMethods.WS_EX_NOACTIVATE)
            & ~NativeMethods.WS_EX_NOREDIRECTIONBITMAP;
        if (desired != ex)
        {
            NativeMethods.SetWindowLong(Handle, NativeMethods.GWL_EXSTYLE, desired);
        }
        // ColorKey Magenta (0x00FF00FF) hides the GDI background cleanly without conflicting with DirectComposition
        NativeMethods.SetLayeredWindowAttributes(Handle, 0x00FF00FF, 255, NativeMethods.LWA_COLORKEY);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == NativeMethods.WM_MOUSEACTIVATE)
        {
            m.Result = (IntPtr)NativeMethods.MA_NOACTIVATE;
            return;
        }
        if (m.Msg == NativeMethods.WM_NCHITTEST)
        {
            m.Result = (IntPtr)NativeMethods.HTTRANSPARENT;
            return;
        }
        base.WndProc(ref m);
    }

    public void ApplyMonitorBounds(int monitorIndex)
    {
        var monitors = NativeMethods.GetMonitors();
        NativeMethods.RECT bounds;
        if (monitorIndex > 0 && monitorIndex <= monitors.Count)
            bounds = monitors[monitorIndex - 1].Bounds;
        else
            bounds = NativeMethods.GetVirtualDesktopBounds(monitors);

        _targetBounds = bounds;

        NativeMethods.SetWindowPos(
            Handle,
            NativeMethods.HWND_TOPMOST,
            bounds.Left,
            bounds.Top,
            bounds.Width,
            bounds.Height,
            NativeMethods.SWP_NOACTIVATE | NativeMethods.SWP_SHOWWINDOW);

        SyncControllerBounds();
        SendBoundsToWeb();
    }

    public async Task InitializeAsync(string wwwFolder, string userDataFolder)
    {
        Directory.CreateDirectory(userDataFolder);

        // 1. DirectComposition per-pixel alpha visual tree bound to this HWND
        EnforceClickThrough();
        int exNow = NativeMethods.GetWindowLong(Handle, NativeMethods.GWL_EXSTYLE);
        PetApplicationContext.Log($"Creating DirectComposition device for HWND=0x{Handle.ToInt64():X} ExStyle=0x{exNow:X}...");
        Guid iidDevice = typeof(NativeMethods.IDCompositionDevice).GUID;
        int hr = NativeMethods.DCompositionCreateDevice(IntPtr.Zero, ref iidDevice, out _dcompDevice);
        Marshal.ThrowExceptionForHR(hr);
        Marshal.ThrowExceptionForHR(_dcompDevice.CreateTargetForHwnd(Handle, true, out _dcompTarget));
        Marshal.ThrowExceptionForHR(_dcompDevice.CreateVisual(out _dcompVisual));
        Marshal.ThrowExceptionForHR(_dcompTarget.SetRoot(_dcompVisual));
        Marshal.ThrowExceptionForHR(_dcompDevice.Commit());
        PetApplicationContext.Log("DirectComposition visual tree committed OK.");

        // 2. WebView2 CompositionController (true GPU-composited transparency)
        var options = new CoreWebView2EnvironmentOptions(
            "--autoplay-policy=no-user-gesture-required " +
            "--disable-background-timer-throttling " +
            "--disable-renderer-backgrounding " +
            "--disable-backgrounding-occluded-windows");

        _env = await CoreWebView2Environment.CreateAsync(null, userDataFolder, options);
        PetApplicationContext.Log("CoreWebView2Environment created.");
        _controller = await _env.CreateCoreWebView2CompositionControllerAsync(Handle);
        PetApplicationContext.Log("CoreWebView2CompositionController created.");
        EnforceClickThrough();
        _controller.DefaultBackgroundColor = Color.Transparent;
        _controller.BoundsMode = CoreWebView2BoundsMode.UseRawPixels;
        _controller.RootVisualTarget = _dcompVisual;
        _controller.IsVisible = true;

        _webView = _controller.CoreWebView2;
        _webView.Settings.AreDefaultContextMenusEnabled = false;
        _webView.Settings.AreDevToolsEnabled = false;
        _webView.Settings.IsStatusBarEnabled = false;
        _webView.Settings.IsZoomControlEnabled = false;

        _webView.SetVirtualHostNameToFolderMapping(
            "catpet.local",
            wwwFolder,
            CoreWebView2HostResourceAccessKind.Allow);

        _webView.NavigationCompleted += (_, e) =>
        {
            PetApplicationContext.Log($"NavigationCompleted: IsSuccess={e.IsSuccess}, Status={e.WebErrorStatus}");
        };

        _webView.WebMessageReceived += (_, e) =>
        {
            if (e.WebMessageAsJson.Contains("\"ready\""))
            {
                _webReady = true;
                SendBoundsToWeb();
                PetReady?.Invoke();
            }
        };

        SyncControllerBounds();
        _dcompDevice.Commit();

        PetApplicationContext.Log($"Navigating to https://catpet.local/index.html... Final ExStyle=0x{NativeMethods.GetWindowLong(Handle, NativeMethods.GWL_EXSTYLE):X}");
        _webView.Navigate("https://catpet.local/index.html");
        _topmostTimer.Start();
    }

    private void SyncControllerBounds()
    {
        if (_controller == null || !IsHandleCreated) return;
        if (NativeMethods.GetClientRect(Handle, out var rc))
        {
            _controller.Bounds = new Rectangle(0, 0, Math.Max(1, rc.Width), Math.Max(1, rc.Height));
            _dcompDevice?.Commit();
        }
    }

    private void SendBoundsToWeb()
    {
        if (!_webReady || _webView == null) return;
        PostFast($"b:{_targetBounds.Left},{_targetBounds.Top},{_targetBounds.Width},{_targetBounds.Height}");
    }

    public void EnsureTopMost()
    {
        if (!IsHandleCreated || IsDisposed) return;
        EnforceClickThrough();
        NativeMethods.SetWindowPos(
            Handle,
            NativeMethods.HWND_TOPMOST,
            0, 0, 0, 0,
            NativeMethods.SWP_NOMOVE | NativeMethods.SWP_NOSIZE | NativeMethods.SWP_NOACTIVATE);
    }

    public void PostFast(string message)
    {
        if (!_webReady || _webView == null || IsDisposed) return;
        try
        {
            _webView.PostWebMessageAsString(message);
        }
        catch
        {
            // Ignore transient shutdown messages
        }
    }

    public void PostConfig(AppSettings settings, string? toast = null, bool silent = false)
    {
        if (!_webReady || _webView == null || IsDisposed) return;
        try
        {
            var payload = new
            {
                type = "config",
                silent,
                config = new
                {
                    coat = settings.Coat,
                    scale = settings.Scale,
                    sound = settings.Sound,
                    soundVolume = settings.SoundVolume,
                    yarnEnabled = settings.YarnEnabled,
                    mode = settings.Mode,
                    reactClicks = settings.ReactClicks,
                    reactScroll = settings.ReactScroll,
                    reactShake = settings.ReactShake,
                    clickRipples = settings.ClickRipples,
                    showOutline = settings.ShowOutline,
                    showShadow = settings.ShowShadow,
                    showBones = settings.ShowBones,
                    visible = settings.Visible,
                    cursorOffset = settings.CursorOffset,
                    toast,
                },
            };
            _webView.PostWebMessageAsJson(JsonSerializer.Serialize(payload));
        }
        catch
        {
            // Ignore transient shutdown messages
        }
    }

    public void PostAction(string action, object? payload = null)
    {
        if (!_webReady || _webView == null || IsDisposed) return;
        try
        {
            var msg = new { type = "action", action, payload };
            _webView.PostWebMessageAsJson(JsonSerializer.Serialize(msg));
        }
        catch
        {
            // Ignore transient shutdown messages
        }
    }

    public async Task CaptureWebViewAsync(string pngPath)
    {
        if (_webView == null) return;
        using var fs = File.Create(pngPath);
        await _webView.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, fs);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _topmostTimer.Stop();
            _topmostTimer.Dispose();
            _controller?.Close();
            _controller = null;
            _webView = null;
            _env = null;
            if (_dcompVisual != null) { Marshal.ReleaseComObject(_dcompVisual); _dcompVisual = null; }
            if (_dcompTarget != null) { Marshal.ReleaseComObject(_dcompTarget); _dcompTarget = null; }
            if (_dcompDevice != null) { Marshal.ReleaseComObject(_dcompDevice); _dcompDevice = null; }
        }
        base.Dispose(disposing);
    }
}
