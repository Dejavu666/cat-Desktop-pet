# Cat Cursor Desktop Pet (`E:\CatCursorPet`)

Ứng dụng **Desktop Pet Windows 11 Native** dựng trực tiếp từ lõi engine procedural 3D-to-2D của [cat-cursor-xi.vercel.app](https://cat-cursor-xi.vercel.app/).

## Kiến trúc kỹ thuật
- **Trong suốt Per-Pixel Alpha & Click-Through 100% chuẩn Chromium/Electron**: Dùng chính runtime Electron có sẵn trên máy (`E:\ai-roundtable\node_modules\electron\dist\electron.exe`) với `transparent: true`, `focusable: false`, `setIgnoreMouseEvents(true)` và `setAlwaysOnTop(true, 'screen-saver')` — đảm bảo bé mèo hiển thị sắc nét như bản gốc mà không bao giờ chặn click, cuộn trang hay kéo thanh trượt.
- **Bắt chuột & phím toàn cục siêu nhẹ ([CatInputBridge.exe](file:///E:/CatCursorPet/bridge/Program.cs))**: Tiến trình Win32 `WH_MOUSE_LL` + `WH_KEYBOARD_LL` non-blocking (~16 MB RAM) gửi tọa độ/click/cuộn/Volume/`Ctrl+1..9` ở nhịp 120Hz qua pipe sang Electron.
- **Khay hệ thống gọn chuẩn Windows 11**:
  - **Nhấp chuột trái** vào icon bé mèo ở khay hệ thống (`^`) → mở **Bảng điều khiển nhanh** bo tròn góc dưới phải (bấm ra ngoài tự ẩn).
  - **Nhấp chuột phải** vào icon bé mèo → mở menu gọn gàng native Windows 11.

## Phím tắt toàn cục (`Ctrl + 1` → `Ctrl + 9`)
*(Có thể bật tùy chọn `Dùng Ctrl+Alt+1..9` ngay trong Bảng điều khiển nhanh nếu anh không muốn trùng phím chuyển tab Chrome/VS Code)*

| Phím tắt | Hành động của bé mèo |
|---|---|
| `Ctrl + 1` | Kêu **Meow!** |
| `Ctrl + 2` | Xoay 360° **gừ gừ thả tim (Purr)** |
| `Ctrl + 3` | Xoay **chóng mặt ngã lăn (Spin Fall)** |
| `Ctrl + 4` | **Vươn vai (Stretch)** |
| `Ctrl + 5` | **Ném cuộn len mới** ngay vị trí chuột |
| `Ctrl + 6` | **Đổi màu lông** (Đen → Cam vằn → Xám mướp → Kem → Trắng tuyết) |
| `Ctrl + 7` | Đổi chế độ (**Theo chuột → Tự do đi dạo → Ngủ ngoan Zzz**) |
| `Ctrl + 8` | Bật/Tắt **vòng Loading** trên trán mèo |
| `Ctrl + 9` | **Ẩn / Hiện** bé mèo nhanh |

## Tương tác chuột & âm lượng
- **Di chuột**: Bé mèo chạy/đi bộ theo chuột (giữ khoảng cách nhẹ để không che chữ đang gõ).
- **Click Trái / Phải / Giữa**: Vồ chân trái / chân phải / cả 2 chân.
- **Cuộn chuột (Scroll)**: Bé mèo lăn tròn (vẫn cuộn trang bên dưới bình thường).
- **Lắc chuột nhẹ / mạnh**: Xoay 360° thả tim / Chóng mặt ngã lăn.
- **Phím tăng/giảm âm lượng**: Bé mèo kêu Meow!
- **Giữ `Alt` + Kéo chuột trái** trên cuộn len: Cầm cuộn len kéo đi để bé mèo ôm len chạy theo.
