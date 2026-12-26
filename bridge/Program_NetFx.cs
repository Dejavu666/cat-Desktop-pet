using System;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace CatInputBridge
{
    internal static class Program
    {
        private const int WH_KEYBOARD_LL = 13;
        private const int WH_MOUSE_LL = 14;

        private const int WM_MOUSEMOVE = 0x0200;
        private const int WM_LBUTTONDOWN = 0x0201;
        private const int WM_LBUTTONUP = 0x0202;
        private const int WM_RBUTTONDOWN = 0x0204;
        private const int WM_RBUTTONUP = 0x0205;
        private const int WM_MBUTTONDOWN = 0x0207;
        private const int WM_MBUTTONUP = 0x0208;
        private const int WM_MOUSEWHEEL = 0x020A;
        private const int WM_MOUSEHWHEEL = 0x020E;

        private const int WM_KEYDOWN = 0x0100;
        private const int WM_SYSKEYDOWN = 0x0104;

        private const int VK_SHIFT = 0x10;
        private const int VK_CONTROL = 0x11;
        private const int VK_MENU = 0x12;
        private const int VK_VOLUME_MUTE = 0xAD;
        private const int VK_VOLUME_DOWN = 0xAE;
        private const int VK_VOLUME_UP = 0xAF;

        private delegate IntPtr HookProc(int nCode, IntPtr wParam, IntPtr lParam);

        [StructLayout(LayoutKind.Sequential)]
        private struct POINT { public int X, Y; }

        [StructLayout(LayoutKind.Sequential)]
        private struct MSLLHOOKSTRUCT
        {
            public POINT pt;
            public uint mouseData;
            public uint flags;
            public uint time;
            public IntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct KBDLLHOOKSTRUCT
        {
            public uint vkCode;
            public uint scanCode;
            public uint flags;
            public uint time;
            public IntPtr dwExtraInfo;
        }

        [DllImport("user32.dll", SetLastError = true)]
        private static extern IntPtr SetWindowsHookEx(int idHook, HookProc lpfn, IntPtr hMod, uint dwThreadId);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool UnhookWindowsHookEx(IntPtr hhk);

        [DllImport("user32.dll")]
        private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr GetModuleHandle(string lpModuleName);

        [DllImport("user32.dll")]
        private static extern short GetAsyncKeyState(int vKey);

        [DllImport("user32.dll")]
        private static extern bool GetCursorPos(out POINT pt);

        private static IntPtr _mouseHook;
        private static IntPtr _kbHook;
        private static HookProc _mouseProc;
        private static HookProc _kbProc;

        private static readonly ConcurrentQueue<string> _queue = new ConcurrentQueue<string>();
        private static volatile bool _hotkeysEnabled = true;
        private static volatile bool _requireAlt = false;
        private static volatile bool _running = true;

        private static volatile int _yarnX;
        private static volatile int _yarnY;
        private static volatile int _yarnR;
        private static volatile bool _grabbingYarn;
        private static volatile bool _swallowRightUp;

        private static bool IsOnYarn(int x, int y)
        {
            int r = _yarnR;
            if (r <= 0) return false;
            long dx = x - _yarnX;
            long dy = y - _yarnY;
            return dx * dx + dy * dy <= (long)r * r;
        }

        [STAThread]
        private static void Main()
        {
            try { Console.OutputEncoding = Encoding.UTF8; } catch { }

            var stdinThread = new Thread(delegate ()
            {
                try
                {
                    string line;
                    while ((line = Console.ReadLine()) != null)
                    {
                        if (line.StartsWith("hk:"))
                        {
                            string[] parts = line.Substring(3).Split(',');
                            if (parts.Length >= 2)
                            {
                                _hotkeysEnabled = parts[0] == "1";
                                _requireAlt = parts[1] == "1";
                            }
                        }
                        else if (line.StartsWith("yr:"))
                        {
                            string[] parts = line.Substring(3).Split(',');
                            int yx, yy, yr;
                            if (parts.Length >= 3 &&
                                int.TryParse(parts[0], out yx) &&
                                int.TryParse(parts[1], out yy) &&
                                int.TryParse(parts[2], out yr))
                            {
                                _yarnX = yx;
                                _yarnY = yy;
                                _yarnR = yr;
                                if (yr <= 0)
                                {
                                    _grabbingYarn = false;
                                    _swallowRightUp = false;
                                }
                            }
                        }
                        else if (line == "quit")
                        {
                            break;
                        }
                    }
                }
                catch { }
                finally
                {
                    _running = false;
                    Application.Exit();
                }
            });
            stdinThread.IsBackground = true;
            stdinThread.Start();

            var flushThread = new Thread(delegate ()
            {
                var writer = Console.Out;
                int lastX = int.MinValue;
                int lastY = int.MinValue;
                while (_running)
                {
                    bool wrote = false;
                    POINT pt;
                    if (GetCursorPos(out pt) && (pt.X != lastX || pt.Y != lastY))
                    {
                        lastX = pt.X;
                        lastY = pt.Y;
                        writer.WriteLine("m:" + pt.X + "," + pt.Y);
                        wrote = true;
                    }
                    int budget = 32;
                    string msg;
                    while (budget-- > 0 && _queue.TryDequeue(out msg))
                    {
                        writer.WriteLine(msg);
                        wrote = true;
                    }
                    if (wrote) writer.Flush();
                    Thread.Sleep(16);
                }
            });
            flushThread.IsBackground = true;
            flushThread.Start();

            using (var curProc = Process.GetCurrentProcess())
            using (var curMod = curProc.MainModule)
            {
                IntPtr hMod = GetModuleHandle(curMod != null ? curMod.ModuleName : null);
                _mouseProc = MouseCallback;
                _kbProc = KeyboardCallback;
                _mouseHook = SetWindowsHookEx(WH_MOUSE_LL, _mouseProc, hMod, 0);
                _kbHook = SetWindowsHookEx(WH_KEYBOARD_LL, _kbProc, hMod, 0);
            }

            Console.WriteLine("ready");
            Console.Out.Flush();

            Application.Run();

            _running = false;
            if (_mouseHook != IntPtr.Zero) UnhookWindowsHookEx(_mouseHook);
            if (_kbHook != IntPtr.Zero) UnhookWindowsHookEx(_kbHook);
        }

        private static IntPtr MouseCallback(int nCode, IntPtr wParam, IntPtr lParam)
        {
            if (nCode >= 0)
            {
                int msg = wParam.ToInt32();
                if (msg == WM_MOUSEMOVE)
                    return CallNextHookEx(_mouseHook, nCode, wParam, lParam);

                var info = (MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(MSLLHOOKSTRUCT));

                switch (msg)
                {
                    case WM_LBUTTONDOWN:
                        if (IsOnYarn(info.pt.X, info.pt.Y))
                        {
                            _grabbingYarn = true;
                            _queue.Enqueue("d:0," + info.pt.X + "," + info.pt.Y + ",2");
                            return (IntPtr)1;
                        }
                        bool alt = (GetAsyncKeyState(VK_MENU) & 0x8000) != 0;
                        _queue.Enqueue("d:0," + info.pt.X + "," + info.pt.Y + "," + (alt ? 1 : 0));
                        break;
                    case WM_LBUTTONUP:
                        _queue.Enqueue("u:0," + info.pt.X + "," + info.pt.Y);
                        if (_grabbingYarn)
                        {
                            _grabbingYarn = false;
                            return (IntPtr)1;
                        }
                        break;
                    case WM_RBUTTONDOWN:
                        if (IsOnYarn(info.pt.X, info.pt.Y))
                        {
                            _swallowRightUp = true;
                            _queue.Enqueue("d:1," + info.pt.X + "," + info.pt.Y + ",2");
                            return (IntPtr)1;
                        }
                        _queue.Enqueue("d:1," + info.pt.X + "," + info.pt.Y + ",0");
                        break;
                    case WM_RBUTTONUP:
                        _queue.Enqueue("u:1," + info.pt.X + "," + info.pt.Y);
                        if (_swallowRightUp)
                        {
                            _swallowRightUp = false;
                            return (IntPtr)1;
                        }
                        break;
                    case WM_MBUTTONDOWN:
                        _queue.Enqueue("d:2," + info.pt.X + "," + info.pt.Y + ",0");
                        break;
                    case WM_MBUTTONUP:
                        _queue.Enqueue("u:2," + info.pt.X + "," + info.pt.Y);
                        break;
                    case WM_MOUSEWHEEL:
                        {
                            short delta = (short)((info.mouseData >> 16) & 0xFFFF);
                            _queue.Enqueue("w:0," + (-delta));
                            break;
                        }
                    case WM_MOUSEHWHEEL:
                        {
                            short delta = (short)((info.mouseData >> 16) & 0xFFFF);
                            _queue.Enqueue("w:" + delta + ",0");
                            break;
                        }
                }
            }
            return CallNextHookEx(_mouseHook, nCode, wParam, lParam);
        }

        private static IntPtr KeyboardCallback(int nCode, IntPtr wParam, IntPtr lParam)
        {
            if (nCode >= 0 && (wParam == (IntPtr)WM_KEYDOWN || wParam == (IntPtr)WM_SYSKEYDOWN))
            {
                var info = (KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(KBDLLHOOKSTRUCT));
                int vk = (int)info.vkCode;

                if (vk == VK_VOLUME_UP)
                {
                    _queue.Enqueue("v:1");
                }
                else if (vk == VK_VOLUME_DOWN || vk == VK_VOLUME_MUTE)
                {
                    _queue.Enqueue("v:0");
                }
                else if (_hotkeysEnabled)
                {
                    int digit = 0;
                    if (vk >= (int)Keys.D1 && vk <= (int)Keys.D9) digit = vk - (int)Keys.D0;
                    else if (vk >= (int)Keys.NumPad1 && vk <= (int)Keys.NumPad9) digit = vk - (int)Keys.NumPad0;

                    if (digit > 0)
                    {
                        bool ctrl = (GetAsyncKeyState(VK_CONTROL) & 0x8000) != 0;
                        bool alt = (GetAsyncKeyState(VK_MENU) & 0x8000) != 0;
                        bool shift = (GetAsyncKeyState(VK_SHIFT) & 0x8000) != 0;
                        if (ctrl && !shift && (_requireAlt ? alt : !alt))
                        {
                            _queue.Enqueue("k:" + digit);
                        }
                    }
                }
            }
            return CallNextHookEx(_kbHook, nCode, wParam, lParam);
        }
    }
}
