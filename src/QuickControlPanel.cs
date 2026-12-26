using System.Drawing.Drawing2D;

namespace CatCursorPet;

internal sealed class ModernTrayRenderer : ToolStripProfessionalRenderer
{
    public ModernTrayRenderer() : base(new LightColorTable()) { }

    protected override void OnRenderToolStripBackground(ToolStripRenderEventArgs e)
    {
        using var b = new SolidBrush(Color.FromArgb(248, 248, 250));
        e.Graphics.FillRectangle(b, e.AffectedBounds);
    }

    protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e)
    {
        using var p = new Pen(Color.FromArgb(222, 222, 228), 1f);
        e.Graphics.DrawRectangle(p, 0, 0, e.AffectedBounds.Width - 1, e.AffectedBounds.Height - 1);
    }

    protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e)
    {
        if (!e.Item.Selected || !e.Item.Enabled) return;
        var rect = new Rectangle(6, 2, e.Item.Width - 12, e.Item.Height - 4);
        e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
        using var path = RoundedRect(rect, 6);
        using var b = new SolidBrush(Color.FromArgb(232, 232, 238));
        e.Graphics.FillPath(b, path);
    }

    protected override void OnRenderSeparator(ToolStripSeparatorRenderEventArgs e)
    {
        int y = e.Item.Height / 2;
        using var p = new Pen(Color.FromArgb(226, 226, 232), 1f);
        e.Graphics.DrawLine(p, 12, y, e.Item.Width - 12, y);
    }

    protected override void OnRenderItemCheck(ToolStripItemImageRenderEventArgs e)
    {
        e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
        var r = new Rectangle(e.ImageRectangle.Left + 3, e.ImageRectangle.Top + 3, 12, 12);
        using var b = new SolidBrush(Color.FromArgb(233, 181, 58));
        e.Graphics.FillEllipse(b, r);
    }

    private static GraphicsPath RoundedRect(Rectangle r, int radius)
    {
        int d = radius * 2;
        var path = new GraphicsPath();
        path.AddArc(r.X, r.Y, d, d, 180, 90);
        path.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        path.CloseFigure();
        return path;
    }

    private sealed class LightColorTable : ProfessionalColorTable
    {
        public override Color ImageMarginGradientBegin => Color.FromArgb(248, 248, 250);
        public override Color ImageMarginGradientMiddle => Color.FromArgb(248, 248, 250);
        public override Color ImageMarginGradientEnd => Color.FromArgb(248, 248, 250);
        public override Color MenuBorder => Color.FromArgb(222, 222, 228);
        public override Color MenuStripGradientBegin => Color.FromArgb(248, 248, 250);
        public override Color MenuStripGradientEnd => Color.FromArgb(248, 248, 250);
        public override Color ToolStripDropDownBackground => Color.FromArgb(248, 248, 250);
    }
}

internal sealed class QuickControlPanel : Form
{
    private readonly AppSettings _settings;
    private readonly Action<int> _onTriggerDigit;
    private readonly Action<string> _onSelectCoat;
    private readonly Action<string> _onSelectMode;
    private readonly Action<double> _onSelectScale;
    private readonly Action<int> _onSelectMonitor;
    private readonly Action _onSettingsChanged;
    private readonly Action _onSpawnExtra;
    private readonly Action _onExit;

    private readonly Label _statusLabel;
    private readonly Label _hotkeyHintLabel;
    private readonly Dictionary<string, Button> _coatButtons = new();
    private readonly Dictionary<string, Button> _modeButtons = new();
    private readonly Dictionary<double, Button> _scaleButtons = new();
    private readonly ComboBox _monitorBox;
    private readonly CheckBox _chkYarn;
    private readonly CheckBox _chkSound;
    private readonly CheckBox _chkReact;
    private readonly CheckBox _chkOffset;
    private readonly CheckBox _chkHotkeys;
    private readonly CheckBox _chkAltMod;
    private readonly CheckBox _chkOutline;
    private readonly CheckBox _chkBones;
    private readonly CheckBox _chkAutoStart;

    private bool _syncing;
    private long _openedAt;

