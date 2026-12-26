using System.Drawing.Drawing2D;

namespace CatCursorPet;

internal static class TrayIconFactory
{
    public static Icon CreateCatIcon(string coat)
    {
        (Color badgeBg, Color fur, Color eye, Color rim) = coat switch
        {
            "orange" => (Color.FromArgb(255, 248, 236), Color.FromArgb(238, 142, 53), Color.FromArgb(255, 247, 224), Color.FromArgb(180, 82, 15)),
            "grey" => (Color.FromArgb(236, 242, 248), Color.FromArgb(100, 110, 122), Color.FromArgb(148, 232, 126), Color.FromArgb(55, 62, 70)),
            "cream" => (Color.FromArgb(72, 58, 46), Color.FromArgb(241, 217, 181), Color.FromArgb(104, 197, 186), Color.FromArgb(183, 140, 86)),
            "white" => (Color.FromArgb(42, 48, 62), Color.FromArgb(248, 248, 245), Color.FromArgb(79, 174, 242), Color.FromArgb(180, 180, 175)),
            _ => (Color.FromArgb(238, 188, 62), Color.FromArgb(16, 16, 20), Color.FromArgb(245, 198, 72), Color.FromArgb(65, 65, 72)),
        };

        using var bmp = new Bitmap(64, 64);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Color.Transparent);

            // High-contrast circular badge so the cat icon stands out sharply in Windows 11 tray overflow
            using (var bgBrush = new SolidBrush(badgeBg))
            {
                g.FillEllipse(bgBrush, 2, 2, 60, 60);
            }
            using (var ringPen = new Pen(Color.FromArgb(60, 0, 0, 0), 2f))
            {
                g.DrawEllipse(ringPen, 2.5f, 2.5f, 59, 59);
            }

            using var path = new GraphicsPath();
            path.AddPolygon(new[]
            {
                new PointF(16, 15),
                new PointF(26, 25),
                new PointF(38, 25),
                new PointF(48, 15),
                new PointF(50, 35),
                new PointF(45, 48),
                new PointF(32, 52),
                new PointF(19, 48),
                new PointF(14, 35),
            });

            using var furBrush = new SolidBrush(fur);
            g.FillPath(furBrush, path);

            using var rimPen = new Pen(rim, 1.8f) { LineJoin = LineJoin.Round };
            g.DrawPath(rimPen, path);

            using var eyePen = new Pen(eye, 3.6f);
            g.DrawEllipse(eyePen, 21, 32, 8, 8);
            g.DrawEllipse(eyePen, 35, 32, 8, 8);
        }

        IntPtr hIcon = bmp.GetHicon();
        try
        {
            using var tmp = Icon.FromHandle(hIcon);
            return (Icon)tmp.Clone();
        }
        finally
        {
            NativeMethods.DestroyIcon(hIcon);
        }
    }
}
