using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Win32;

namespace CatCursorPet;

internal sealed class AppSettings
{
    private const string RunKeyPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string AppRunName = "CatCursorPet";

    [JsonPropertyName("coat")]
    public string Coat { get; set; } = "black";

    [JsonPropertyName("scale")]
    public double Scale { get; set; } = 1.0;

    [JsonPropertyName("sound")]
    public bool Sound { get; set; } = true;

    [JsonPropertyName("soundVolume")]
    public double SoundVolume { get; set; } = 0.75;

    [JsonPropertyName("yarnEnabled")]
    public bool YarnEnabled { get; set; } = true;

    [JsonPropertyName("mode")]
    public string Mode { get; set; } = "follow"; // follow | roam | sleep

    [JsonPropertyName("reactClicks")]
    public bool ReactClicks { get; set; } = true;

    [JsonPropertyName("reactScroll")]
    public bool ReactScroll { get; set; } = true;

    [JsonPropertyName("reactShake")]
    public bool ReactShake { get; set; } = true;

    [JsonPropertyName("clickRipples")]
    public bool ClickRipples { get; set; } = false;

    [JsonPropertyName("showOutline")]
    public bool ShowOutline { get; set; } = true;

    [JsonPropertyName("showShadow")]
    public bool ShowShadow { get; set; } = true;

    [JsonPropertyName("showBones")]
    public bool ShowBones { get; set; } = false;

    [JsonPropertyName("visible")]
    public bool Visible { get; set; } = true;

    [JsonPropertyName("cursorOffset")]
    public double CursorOffset { get; set; } = 22;

    [JsonPropertyName("monitorIndex")]
    public int MonitorIndex { get; set; } = 0; // 0 = All monitors (Virtual Desktop), 1..N = Specific monitor

    [JsonPropertyName("hotkeysEnabled")]
    public bool HotkeysEnabled { get; set; } = true;

    [JsonPropertyName("hotkeyModifier")]
    public string HotkeyModifier { get; set; } = "ctrl"; // "ctrl" (Ctrl+1..9) | "ctrl_alt" (Ctrl+Alt+1..9)

    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        WriteIndented = true,
        PropertyNameCaseInsensitive = true,
    };

    public static string SettingsPath
    {
        get
        {
            var baseDir = AppContext.BaseDirectory;
            // Store settings in project root E:\CatCursorPet when running from bin/
            var candidate = Path.GetFullPath(Path.Combine(baseDir, "..", "..", ".."));
            if (File.Exists(Path.Combine(candidate, "CatCursorPet.csproj")))
                return Path.Combine(candidate, "settings.json");
            return Path.Combine(baseDir, "settings.json");
        }
    }

    public static AppSettings Load()
    {
        try
        {
            var path = SettingsPath;
            if (File.Exists(path))
            {
                var json = File.ReadAllText(path);
                var loaded = JsonSerializer.Deserialize<AppSettings>(json, JsonOpts);
                if (loaded != null) return loaded;
            }
        }
        catch
        {
            // Fallback to defaults
        }
        return new AppSettings();
    }

    public void Save()
    {
        try
        {
            var json = JsonSerializer.Serialize(this, JsonOpts);
            File.WriteAllText(SettingsPath, json);
        }
        catch
        {
            // Ignore disk errors
        }
    }

    public static bool IsAutoStartEnabled()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(RunKeyPath, false);
            return key?.GetValue(AppRunName) is string val && !string.IsNullOrWhiteSpace(val);
        }
        catch
        {
            return false;
        }
    }

    public static void SetAutoStart(bool enable)
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(RunKeyPath, true);
            if (key == null) return;
            if (enable)
            {
                var exe = Environment.ProcessPath ?? Application.ExecutablePath;
                key.SetValue(AppRunName, $"\"{exe}\"");
            }
            else
            {
                key.DeleteValue(AppRunName, false);
            }
        }
        catch
        {
            // Ignore registry permission issues
        }
    }
}
