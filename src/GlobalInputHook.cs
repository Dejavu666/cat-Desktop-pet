using System.Diagnostics;
using System.Runtime.InteropServices;

namespace CatCursorPet;

internal sealed class GlobalInputHook : IDisposable
{
    private const int VK_SHIFT = 0x10;

    private IntPtr _mouseHook = IntPtr.Zero;
    private IntPtr _kbHook = IntPtr.Zero;
    private readonly NativeMethods.LowLevelHookProc _mouseProc;
    private readonly NativeMethods.LowLevelHookProc _kbProc;
    private bool _disposed;

    public event Action<int, int>? MouseMove;
    public event Action<int, int, int, bool>? MouseDown; // button (0=L,1=R,2=M), x, y, altPressed
    public event Action<int, int, int>? MouseUp;
    public event Action<int, int>? MouseWheel;
    public event Action<int>? VolumeKey; // 1 = up, 0 = down/mute
    public event Action<int>? HotkeyNumberPressed; // 1..9

    public bool HotkeysEnabled { get; set; } = true;
    public bool RequireAltForHotkeys { get; set; } = false; // false = Ctrl+1..9, true = Ctrl+Alt+1..9

    public GlobalInputHook()
    {
        _mouseProc = MouseHookCallback;
        _kbProc = KeyboardHookCallback;
    }

    public void Start()
    {
        using var curProcess = Process.GetCurrentProcess();
        using var curModule = curProcess.MainModule;
        IntPtr hMod = NativeMethods.GetModuleHandle(curModule?.ModuleName);

        _mouseHook = NativeMethods.SetWindowsHookEx(NativeMethods.WH_MOUSE_LL, _mouseProc, hMod, 0);
        _kbHook = NativeMethods.SetWindowsHookEx(NativeMethods.WH_KEYBOARD_LL, _kbProc, hMod, 0);
    }

    private IntPtr MouseHookCallback(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0)
        {
            int msg = wParam.ToInt32();
            var info = Marshal.PtrToStructure<NativeMethods.MSLLHOOKSTRUCT>(lParam);

            switch (msg)
            {
                case NativeMethods.WM_MOUSEMOVE:
                    MouseMove?.Invoke(info.pt.X, info.pt.Y);
                    break;
                case NativeMethods.WM_LBUTTONDOWN:
                    bool alt = (NativeMethods.GetAsyncKeyState(NativeMethods.VK_MENU) & 0x8000) != 0;
                    MouseDown?.Invoke(0, info.pt.X, info.pt.Y, alt);
                    break;
                case NativeMethods.WM_LBUTTONUP:
                    MouseUp?.Invoke(0, info.pt.X, info.pt.Y);
                    break;
                case NativeMethods.WM_RBUTTONDOWN:
                    MouseDown?.Invoke(1, info.pt.X, info.pt.Y, false);
                    break;
                case NativeMethods.WM_RBUTTONUP:
                    MouseUp?.Invoke(1, info.pt.X, info.pt.Y);
                    break;
                case NativeMethods.WM_MBUTTONDOWN:
                    MouseDown?.Invoke(2, info.pt.X, info.pt.Y, false);
                    break;
                case NativeMethods.WM_MBUTTONUP:
                    MouseUp?.Invoke(2, info.pt.X, info.pt.Y);
                    break;
                case NativeMethods.WM_MOUSEWHEEL:
                {
                    short delta = (short)((info.mouseData >> 16) & 0xFFFF);
                    MouseWheel?.Invoke(0, -delta);
                    break;
                }
                case NativeMethods.WM_MOUSEHWHEEL:
                {
                    short delta = (short)((info.mouseData >> 16) & 0xFFFF);
                    MouseWheel?.Invoke(delta, 0);
                    break;
                }
            }
        }
        return NativeMethods.CallNextHookEx(_mouseHook, nCode, wParam, lParam);
    }

    private IntPtr KeyboardHookCallback(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0 && (wParam == (IntPtr)NativeMethods.WM_KEYDOWN || wParam == (IntPtr)NativeMethods.WM_SYSKEYDOWN))
        {
            var info = Marshal.PtrToStructure<NativeMethods.KBDLLHOOKSTRUCT>(lParam);
            int vk = (int)info.vkCode;

            if (vk == NativeMethods.VK_VOLUME_UP)
            {
                VolumeKey?.Invoke(1);
            }
            else if (vk == NativeMethods.VK_VOLUME_DOWN || vk == NativeMethods.VK_VOLUME_MUTE)
            {
                VolumeKey?.Invoke(0);
            }
            else if (HotkeysEnabled)
            {
                int digit = vk switch
                {
                    >= (int)Keys.D1 and <= (int)Keys.D9 => vk - (int)Keys.D0,
                    >= (int)Keys.NumPad1 and <= (int)Keys.NumPad9 => vk - (int)Keys.NumPad0,
                    _ => 0,
                };

                if (digit > 0)
                {
                    bool ctrl = (NativeMethods.GetAsyncKeyState(NativeMethods.VK_CONTROL) & 0x8000) != 0;
                    bool alt = (NativeMethods.GetAsyncKeyState(NativeMethods.VK_MENU) & 0x8000) != 0;
                    bool shift = (NativeMethods.GetAsyncKeyState(VK_SHIFT) & 0x8000) != 0;

                    if (ctrl && !shift && alt == RequireAltForHotkeys)
                    {
                        HotkeyNumberPressed?.Invoke(digit);
                    }
                }
            }
        }
        return NativeMethods.CallNextHookEx(_kbHook, nCode, wParam, lParam);
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        if (_mouseHook != IntPtr.Zero)
        {
            NativeMethods.UnhookWindowsHookEx(_mouseHook);
            _mouseHook = IntPtr.Zero;
        }
        if (_kbHook != IntPtr.Zero)
        {
            NativeMethods.UnhookWindowsHookEx(_kbHook);
            _kbHook = IntPtr.Zero;
        }
    }
}