    private static readonly (string Key, string Name, Color Swatch)[] CoatSwatches =
    {
        ("black", "Đen", Color.FromArgb(22, 22, 26)),
        ("orange", "Cam", Color.FromArgb(238, 142, 53)),
        ("grey", "Xám", Color.FromArgb(104, 113, 124)),
        ("cream", "Kem", Color.FromArgb(241, 217, 181)),
        ("white", "Trắng", Color.FromArgb(248, 248, 245)),
    };

    private static readonly (double Value, string Text)[] ScaleChoices =
    {
        (0.65, "65%"), (0.85, "85%"), (1.0, "100%"),
        (1.25, "125%"), (1.55, "155%"), (2.0, "200%"),
    };

    private static readonly (int Digit, string Label)[] SkillButtons =
    {
        (1, "1 · Meow"),
        (2, "2 · Gừ tim"),
        (3, "3 · Chóng mặt"),
        (4, "4 · Vươn vai"),
        (5, "5 · Ném len"),
        (6, "6 · Đổi màu"),
        (7, "7 · Đổi mode"),
        (8, "8 · Loading"),
        (9, "9 · Ẩn/Hiện"),
    };

    public QuickControlPanel(
        AppSettings settings,
        Action<int> onTriggerDigit,
        Action<string> onSelectCoat,
        Action<string> onSelectMode,
        Action<double> onSelectScale,
        Action<int> onSelectMonitor,
        Action onSettingsChanged,
        Action onSpawnExtra,
        Action onExit)
    {
        _settings = settings;
        _onTriggerDigit = onTriggerDigit;
        _onSelectCoat = onSelectCoat;
        _onSelectMode = onSelectMode;
        _onSelectScale = onSelectScale;
        _onSelectMonitor = onSelectMonitor;
        _onSettingsChanged = onSettingsChanged;
        _onSpawnExtra = onSpawnExtra;
        _onExit = onExit;

        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.FromArgb(248, 248, 250);
        ForeColor = Color.FromArgb(24, 24, 28);
        Font = new Font("Segoe UI", 9f);
        DoubleBuffered = true;
        Padding = new Padding(14);
        ClientSize = new Size(340, 520);

        Deactivate += (_, _) =>
        {
            if (Environment.TickCount64 - _openedAt > 350) Hide();
        };

        var root = new TableLayoutPanel
        {
            Dock = DockStyle.Fill,
            ColumnCount = 1,
            AutoSize = false,
            BackColor = Color.Transparent,
        };
        root.RowStyles.Clear();
        Controls.Add(root);

        // ---- Header
        var header = new Panel { Height = 30, Dock = DockStyle.Top };
        _statusLabel = new Label
        {
            AutoSize = false,
            Dock = DockStyle.Fill,
            Font = new Font("Segoe UI Semibold", 9.5f, FontStyle.Bold),
            ForeColor = Color.FromArgb(26, 26, 30),
            TextAlign = ContentAlignment.MiddleLeft,
        };
        var closeBtn = new Button
        {
            Text = "✕",
            Width = 26,
            Height = 26,
            Dock = DockStyle.Right,
            FlatStyle = FlatStyle.Flat,
            ForeColor = Color.FromArgb(110, 110, 120),
            BackColor = Color.Transparent,
            Cursor = Cursors.Hand,
        };
        closeBtn.FlatAppearance.BorderSize = 0;
        closeBtn.FlatAppearance.MouseOverBackColor = Color.FromArgb(232, 232, 238);
        closeBtn.Click += (_, _) => Hide();
        header.Controls.Add(_statusLabel);
        header.Controls.Add(closeBtn);
        root.Controls.Add(header);

        // ---- Skills 1..9 Grid
        _hotkeyHintLabel = MakeSectionLabel("Hành động nhanh (Ctrl + 1..9)");
        root.Controls.Add(_hotkeyHintLabel);

        var skillGrid = new TableLayoutPanel
        {
            ColumnCount = 3,
            RowCount = 3,
            Height = 96,
            Dock = DockStyle.Top,
            Margin = new Padding(0, 2, 0, 6),
        };
        for (int c = 0; c < 3; c++) skillGrid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 33.33f));
        for (int r = 0; r < 3; r++) skillGrid.RowStyles.Add(new RowStyle(SizeType.Percent, 33.33f));

        foreach (var (digit, label) in SkillButtons)
        {
            int d = digit;
            var btn = MakePillButton(label);
            btn.Dock = DockStyle.Fill;
            btn.Margin = new Padding(2);
            btn.Click += (_, _) => _onTriggerDigit(d);
            skillGrid.Controls.Add(btn);
        }
        root.Controls.Add(skillGrid);

        // ---- Mode Row
        root.Controls.Add(MakeSectionLabel("Chế độ hoạt động"));
        var modeGrid = new TableLayoutPanel
        {
            ColumnCount = 3,
            RowCount = 1,
            Height = 32,
            Dock = DockStyle.Top,
            Margin = new Padding(0, 2, 0, 6),
        };
        for (int c = 0; c < 3; c++) modeGrid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 33.33f));
        foreach (var (mKey, mLabel) in new[] { ("follow", "Theo chuột"), ("roam", "Tự đi dạo"), ("sleep", "Ngủ Zzz") })
        {
            string k = mKey;
            var btn = MakePillButton(mLabel);
            btn.Dock = DockStyle.Fill;
            btn.Margin = new Padding(2);
            btn.Click += (_, _) => _onSelectMode(k);
            _modeButtons[k] = btn;
            modeGrid.Controls.Add(btn);
        }
        root.Controls.Add(modeGrid);

        // ---- Coat Color Row
        root.Controls.Add(MakeSectionLabel("Màu lông bé mèo"));
        var coatGrid = new TableLayoutPanel
        {
            ColumnCount = 5,
            RowCount = 1,
            Height = 32,
            Dock = DockStyle.Top,
            Margin = new Padding(0, 2, 0, 6),
        };
        for (int c = 0; c < 5; c++) coatGrid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 20f));
        foreach (var (cKey, cName, swatch) in CoatSwatches)
        {
            string k = cKey;
            var btn = new Button
            {
                Text = cName,
                Dock = DockStyle.Fill,
                Margin = new Padding(2),
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI Semibold", 8.2f),
                BackColor = swatch,
                ForeColor = swatch.GetBrightness() < 0.55f ? Color.White : Color.FromArgb(30, 30, 34),
                Cursor = Cursors.Hand,
            };
            btn.FlatAppearance.BorderSize = 1;
            btn.FlatAppearance.BorderColor = Color.FromArgb(200, 200, 208);
            btn.Click += (_, _) => _onSelectCoat(k);
            _coatButtons[k] = btn;
            coatGrid.Controls.Add(btn);
        }
        root.Controls.Add(coatGrid);

        // ---- Size Row
        root.Controls.Add(MakeSectionLabel("Kích thước"));
        var sizeGrid = new TableLayoutPanel
        {
            ColumnCount = 6,
            RowCount = 1,
            Height = 28,
            Dock = DockStyle.Top,
            Margin = new Padding(0, 2, 0, 6),
        };
        for (int c = 0; c < 6; c++) sizeGrid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 16.66f));
        foreach (var (val, text) in ScaleChoices)
        {
            double v = val;
            var btn = MakePillButton(text);
            btn.Font = new Font("Segoe UI", 7.8f);
            btn.Dock = DockStyle.Fill;
            btn.Margin = new Padding(1);
            btn.Click += (_, _) => _onSelectScale(v);
            _scaleButtons[v] = btn;
            sizeGrid.Controls.Add(btn);
        }
        root.Controls.Add(sizeGrid);

        // ---- Toggles (2-column compact)
        root.Controls.Add(MakeSectionLabel("Tùy chọn nhanh"));
        var toggleGrid = new TableLayoutPanel
        {
            ColumnCount = 2,
            RowCount = 5,
            Height = 114,
            Dock = DockStyle.Top,
            Margin = new Padding(0, 2, 0, 6),
        };
        toggleGrid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50f));
        toggleGrid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50f));

        _chkYarn = MakeCheck("Cuộn len (Alt+Kéo)", v => _settings.YarnEnabled = v);
        _chkSound = MakeCheck("Âm thanh mèo", v => _settings.Sound = v);
        _chkReact = MakeCheck("Click & Cuộn chuột", v => { _settings.ReactClicks = v; _settings.ReactScroll = v; });
        _chkOffset = MakeCheck("Né con trỏ gõ chữ", v => _settings.CursorOffset = v ? 22 : 0);
        _chkHotkeys = MakeCheck("Phím tắt toàn cục", v => _settings.HotkeysEnabled = v);
        _chkAltMod = MakeCheck("Dùng Ctrl+Alt+1..9", v => _settings.HotkeyModifier = v ? "ctrl_alt" : "ctrl");
        _chkOutline = MakeCheck("Viền trắng & Bóng", v => { _settings.ShowOutline = v; _settings.ShowShadow = v; });
        _chkBones = MakeCheck("X-Ray xương 3D", v => _settings.ShowBones = v);
        _chkAutoStart = MakeCheck("Chạy cùng Windows", v => AppSettings.SetAutoStart(v));

        toggleGrid.Controls.Add(_chkYarn, 0, 0);
        toggleGrid.Controls.Add(_chkSound, 1, 0);
        toggleGrid.Controls.Add(_chkReact, 0, 1);
        toggleGrid.Controls.Add(_chkOffset, 1, 1);
        toggleGrid.Controls.Add(_chkHotkeys, 0, 2);
        toggleGrid.Controls.Add(_chkAltMod, 1, 2);
        toggleGrid.Controls.Add(_chkOutline, 0, 3);
        toggleGrid.Controls.Add(_chkBones, 1, 3);
        toggleGrid.Controls.Add(_chkAutoStart, 0, 4);
        root.Controls.Add(toggleGrid);

        // ---- Monitor selector
        var monRow = new TableLayoutPanel { ColumnCount = 2, Height = 28, Dock = DockStyle.Top, Margin = new Padding(0, 2, 0, 8) };
        monRow.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 76));
        monRow.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        monRow.Controls.Add(new Label
        {
            Text = "Màn hình:",
            Dock = DockStyle.Fill,
            TextAlign = ContentAlignment.MiddleLeft,
            ForeColor = Color.FromArgb(90, 90, 100),
            Font = new Font("Segoe UI", 8.5f),
        }, 0, 0);
        _monitorBox = new ComboBox
        {
            Dock = DockStyle.Fill,
            DropDownStyle = ComboBoxStyle.DropDownList,
            FlatStyle = FlatStyle.System,
            Font = new Font("Segoe UI", 8.5f),
        };
        _monitorBox.SelectedIndexChanged += (_, _) =>
        {
            if (_syncing || _monitorBox.SelectedIndex < 0) return;
            _onSelectMonitor(_monitorBox.SelectedIndex);
        };
        monRow.Controls.Add(_monitorBox, 1, 0);
        root.Controls.Add(monRow);

        // ---- Footer actions
        var footer = new TableLayoutPanel { ColumnCount = 2, Height = 34, Dock = DockStyle.Top };
        footer.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50f));
        footer.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50f));

        var addBtn = MakePillButton("+1 Bé mèo nữa");
        addBtn.Dock = DockStyle.Fill;
        addBtn.Margin = new Padding(0, 0, 3, 0);
        addBtn.Click += (_, _) => _onSpawnExtra();

        var exitBtn = MakePillButton("Thoát hẳn");
        exitBtn.Dock = DockStyle.Fill;
        exitBtn.Margin = new Padding(3, 0, 0, 0);
        exitBtn.ForeColor = Color.FromArgb(186, 46, 56);
        exitBtn.Click += (_, _) => _onExit();

        footer.Controls.Add(addBtn, 0, 0);
        footer.Controls.Add(exitBtn, 1, 0);
        root.Controls.Add(footer);
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        NativeMethods.ApplyWin11RoundedCorners(Handle);
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        using var p = new Pen(Color.FromArgb(216, 216, 224), 1f);
        e.Graphics.DrawRectangle(p, 0, 0, ClientSize.Width - 1, ClientSize.Height - 1);
    }

    public void ShowNearTray()
    {
        _openedAt = Environment.TickCount64;
        SyncFromSettings();
        var area = Screen.PrimaryScreen?.WorkingArea ?? new Rectangle(0, 0, 1920, 1080);
        int x = area.Right - Width - 12;
        int y = area.Bottom - Height - 12;
        Location = new Point(Math.Max(area.Left + 8, x), Math.Max(area.Top + 8, y));
        Show();
        NativeMethods.SetForegroundWindow(Handle);
        Activate();
        BringToFront();
    }

    public void SyncFromSettings()
    {
        _syncing = true;
        try
        {
            string stateDot = _settings.Visible ? "●" : "○";
            string modeTxt = _settings.Mode switch
            {
                "roam" => "Đang tự đi dạo",
                "sleep" => "Đang ngủ Zzz",
                _ => "Đang chạy theo chuột",
            };
            _statusLabel.Text = _settings.Visible
                ? $"{stateDot} Bé mèo — {modeTxt}"
                : $"{stateDot} Bé mèo đang tạm ẩn";

            string modPrefix = _settings.HotkeyModifier == "ctrl_alt" ? "Ctrl + Alt" : "Ctrl";
            _hotkeyHintLabel.Text = $"Hành động nhanh ({modPrefix} + 1..9)";

            foreach (var (k, btn) in _modeButtons)
            {
                bool active = _settings.Mode == k;
                btn.BackColor = active ? Color.FromArgb(233, 181, 58) : Color.White;
                btn.Font = new Font("Segoe UI", 8.5f, active ? FontStyle.Bold : FontStyle.Regular);
            }

            foreach (var (k, btn) in _coatButtons)
            {
                bool active = _settings.Coat == k;
                btn.FlatAppearance.BorderSize = active ? 2 : 1;
                btn.FlatAppearance.BorderColor = active
                    ? Color.FromArgb(233, 181, 58)
                    : Color.FromArgb(200, 200, 208);
            }

            foreach (var (v, btn) in _scaleButtons)
            {
                bool active = Math.Abs(_settings.Scale - v) < 0.03;
                btn.BackColor = active ? Color.FromArgb(233, 181, 58) : Color.White;
                btn.Font = new Font("Segoe UI", 7.8f, active ? FontStyle.Bold : FontStyle.Regular);
            }

            _chkYarn.Checked = _settings.YarnEnabled;
            _chkSound.Checked = _settings.Sound;
            _chkReact.Checked = _settings.ReactClicks || _settings.ReactScroll;
            _chkOffset.Checked = _settings.CursorOffset > 0;
            _chkHotkeys.Checked = _settings.HotkeysEnabled;
            _chkAltMod.Checked = _settings.HotkeyModifier == "ctrl_alt";
            _chkOutline.Checked = _settings.ShowOutline;
            _chkBones.Checked = _settings.ShowBones;
            _chkAutoStart.Checked = AppSettings.IsAutoStartEnabled();

            _monitorBox.Items.Clear();
            _monitorBox.Items.Add("Tất cả màn hình");
            var monitors = NativeMethods.GetMonitors();
            foreach (var m in monitors)
            {
                string tag = m.Primary ? " (Chính)" : "";
                _monitorBox.Items.Add($"Màn hình {m.Index}{tag} ({m.Bounds.Width}×{m.Bounds.Height})");
            }
            int sel = Math.Clamp(_settings.MonitorIndex, 0, _monitorBox.Items.Count - 1);
            _monitorBox.SelectedIndex = sel;
        }
        finally
        {
            _syncing = false;
        }
    }

    private static Label MakeSectionLabel(string text) => new()
    {
        Text = text,
        Height = 20,
        Dock = DockStyle.Top,
        ForeColor = Color.FromArgb(100, 100, 112),
        Font = new Font("Segoe UI Semibold", 8.2f),
        TextAlign = ContentAlignment.BottomLeft,
        Margin = new Padding(0, 2, 0, 0),
    };

    private static Button MakePillButton(string text)
    {
        var btn = new Button
        {
            Text = text,
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.White,
            ForeColor = Color.FromArgb(26, 26, 30),
            Font = new Font("Segoe UI", 8.5f),
            Cursor = Cursors.Hand,
        };
        btn.FlatAppearance.BorderSize = 1;
        btn.FlatAppearance.BorderColor = Color.FromArgb(220, 220, 228);
        btn.FlatAppearance.MouseOverBackColor = Color.FromArgb(238, 238, 244);
        btn.FlatAppearance.MouseDownBackColor = Color.FromArgb(228, 228, 236);
        return btn;
    }

    private CheckBox MakeCheck(string text, Action<bool> onChanged)
    {
        var cb = new CheckBox
        {
            Text = text,
            AutoSize = false,
            Dock = DockStyle.Fill,
            Font = new Font("Segoe UI", 8.3f),
            ForeColor = Color.FromArgb(32, 32, 38),
            Cursor = Cursors.Hand,
        };
        cb.CheckedChanged += (_, _) =>
        {
            if (_syncing) return;
            onChanged(cb.Checked);
            _onSettingsChanged();
            SyncFromSettings();
        };
        return cb;
    }
}
